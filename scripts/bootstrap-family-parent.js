// Deliberately a local operator command, not a public registration endpoint.
// Read the password from stdin without logging it. Use a verified test/admin
// database connection for provisioning; the application never runs migrations.
import pg from 'pg';
import { FamilyStore } from '../server/family/store.js';
import { normalizeUsername, validUsername, validPassword } from '../server/family/security.js';

async function main() {
  if (process.env.FAMILY_BOOTSTRAP_CONFIRM !== 'verified-education-database' || !process.env.FAMILY_DB_ADMIN_URL) {
    throw new Error('Confirm the exact education database and provide FAMILY_DB_ADMIN_URL');
  }
  const username = normalizeUsername(process.env.FAMILY_BOOTSTRAP_USERNAME);
  const nickname = (process.env.FAMILY_BOOTSTRAP_NICKNAME ?? '').trim();
  let password = '';
  for await (const chunk of process.stdin) {
    password += chunk.toString();
    if (password.length > 256) throw new Error('Invalid password input');
  }
  password = password.replace(/\r?\n$/, '');
  if (!validUsername(username) || !nickname || nickname.length > 40 || !validPassword(password)) {
    throw new Error('Provide username, nickname, and password (12–128 characters)');
  }
  const database = new URL(process.env.FAMILY_DB_ADMIN_URL);
  if (!['localhost','127.0.0.1','[::1]'].includes(database.hostname) && database.searchParams.get('sslmode') !== 'verify-full') {
    throw new Error('Remote PostgreSQL URL requires sslmode=verify-full');
  }
  const pool = new pg.Pool({ connectionString: process.env.FAMILY_DB_ADMIN_URL, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await new FamilyStore(pool).createParent({ username, nickname, password });
    console.log('Parent account created.');
  } finally {
    await pool.end();
  }
}
main().catch(error => {
  console.error('Parent account setup failed:', error?.code === '23505' ? 'Username unavailable' : 'Check configuration, schema and input');
  process.exitCode = 1;
});
