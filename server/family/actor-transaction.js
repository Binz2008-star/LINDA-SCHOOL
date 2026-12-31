// Set identity only inside the same transaction as the protected queries.
// The pool client is never shared across active requests. No session-level SET.
export async function actorTransaction(db, actorId, action) {
  const run = async client => {
    await client.query("SELECT set_config('linda_school.actor_id',$1,true)", [actorId]);
    return action(client);
  };
  // pg.Pool in production; PGlite.transaction in the embedded integration suite.
  if (typeof db.connect !== 'function') {
    if (typeof db.transaction !== 'function') throw new Error('A transactional database is required');
    return db.transaction(run);
  }
  const client = await db.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    // Fail closed if migrations are missing or an owner/BYPASSRLS URL is used.
    const check = await client.query("SELECT row_security_active('linda_school.lesson_attempts') AS enforced");
    if (check.rows[0]?.enforced !== true) throw new Error('Learning attempt RLS is not enforced');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { broken = true; }
    throw error;
  } finally {
    client.release(broken);
  }
}
