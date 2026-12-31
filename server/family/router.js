import express from 'express';
import { z } from 'zod';
import { FamilyStore } from './store.js';
import { normalizeUsername, readSessionCookie, sessionCookie, validPassword, validUsername } from './security.js';
import { gradeLesson, publicLessons } from './catalog.js';

const username = z.string().transform(normalizeUsername).refine(validUsername);
const password = z.string().refine(validPassword);
const nickname = z.string().trim().min(1).max(40);
const loginSchema = z.object({ username, password }).strict();
const childSchema = z.object({
  username, password, nickname, level: z.enum(['early', 'primary', 'middle']),
}).strict();
const attemptSchema = z.object({
  attemptId: z.string().uuid(), lessonId: z.string().min(1).max(80),
  answers: z.array(z.number().int().min(0).max(5)).min(1).max(20),
}).strict();
const asyncRoute = fn => (req, res, next) => { Promise.resolve().then(() => fn(req, res)).catch(next); };
const failure = (res, code, message) => res.status(code).json({ error: message });

export function createFamilyRouter(db, { origin, secureCookies = true }) {
  const router = express.Router();
  const store = new FamilyStore(db);
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  // This is a same-origin application. Cookie-authenticated mutations require
  // an exact configured Origin and JSON; never infer trust from Host headers.
  router.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (req.get('Origin') !== origin) return failure(res, 403, 'Invalid origin');
      if (!req.is('application/json')) return failure(res, 415, 'JSON required');
    }
    next();
  });
  router.use(express.json({ limit: '16kb' }));
  async function account(req, res, role) {
    const token = readSessionCookie(req.get('Cookie'));
    const actor = token ? await store.session(token) : null;
    if (!actor) { failure(res, 401, 'Sign in required'); return null; }
    if (role && actor.role !== role) { failure(res, 403, 'Forbidden'); return null; }
    return actor;
  }

  router.post('/login', asyncRoute(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return failure(res, 400, 'Invalid credentials format');
    const result = await store.tryLogin(parsed.data.username, parsed.data.password, req.ip || 'unknown');
    if (result.limited) return failure(res, 429, 'Try again later');
    if (result.invalid) return failure(res, 401, 'Invalid credentials');
    const oldToken = readSessionCookie(req.get('Cookie'));
    if (oldToken) await store.logout(oldToken);
    res.set('Set-Cookie', sessionCookie(result.token, secureCookies));
    return res.json({ account: result.account });
  }));
  router.post('/logout', asyncRoute(async (req, res) => {
    const token = readSessionCookie(req.get('Cookie'));
    if (token) await store.logout(token);
    res.set('Set-Cookie', sessionCookie('', secureCookies, 0));
    res.json({ ok: true });
  }));
  router.get('/session', asyncRoute(async (req, res) => {
    const actor = await account(req, res);
    if (actor) res.json({ account: actor });
  }));
  router.get('/children', asyncRoute(async (req, res) => {
    const actor = await account(req, res, 'parent');
    if (actor) res.json({ children: await store.children(actor.id) });
  }));
  router.post('/children', asyncRoute(async (req, res) => {
    const actor = await account(req, res, 'parent');
    if (!actor) return;
    const parsed = childSchema.safeParse(req.body);
    if (!parsed.success) return failure(res, 400, 'Invalid child account fields');
    if ((await store.children(actor.id)).length >= 50) return failure(res, 409, 'Child account limit reached');
    try {
      const child = await store.createChild(actor.id, parsed.data);
      if (!child) return failure(res, 403, 'Forbidden');
      return res.status(201).json({ child });
    } catch (error) {
      if (error?.code === '23505') return failure(res, 409, 'Username is unavailable');
      throw error;
    }
  }));
  router.get('/children/:id/progress', asyncRoute(async (req, res) => {
    const actor = await account(req, res, 'parent');
    if (!actor) return;
    if (!z.string().uuid().safeParse(req.params.id).success) return failure(res, 404, 'Not found');
    const progress = await store.childProgress(actor.id, req.params.id);
    return progress === null ? failure(res, 404, 'Not found') : res.json({ progress });
  }));
  router.get('/catalog', asyncRoute(async (req, res) => {
    const actor = await account(req, res, 'child');
    if (actor) res.json({ lessons: publicLessons(actor.learning_level) });
  }));
  router.get('/progress', asyncRoute(async (req, res) => {
    const actor = await account(req, res, 'child');
    if (actor) res.json({ progress: await store.progress(actor.id) });
  }));
  router.post('/attempts', asyncRoute(async (req, res) => {
    const actor = await account(req, res, 'child');
    if (!actor) return;
    const parsed = attemptSchema.safeParse(req.body);
    if (!parsed.success) return failure(res, 400, 'Invalid attempt');
    const { attemptId, lessonId, answers } = parsed.data;
    const grade = gradeLesson(lessonId, answers, actor.learning_level);
    if (!grade) return failure(res, 400, 'Invalid lesson answers');
    const result = await store.recordAttempt(actor.id, attemptId, lessonId, grade);
    if (result.conflict) return failure(res, 409, 'Attempt ID conflict');
    return res.status(result.replayed ? 200 : 201).json(result);
  }));
  router.use((_req, res) => failure(res, 404, 'Not found'));
  router.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error?.type === 'entity.too.large') return failure(res, 413, 'Request too large');
    if (error?.type === 'entity.parse.failed') return failure(res, 400, 'Invalid JSON');
    // Avoid logging request bodies, passwords, session tokens or connection URLs.
    console.error('Family API error', typeof error?.code === 'string' ? error.code : 'internal');
    return failure(res, 503, 'Family accounts unavailable');
  });
  return router;
}
