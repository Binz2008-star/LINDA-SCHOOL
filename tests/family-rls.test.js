import test from 'node:test';
import assert from 'node:assert/strict';
import { actorTransaction } from '../server/family/actor-transaction.js';

function pool({ enforced = true, rollbackFails = false } = {}) {
  const calls = [];
  const client = {
    async query(sql, args) {
      calls.push([sql, args]);
      if (sql === 'ROLLBACK' && rollbackFails) throw Error('connection lost');
      return { rows: [{ enforced }] };
    },
    release(broken) { calls.push(['release', broken]); },
  };
  return { calls, client, db: { async connect() { return client; } } };
}
test('protected queries use one checked-out client with transaction-local identity', async () => {
  const { calls, client, db } = pool();
  assert.equal(await actorTransaction(db, 'synthetic-actor', async connection => {
    assert.equal(connection, client);
    await connection.query('SELECT protected');
    return 'ok';
  }), 'ok');
  assert.deepEqual(calls, [
    ['BEGIN', undefined],
    ["SELECT row_security_active('linda_school.lesson_attempts') AS enforced", undefined],
    ["SELECT set_config('linda_school.actor_id',$1,true)", ['synthetic-actor']],
    ['SELECT protected', undefined], ['COMMIT', undefined], ['release', false],
  ]);
});
test('missing RLS or owner connection fails closed without running action', async () => {
  const { calls, db } = pool({ enforced: false });
  let ran = false;
  await assert.rejects(actorTransaction(db, 'actor', () => { ran = true; }), /RLS is not enforced/);
  assert.equal(ran, false);
  assert.deepEqual(calls.slice(-2), [['ROLLBACK', undefined], ['release', false]]);
});
test('failed actions roll back and broken clients are discarded', async () => {
  for (const rollbackFails of [false, true]) {
    const { calls, db } = pool({ rollbackFails });
    await assert.rejects(actorTransaction(db, 'actor', () => { throw Error('protected query failed'); }), /protected query failed/);
    assert.deepEqual(calls.slice(-2), [['ROLLBACK', undefined], ['release', rollbackFails]]);
  }
});
test('refuses a nontransactional adapter', async () => {
  await assert.rejects(actorTransaction({ query() {} }, 'actor', () => null), /transactional database/);
});
