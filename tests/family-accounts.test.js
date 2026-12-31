import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import express from 'express';
import { createFamilyRouter } from '../server/family/router.js';
import { FamilyStore } from '../server/family/store.js';
import { hashPassword, verifyPassword, sha256 } from '../server/family/security.js';
import { familyRouterFromEnv } from '../server/family/runtime.js';
import { publicLessons, gradeLesson } from '../server/family/catalog.js';

const migration = await readFile(new URL('../migrations/001_family_accounts.sql', import.meta.url), 'utf8');
const rlsMigration = await readFile(new URL('../migrations/002_attempt_rls.sql', import.meta.url), 'utf8');
const origin = 'https://school.test';
const parentSecret = 'test-only-passphrase-parent';
const childSecret = 'test-only-passphrase-child';

test('scrypt uses unique salts and password verification', async () => {
  const one = await hashPassword(parentSecret);
  const two = await hashPassword(parentSecret);
  assert.notEqual(one, two);
  assert(!one.includes(parentSecret));
  assert(await verifyPassword(parentSecret, one));
  assert.equal(await verifyPassword(childSecret, one), false);
  assert.equal(await verifyPassword(parentSecret, 'invalid'), false);
});
test('family runtime stays disabled without configuration and rejects insecure remote target', () => {
  assert(familyRouterFromEnv({}));
  assert.throws(() => familyRouterFromEnv({ FAMILY_ACCOUNTS_ENABLED: 'true' }), /require/);
  assert.throws(() => familyRouterFromEnv({
    FAMILY_ACCOUNTS_ENABLED: 'true', FAMILY_ORIGIN: origin,
    DATABASE_URL: 'postgresql://example.test/db?sslmode=disable',
  }), /verify-full/);
});
test('three level-specific tracks contain six subjects each and no shared IDs or answer keys', () => {
  const all = ['early', 'primary', 'middle'].flatMap(level => {
    const lessons = publicLessons(level);
    assert.equal(lessons.length, 6);
    assert.equal(new Set(lessons.map(item => item.subject)).size, 6);
    assert(!JSON.stringify(lessons).includes('"correct"'));
    for (const lesson of lessons) assert(gradeLesson(lesson.id, lesson.questions.map(() => 0), level));
    return lessons;
  });
  assert.equal(new Set(all.map(lesson => lesson.id)).size, 18);
  assert.equal(gradeLesson('math-v1', [1,1], 'early'), null);
});
test('PostgreSQL schema and real HTTP family flows isolate accounts, grade and deduplicate attempts', async () => {
  const db = new PGlite();
  await db.exec(migration);
  await db.exec(migration); // additive migration is repeatable on the pilot database
  await db.exec(rlsMigration);
  await db.exec(rlsMigration);
  const store = new FamilyStore(db);
  const guardianA = await store.createParent({ username: 'guardian_a', nickname: 'Guardian A', password: parentSecret });
  const guardianB = await store.createParent({ username: 'guardian_b', nickname: 'Guardian B', password: parentSecret });
  const app = express();
  app.use('/api/family', createFamilyRouter(db, { origin, secureCookies: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}/api/family`;
  async function call(path, { cookie, body, originOverride = origin } = {}) {
    const headers = { ...(cookie ? { Cookie: cookie } : {}), ...(body !== undefined ? { Origin: originOverride, 'Content-Type': 'application/json' } : {}) };
    const response = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const setCookie = response.headers.get('set-cookie');
    return { status: response.status, data: await response.json(), setCookie, cookie: setCookie?.split(';')[0] };
  }
  try {
    assert.equal((await call('/children')).status, 401);
    assert.equal((await call('/login', { body: { username: 'guardian_a', password: parentSecret }, originOverride: 'https://untrusted.test' })).status, 403);
    assert.equal((await call('/login', { body: { username: 'guardian_a', password: childSecret } })).status, 401);
    const a = await call('/login', { body: { username: 'guardian_a', password: parentSecret } });
    const b = await call('/login', { body: { username: 'guardian_b', password: parentSecret } });
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    assert.match(a.setCookie, /HttpOnly/); assert.match(a.setCookie, /SameSite=Strict/); assert.match(a.setCookie, /Secure/);
    assert.equal(a.data.account.id, guardianA.id);
    assert.equal(b.data.account.id, guardianB.id);
    assert(!JSON.stringify(a.data).includes('password_hash'));
    const token = a.cookie.split('=')[1];
    const sessions = await db.query("SELECT token_hash FROM linda_school.sessions WHERE account_id=$1", [guardianA.id]);
    assert.equal(sessions.rows[0].token_hash, sha256(token));
    assert.notEqual(sessions.rows[0].token_hash, token);

    const create = (cookie, username) => call('/children', { cookie, body: { username, nickname: 'Synthetic learner', password: childSecret, level: 'primary' } });
    const childA = await create(a.cookie, 'learner_a');
    const childB = await create(b.cookie, 'learner_b');
    assert.equal(childA.status, 201); assert.equal(childB.status, 201);
    assert.notEqual(childA.data.child.id, childB.data.child.id);
    assert.equal((await create(a.cookie, 'learner_a')).status, 409);
    const spoofed = await call('/children', { cookie: a.cookie, body: { username: 'spoof', nickname: 'Test', password: childSecret, level: 'primary', parentId: guardianB.id } });
    assert.equal(spoofed.status, 400);
    assert.deepEqual((await call('/children', { cookie: a.cookie })).data.children.map(c => c.id), [childA.data.child.id]);
    assert.equal((await call('/children/' + childB.data.child.id + '/progress', { cookie: a.cookie })).status, 404);
    const childSession = await call('/login', { body: { username: 'learner_a', password: childSecret } });
    const otherChildSession = await call('/login', { body: { username: 'learner_b', password: childSecret } });
    assert.equal(childSession.data.account.role, 'child');
    assert.equal((await call('/children', { cookie: childSession.cookie })).status, 403);
    assert.equal((await create(childSession.cookie, 'learner_forbidden')).status, 403);
    assert.equal((await call('/catalog', { cookie: a.cookie })).status, 403);
    const catalog = await call('/catalog', { cookie: childSession.cookie });
    assert.equal(catalog.status, 200);
    assert.equal(catalog.data.lessons.length, 6);
    assert(!JSON.stringify(catalog.data.lessons).includes('"correct"'));

    const attemptId = randomUUID();
    const attempt = { attemptId, lessonId: 'math-v1', answers: [1, 1] };
    assert.equal((await call('/attempts', { cookie: a.cookie, body: attempt })).status, 403);
    assert.equal((await call('/attempts', { cookie: childSession.cookie, body: { ...attempt, childId: childB.data.child.id } })).status, 400);
    const completed = await call('/attempts', { cookie: childSession.cookie, body: attempt });
    assert.equal(completed.status, 201);
    assert.equal(completed.data.record.correct, 2);
    const replay = await call('/attempts', { cookie: childSession.cookie, body: { ...attempt, answers: [0, 0] } });
    assert.equal(replay.status, 200); assert.equal(replay.data.replayed, true); assert.equal(replay.data.record.correct, 2);
    assert.equal((await call('/attempts', { cookie: childSession.cookie, body: { ...attempt, lessonId: 'ar-v1' } })).status, 409);
    assert.equal((await call('/attempts', { cookie: childSession.cookie, body: { ...attempt, attemptId: randomUUID(), answers: [99,0] } })).status, 400);
    assert.equal((await call('/attempts', { cookie: childSession.cookie, body: { ...attempt, attemptId: randomUUID(), lessonId: 'math-middle-v1' } })).status, 400);
    assert.equal((await call('/progress', { cookie: childSession.cookie })).data.progress[0].attempts, 1);
    assert.deepEqual((await call('/progress', { cookie: otherChildSession.cookie })).data.progress, []);
    assert.equal((await call('/children/' + childA.data.child.id + '/progress', { cookie: a.cookie })).data.progress[0].best_correct, 2);
    assert.equal((await call('/children/' + childA.data.child.id + '/progress', { cookie: b.cookie })).status, 404);
    assert.equal((await call('/children', { cookie: a.cookie })).data.children[0].lessons_completed, 1);
    assert.equal((await call('/logout', { cookie: childSession.cookie, body: {} })).status, 200);
    assert.equal((await call('/session', { cookie: childSession.cookie })).status, 401);
    await db.query("UPDATE linda_school.sessions SET expires_at=now()-interval '1 second' WHERE account_id=$1", [guardianA.id]);
    assert.equal((await call('/session', { cookie: a.cookie })).status, 401);

    // Database constraints reject an attempt for a parent, independent of HTTP checks.
    await assert.rejects(db.query("INSERT INTO linda_school.lesson_attempts(child_id,attempt_id,lesson_id,correct,total) VALUES($1,$2,'math-v1',1,2)", [guardianA.id, randomUUID()]));
    // Persistent throttling applies even to accounts that do not exist.
    for (let i = 0; i < 8; i++) assert.equal((await call('/login', { body: { username: 'unknown_test', password: parentSecret } })).status, 401);
    assert.equal((await call('/login', { body: { username: 'unknown_test', password: parentSecret } })).status, 429);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await db.close();
  }
});
