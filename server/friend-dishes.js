// 礼盒与发信、库存、回礼和存档版本一起提交。消息文本和客户端上报的菜名均不签发礼盒。
const { randomUUID } = require('node:crypto');
const { readStoredSave } = require('./save-contract');
const { parseDishKey, RECIPE, performHomestead } = require('../js/shared/homestead.js');

function reject(status, code, message) {
  throw Object.assign(new Error(message), { status, code });
}

function transaction(db, run) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = run();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

function requireRevision(body) {
  if (!Number.isSafeInteger(body?.baseRevision) || body.baseRevision<1) {
    reject(400,'DISH_REVISION_REQUIRED','请先同步当前存档再操作料理礼盒');
  }
}

function createFriendDishes({ db, hasEntitlement, isAcceptedFriend, validateSave }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS friend_dish_gifts (
      message_id TEXT PRIMARY KEY REFERENCES friend_messages(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      receiver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_key TEXT NOT NULL,
      dish_key TEXT NOT NULL,
      dish_name TEXT NOT NULL,
      coins INTEGER NOT NULL,
      sent_revision INTEGER NOT NULL,
      claimed_revision INTEGER,
      claimed_at INTEGER,
      UNIQUE(sender_id,request_key)
    );
    CREATE INDEX IF NOT EXISTS idx_friend_dish_waiting ON friend_dish_gifts(receiver_id,sender_id,claimed_at);
  `);

  function updatePantry(userId, expected, action, now) {
    const save = db.prepare('SELECT revision,payload,checksum FROM saves WHERE user_id=?').get(userId);
    if (!save || save.revision!==expected) reject(409,'DISH_SAVE_CHANGED','云存档已有更新，请先同步');
    const data = readStoredSave(save);
    if (!data.started) reject(400,'DISH_SAVE_REQUIRED','请先进入小镇并保存进度');
    const meal = performHomestead(data,action,now);
    if (!meal.ok) reject(400,'DISH_INVENTORY',meal.message);
    data.savedAt=now;
    const checked=validateSave(data);
    const changed=db.prepare(`
      UPDATE saves SET revision=revision+1, payload=?, payload_bytes=?, checksum=?, server_updated_at=?
      WHERE user_id=? AND revision=?
    `).run(checked.text,checked.bytes,checked.checksum,now,userId,expected);
    if (changed.changes!==1) reject(409,'DISH_SAVE_CHANGED','存档刚发生变化，请先同步');
    return { revision:expected+1, coins:meal.coins || 0 };
  }

  function requireAccess(userId, peerId) {
    if (!peerId || peerId===userId || !isAcceptedFriend(userId,peerId)) reject(403,'DISH_FRIEND_REQUIRED','双方成为好友后才能互送料理');
    if (!hasEntitlement(userId,'cloud_sync')) reject(402,'DISH_NEEDS_CLOUD','请先开启云同步，礼盒要用云存档核对库存');
  }

  function sendDish(user, body) {
    requireRevision(body);
    const { friendId,dishKey,idempotencyKey,baseRevision }=body;
    const parsed=parseDishKey(dishKey);
    if (!parsed || typeof friendId!=='string' || typeof idempotencyKey!=='string' ||
        !/^dish_[a-zA-Z0-9_-]{16,80}$/.test(idempotencyKey)) {
      reject(400,'DISH_INPUT_INVALID','请重新选择好友和一份有效的料理');
    }
    return transaction(db,()=>{
      requireAccess(user.id,friendId);
      const previous = db.prepare('SELECT * FROM friend_dish_gifts WHERE sender_id=? AND request_key=?').get(user.id,idempotencyKey);
      if (previous) {
        if (previous.receiver_id!==friendId || previous.dish_key!==dishKey) reject(400,'DISH_KEY_REUSED','这次确认对应另一份礼盒，请重新选择');
        return sentView(user,previous,true);
      }
      const id='fmsg_'+randomUUID(), now=Date.now();
      const name=RECIPE[parsed.recipeId].name;
      const person=db.prepare('SELECT username FROM users WHERE id=?').get(friendId);
      const result=updatePantry(user.id,baseRevision,{
        type:'shareFriend',key:dishKey,friendId,friendName:person.username,requestId:'give:'+id
      },now);
      const meta={kind:'dish_gift',dishKey,dishName:name};
      const text='给你留了一份「'+name+'」，打开料理礼盒收进家园小冰箱吧。';
      db.prepare(`
        INSERT INTO friend_messages (id,sender_id,receiver_id,text,kind,meta_json,created_at)
        VALUES (?,?,?,?,'dish_gift',?,?)
      `).run(id,user.id,friendId,text,JSON.stringify(meta),now);
      const gift=db.prepare(`
        INSERT INTO friend_dish_gifts (message_id,sender_id,receiver_id,request_key,dish_key,dish_name,coins,sent_revision)
        VALUES (?,?,?,?,?,?,?,?) RETURNING *
      `).get(id,user.id,friendId,idempotencyKey,dishKey,name,result.coins,result.revision);
      return sentView(user,gift,false);
    });
  }

  function sentView(user,gift,idempotent) {
    const message=db.prepare('SELECT id,text,created_at,read_at FROM friend_messages WHERE id=?').get(gift.message_id);
    return {
      ok:true, idempotent, revision:gift.sent_revision, coins:gift.coins,
      message:{
        id:message.id,senderId:user.id,senderName:user.username,receiverId:gift.receiver_id,kind:'dish_gift',
        text:message.text,createdAt:message.created_at,readAt:message.read_at,meta:metadata(gift)
      }
    };
  }

  function claimDish(user,body) {
    requireRevision(body);
    const { messageId,baseRevision }=body;
    if (typeof messageId!=='string' || !/^fmsg_[a-f0-9-]{36}$/.test(messageId)) reject(400,'DISH_ID_INVALID','请选择一条料理礼盒消息');
    return transaction(db,()=>{
      const gift = db.prepare('SELECT * FROM friend_dish_gifts WHERE message_id=? AND receiver_id=?').get(messageId,user.id);
      if (!gift) reject(404,'DISH_NOT_FOUND','当前账号没有这份礼盒');
      requireAccess(user.id,gift.sender_id);
      const result={ok:true,messageId,dishKey:gift.dish_key,dishName:gift.dish_name};
      if (gift.claimed_at!==null) return { ...result,alreadyClaimed:true,revision:gift.claimed_revision };
      const now=Date.now();
      const {revision}=updatePantry(user.id,baseRevision,{
        type:'claimFriendDish',key:gift.dish_key,requestId:'get:'+messageId
      },now);
      const changed=db.prepare(`
        UPDATE friend_dish_gifts SET claimed_revision=?, claimed_at=?
        WHERE message_id=? AND receiver_id=? AND claimed_at IS NULL
      `).run(revision,now,messageId,user.id);
      if (changed.changes!==1) reject(409,'DISH_SAVE_CHANGED','礼盒状态已经变化，请重新查看');
      return { ...result,alreadyClaimed:false,revision };
    });
  }

  function metadata(gift) {
    return {
      kind:'dish_gift',dishKey:gift.dish_key,dishName:gift.dish_name,
      delivery:gift.claimed_at===null ? 'pending' : 'claimed'
    };
  }

  function messageMeta(row) {
    if (row.kind==='dish_gift' && row.dish_key) return metadata(row);
    let original=null;
    try { if (row.meta_json) original=JSON.parse(row.meta_json); } catch { return null; }
    if (row.kind!=='dish_gift') return original;
    // 旧版没有交接凭据，历史消息保留原样阅读。
    return original && {kind:'dish_gift',dishKey:original.dishKey,dishName:original.dishName};
  }

  return { sendDish,claimDish,messageMeta };
}

module.exports={ createFriendDishes };
