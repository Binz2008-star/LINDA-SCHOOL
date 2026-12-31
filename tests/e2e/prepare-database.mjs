// Destructive provisioning is deliberately avoided. This fixture only creates
// objects in the disposable GitHub Actions PostgreSQL service, never Neon.
import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { FamilyStore } from '../../server/family/store.js';

if (process.env.CI !== 'true' || process.env.LINDA_E2E_DISPOSABLE !== 'true') {
  throw new Error('E2E fixtures require an explicitly disposable CI service');
}
const admin = new pg.Pool({ connectionString: 'postgresql://postgres:e2e-admin-only@127.0.0.1:5432/linda_e2e', max: 1, connectionTimeoutMillis: 5000 });
try {
  const result = await admin.query("SELECT current_database() AS db, current_user AS role, to_regnamespace('linda_school') AS existing");
  if (result.rows[0].db !== 'linda_e2e' || result.rows[0].role !== 'postgres' || result.rows[0].existing !== null) {
    throw new Error('Expected an empty disposable CI database');
  }
  for (const filename of ['001_family_accounts.sql', '002_attempt_rls.sql']) {
    await admin.query(await readFile(new URL('../../migrations/' + filename, import.meta.url), 'utf8'));
  }
  await admin.query("CREATE ROLE linda_app LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD 'e2e-runtime-only'");
  await admin.query('GRANT USAGE ON SCHEMA linda_school TO linda_app');
  await admin.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA linda_school TO linda_app');
  const store = new FamilyStore(admin);
  await store.createParent({ username: 'guardian_alpha', nickname: 'Synthetic guardian A', password: 'synthetic-guardian-a' });
  await store.createParent({ username: 'guardian_beta', nickname: 'Synthetic guardian B', password: 'synthetic-guardian-b' });
} finally {
  await admin.end();
}

const app = new pg.Pool({ connectionString: 'postgresql://linda_app:e2e-runtime-only@127.0.0.1:5432/linda_e2e', max: 1 });
try {
  const check = await app.query("SELECT current_user, row_security_active('linda_school.lesson_attempts') AS enforced");
  if (check.rows[0].current_user !== 'linda_app' || !check.rows[0].enforced) throw new Error('Runtime RLS not enabled');
  await app.query(await readFile(new URL('../rls/verify-attempt-isolation.sql', import.meta.url), 'utf8'));
  const after = await app.query("SELECT count(*)::int AS accounts FROM linda_school.accounts");
  if (after.rows[0].accounts !== 2) throw new Error('RLS probe fixtures were not rolled back');
  console.log('Disposable PostgreSQL setup, real runtime-role RLS probe and fixture rollback passed.');
} finally {
  await app.end();
}
