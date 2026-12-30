const { randomUUID } = require('node:crypto');

// 好友与申请、礼盒、私信和心跳共享可联系关系。屏蔽只暂停既有好友，不删除消息或礼盒。
function createFriendBlocks(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS friend_blocks (
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      peer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      block_id TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (owner_id, peer_id),
      CHECK(owner_id <> peer_id)
    );
    CREATE INDEX IF NOT EXISTS idx_friend_blocks_peer ON friend_blocks(peer_id, owner_id);
    CREATE TEMP VIEW IF NOT EXISTS contactable_friendships AS
      SELECT f.* FROM friendships f WHERE NOT EXISTS (
        SELECT 1 FROM friend_blocks b
         WHERE (b.owner_id=f.user_a AND b.peer_id=f.user_b)
            OR (b.owner_id=f.user_b AND b.peer_id=f.user_a)
      );
  `);
  const pair = db.prepare('SELECT id, status, requester_id FROM friendships WHERE user_a=? AND user_b=?');
  const blocked = db.prepare(`SELECT 1 FROM friend_blocks
    WHERE (owner_id=$me AND peer_id=$peer) OR (owner_id=$peer AND peer_id=$me) LIMIT 1`);
  const add = db.prepare('INSERT OR IGNORE INTO friend_blocks(owner_id,peer_id,block_id,created_at) VALUES(?,?,?,?)');
  const dismiss = db.prepare("DELETE FROM friendships WHERE id=? AND status='pending'");
  const remove = db.prepare('DELETE FROM friend_blocks WHERE owner_id=? AND peer_id=? AND block_id=?');

  function update(owner, input) {
    const peer = input?.userId;
    if (typeof peer !== 'string' || !peer || peer === owner || typeof input.blocked !== 'boolean') return false;
    // 解封须携带当时看到的记录，旧确认不能解开稍后重新建立的屏蔽。
    if (!input.blocked) return typeof input.blockId === 'string' && remove.run(owner, peer, input.blockId).changes === 1;
    db.exec('BEGIN IMMEDIATE');
    try {
      const row = owner < peer ? pair.get(owner, peer) : pair.get(peer, owner);
      const accepted = row?.status === 'accepted' && row.id === input.friendshipId;
      const incoming = row?.status === 'pending' && row.requester_id === peer && row.id === input.requestId;
      if (!accepted && !incoming) { db.exec('ROLLBACK'); return false; }
      add.run(owner, peer, 'block_' + randomUUID(), Date.now());
      if (incoming) dismiss.run(row.id);
      db.exec('COMMIT');
      return true;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  return { update, hidden: (me, peer) => !!blocked.get({ me, peer }) };
}

module.exports = { createFriendBlocks };
