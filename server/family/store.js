import { randomUUID } from 'node:crypto';
import { hashPassword, newSessionToken, sha256, verifyPassword } from './security.js';

import { actorTransaction } from './actor-transaction.js';

const PUBLIC_FIELDS = 'id, username, nickname, role, learning_level';
export class FamilyStore {
  constructor(db) { this.db = db; }
  async createParent({ username, nickname, password }) {
    const result = await this.db.query(
      `INSERT INTO linda_school.accounts(id, username, nickname, password_hash, role)
       VALUES ($1,$2,$3,$4,'parent') RETURNING ${PUBLIC_FIELDS}`,
      [randomUUID(), username, nickname, await hashPassword(password)],
    );
    return result.rows[0];
  }
  async createChild(parentId, { username, nickname, password, level }) {
    const result = await this.db.query(
      `INSERT INTO linda_school.accounts(id, username, nickname, password_hash, role, parent_id, learning_level)
       SELECT $1,$2,$3,$4,'child',id,$6 FROM linda_school.accounts WHERE id=$5 AND role='parent'
       RETURNING ${PUBLIC_FIELDS}`,
      [randomUUID(), username, nickname, await hashPassword(password), parentId, level],
    );
    return result.rows[0] ?? null;
  }
  async tryLogin(username, password, address) {
    // A shared per-username bucket plus a coarse per-source bucket. Digests
    // avoid storing IP addresses or attempted usernames directly.
    const buckets = [[sha256('username:' + username), 8], [sha256('source:' + address), 60]];
    for (const [key, limit] of buckets) {
      const result = await this.db.query(
        `INSERT INTO linda_school.login_buckets(bucket_key,window_start,attempts) VALUES ($1,now(),1)
         ON CONFLICT(bucket_key) DO UPDATE SET
         attempts=CASE WHEN linda_school.login_buckets.window_start < now()-interval '15 minutes' THEN 1 ELSE linda_school.login_buckets.attempts+1 END,
         window_start=CASE WHEN linda_school.login_buckets.window_start < now()-interval '15 minutes' THEN now() ELSE linda_school.login_buckets.window_start END
         RETURNING attempts`, [key],
      );
      if (Number(result.rows[0].attempts) > limit) return { limited: true };
    }
    // Limit retained failed-login metadata. No submitted passwords are persisted.
    await this.db.query("DELETE FROM linda_school.login_buckets WHERE window_start < now()-interval '1 hour'");
    const result = await this.db.query(
      `SELECT ${PUBLIC_FIELDS}, password_hash FROM linda_school.accounts WHERE username=$1`, [username],
    );
    const record = result.rows[0];
    if (!await verifyPassword(password, record?.password_hash) || !record) return { invalid: true };
    const token = newSessionToken();
    await this.db.query("DELETE FROM linda_school.sessions WHERE expires_at <= now()");
    await this.db.query(
      "INSERT INTO linda_school.sessions(token_hash,account_id,expires_at) VALUES($1,$2,now()+interval '8 hours')",
      [sha256(token), record.id],
    );
    const { password_hash: _secret, ...account } = record;
    return { token, account };
  }
  async session(token) {
    const result = await this.db.query(
      `SELECT a.id,a.username,a.nickname,a.role,a.learning_level
       FROM linda_school.sessions s JOIN linda_school.accounts a ON a.id=s.account_id
       WHERE s.token_hash=$1 AND s.expires_at>now()`, [sha256(token)],
    );
    return result.rows[0] ?? null;
  }
  async logout(token) {
    await this.db.query('DELETE FROM linda_school.sessions WHERE token_hash=$1', [sha256(token)]);
  }
  async children(parentId) {
    return actorTransaction(this.db, parentId, async db => {
      const result = await db.query(
        `SELECT a.id,a.username,a.nickname,a.learning_level,
           COUNT(at.attempt_id)::int AS attempts,COUNT(DISTINCT at.lesson_id)::int AS lessons_completed
         FROM linda_school.accounts a LEFT JOIN linda_school.lesson_attempts at ON at.child_id=a.id
         WHERE a.parent_id=$1 AND a.role='child' GROUP BY a.id ORDER BY a.created_at,a.id LIMIT 50`, [parentId],
      );
      return result.rows;
    });
  }
  async childProgress(parentId, childId) {
    return actorTransaction(this.db, parentId, async db => {
      const owned = await db.query(
        "SELECT id FROM linda_school.accounts WHERE id=$1 AND parent_id=$2 AND role='child'", [childId,parentId],
      );
      return owned.rows.length ? this.progressRows(db, childId) : null;
    });
  }
  async progress(childId) {
    return actorTransaction(this.db, childId, db => this.progressRows(db, childId));
  }
  async progressRows(db, childId) {
    const result = await db.query(
      `SELECT lesson_id, COUNT(*)::int AS attempts, MAX(correct)::int AS best_correct,
       MAX(total)::int AS total, MAX(submitted_at) AS last_attempt
       FROM linda_school.lesson_attempts WHERE child_id=$1 GROUP BY lesson_id ORDER BY lesson_id LIMIT 100`, [childId],
    );
    return result.rows;
  }
  async recordAttempt(childId, attemptId, lessonId, grade) {
    return actorTransaction(this.db, childId, async db => {
      const inserted = await db.query(
        `INSERT INTO linda_school.lesson_attempts(child_id,attempt_id,lesson_id,correct,total)
         VALUES($1,$2,$3,$4,$5) ON CONFLICT(child_id,attempt_id) DO NOTHING
         RETURNING attempt_id,lesson_id,correct,total,submitted_at`,
        [childId,attemptId,lessonId,grade.correct,grade.total],
      );
      if (inserted.rows.length) return { record: inserted.rows[0], replayed: false };
      const existing = await db.query(
        'SELECT attempt_id,lesson_id,correct,total,submitted_at FROM linda_school.lesson_attempts WHERE child_id=$1 AND attempt_id=$2',
        [childId,attemptId],
      );
      const record = existing.rows[0];
      if (!record || record.lesson_id !== lessonId) return { conflict: true };
      return { record, replayed: true };
    });
  }
}
