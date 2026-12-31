import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const params = { N: 32768, r: 8, p: 3, maxmem: 128 * 1024 * 1024 };
const tag = 'scrypt-v1';
const dummySalt = randomBytes(16);

export const normalizeUsername = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
export const validUsername = value => /^[a-z0-9_][a-z0-9_.-]{2,39}$/.test(value);
export const validPassword = value => typeof value === 'string' && value.length >= 12 && value.length <= 128;
export function sha256(value) { return createHash('sha256').update(value).digest('hex'); }

export async function hashPassword(password) {
  if (!validPassword(password)) throw new Error('Password must contain 12 to 128 characters');
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 32, params);
  return [tag, salt.toString('hex'), Buffer.from(derived).toString('hex')].join('$');
}

export async function verifyPassword(password, encoded) {
  if (!validPassword(password)) return false;
  const [algorithm, saltHex, hashHex] = typeof encoded === 'string' ? encoded.split('$') : [];
  const valid = algorithm === tag && /^[0-9a-f]{32}$/.test(saltHex ?? '') && /^[0-9a-f]{64}$/.test(hashHex ?? '');
  const salt = valid ? Buffer.from(saltHex, 'hex') : dummySalt;
  const expected = valid ? Buffer.from(hashHex, 'hex') : Buffer.alloc(32);
  const derived = Buffer.from(await scrypt(password, salt, expected.length, params));
  return timingSafeEqual(expected, derived) && valid;
}

export const newSessionToken = () => randomBytes(32).toString('base64url');
export const validSessionToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
export const SESSION_COOKIE = 'linda_family_session';
export const SESSION_SECONDS = 8 * 60 * 60;
export function readSessionCookie(header) {
  if (typeof header !== 'string') return null;
  const matches = header.split(';').map(part => part.trim()).filter(part => part.startsWith(SESSION_COOKIE + '='));
  if (matches.length !== 1) return null;
  const token = matches[0].slice(SESSION_COOKIE.length + 1);
  return validSessionToken(token) ? token : null;
}
export function sessionCookie(token, secure, maxAge = SESSION_SECONDS) {
  return `${SESSION_COOKIE}=${token}; Path=/api/family; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}
