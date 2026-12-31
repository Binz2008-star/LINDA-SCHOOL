import express from 'express';
import pg from 'pg';
import { createFamilyRouter } from './router.js';

export function familyRouterFromEnv(env = process.env) {
  if (env.FAMILY_ACCOUNTS_ENABLED !== 'true') {
    const router = express.Router();
    router.use((_req, res) => res.set('Cache-Control', 'no-store').status(503).json({ error: 'Family accounts are not configured' }));
    return router;
  }
  if (!env.DATABASE_URL || !env.FAMILY_ORIGIN) throw new Error('Family accounts require DATABASE_URL and FAMILY_ORIGIN');
  const origin = new URL(env.FAMILY_ORIGIN);
  const local = origin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname) &&
    env.FAMILY_ALLOW_INSECURE_LOCAL === 'true';
  if (origin.origin !== env.FAMILY_ORIGIN || (origin.protocol !== 'https:' && !local)) {
    throw new Error('FAMILY_ORIGIN must be an exact HTTPS origin; local HTTP requires explicit opt-in');
  }
  const database = new URL(env.DATABASE_URL);
  const localDb = ['localhost','127.0.0.1','[::1]'].includes(database.hostname);
  if (!localDb && database.searchParams.get('sslmode') !== 'verify-full') {
    throw new Error('Remote PostgreSQL URL requires sslmode=verify-full');
  }
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 5, connectionTimeoutMillis: 5000, query_timeout: 8000 });
  pool.on('error', () => console.error('Family database pool error'));
  return createFamilyRouter(pool, { origin: origin.origin, secureCookies: !local });
}
