// 不可变对局档案；只存服务器完成结果，不接受客户端提交结果，也不代表已领奖。
const { readDyeRoom } = require('../js/shared/dye-room-protocol.js');
const { settleDyeResult } = require('../js/shared/dye-settlement.js');
const { readStoredSave } = require('./save-contract');

function createDyeResults(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS dye_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    round_id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    state_json TEXT NOT NULL,
    result_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE(round_id,user_id)
  );
  CREATE INDEX IF NOT EXISTS dye_results_user_idx ON dye_results(user_id,id);
  CREATE TABLE IF NOT EXISTS dye_claims (
    result_id INTEGER PRIMARY KEY REFERENCES dye_results(id) ON DELETE CASCADE,
    claimed_at INTEGER NOT NULL,
    save_revision INTEGER NOT NULL,
    coins INTEGER NOT NULL
  );`);
  const existing = db.prepare('SELECT result_json FROM dye_results WHERE round_id=? AND user_id=?');
  const insert = db.prepare('INSERT INTO dye_results(round_id,user_id,state_json,result_json,created_at) VALUES(?,?,?,?,?)');
  return {
    claim(userId, round, baseRevision, validateSave) {
      const fail = (status, code, text) => { throw Object.assign(new Error(text), { status, code }); };
      if (typeof round !== 'string' || !round || round.length > 80 || !Number.isSafeInteger(baseRevision) || baseRevision < 0) fail(400, 'DYE_CLAIM_INVALID', '领取参数不正确');
      db.exec('BEGIN IMMEDIATE');
      try {
        const row = db.prepare('SELECT id,state_json,created_at FROM dye_results WHERE user_id=? AND round_id=?').get(userId, round);
        if (!row) fail(404, 'DYE_RESULT_NOT_FOUND', '找不到你的这场比赛');
        const previous = db.prepare('SELECT save_revision,coins FROM dye_claims WHERE result_id=?').get(row.id);
        if (previous) { db.exec('COMMIT'); return { round, claimed: true, idempotent: true, revision: previous.save_revision, coins: previous.coins }; }
        const old = db.prepare('SELECT revision,payload,checksum FROM saves WHERE user_id=?').get(userId);
        if (!old) fail(409, 'SAVE_NOT_FOUND', '请先同步存档，再领取比赛作品');
        if (old.revision !== baseRevision) fail(409, 'SAVE_REVISION_CONFLICT', '存档已发生变化，请先同步再领取');
        const data = readStoredSave(old);
        validateSave(data);
        const settled = settleDyeResult(data, JSON.parse(row.state_json), row.created_at);
        const revision = old.revision + (settled.applied ? 1 : 0);
        if (settled.applied) {
          const checked = validateSave(settled.data), now = Date.now();
          const changed = db.prepare('UPDATE saves SET revision=?,payload=?,payload_bytes=?,checksum=?,client_updated_at=?,server_updated_at=? WHERE user_id=? AND revision=?')
            .run(revision, checked.text, checked.bytes, checked.checksum, now, now, userId, old.revision);
          if (Number(changed.changes) !== 1) fail(409, 'SAVE_REVISION_CONFLICT', '存档已发生变化，请先同步再领取');
        }
        db.prepare('INSERT INTO dye_claims(result_id,claimed_at,save_revision,coins) VALUES(?,?,?,?)').run(row.id, Date.now(), revision, settled.coins);
        db.exec('COMMIT');
        return { round, claimed: true, idempotent: false, alreadyRecorded: !settled.applied, revision, coins: settled.coins };
      } catch (error) { try { db.exec('ROLLBACK'); } catch {} throw error; }
    },
    record(entries) {
      if (!Array.isArray(entries) || entries.length < 2 || entries.length > 8 || new Set(entries.map(e => e.userId)).size !== entries.length) throw new Error('Invalid dye result roster');
      const checked = entries.map(({ userId, state }) => {
        const clean = readDyeRoom(state);
        if (typeof userId !== 'string' || !userId || clean.phase !== 'over' || !clean.result?.complete) throw new Error('Only completed server rounds can be archived');
        return { userId, state: clean, result: JSON.stringify(clean.result) };
      });
      if (new Set(checked.map(e => e.state.round)).size !== 1 || new Set(checked.map(e => e.result)).size !== 1 ||
          new Set(checked.map(e => e.state.you.i)).size !== checked.length || checked.some(e => e.state.players.length !== checked.length)) throw new Error('Inconsistent dye result roster');
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const e of checked) {
          const old = existing.get(e.state.round, e.userId);
          if (old) {
            if (old.result_json !== e.result) throw new Error('Dye result is immutable');
          } else insert.run(e.state.round, e.userId, JSON.stringify(e.state), e.result, Date.now());
        }
        db.exec('COMMIT');
      } catch (error) { try { db.exec('ROLLBACK'); } catch {} throw error; }
    },
    list(userId, after = 0) {
      if (!Number.isSafeInteger(after) || after < 0) throw Object.assign(new Error('对局记录游标不正确'), { status: 400, code: 'DYE_RESULT_CURSOR' });
      const rows = db.prepare('SELECT r.id,r.state_json,r.created_at,c.claimed_at FROM dye_results r LEFT JOIN dye_claims c ON c.result_id=r.id WHERE r.user_id=? AND r.id>? ORDER BY r.id LIMIT 21').all(userId, after);
      const page = rows.slice(0, 20);
      return { results: page.map(r => ({ state: readDyeRoom(JSON.parse(r.state_json)), createdAt: r.created_at, claimed: r.claimed_at !== null })),
        cursor: page.length ? page[page.length - 1].id : after, more: rows.length > 20 };
    },
  };
}
module.exports = { createDyeResults };
