import { buildTutorRequest, safeExplanation } from './tutor-policy.js';
const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 40;

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (process.env.VERCEL === '1' && typeof forwarded === 'string') return forwarded.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function rateLimited(req) {
  const store = globalThis.__familyTutorRateLimit || new Map();
  globalThis.__familyTutorRateLimit = store;
  const now = Date.now();
  const key = getClientIp(req);
  for (const [ip, entry] of store) {
    if (now - entry.startedAt > WINDOW_MS) store.delete(ip);
  }
  if (store.size >= 10_000 && !store.has(key)) return true;
  const current = store.get(key);

  if (!current || now - current.startedAt > WINDOW_MS) {
    store.set(key, { startedAt: now, count: 1 });
    return false;
  }

  current.count += 1;
  store.set(key, current);
  return current.count > MAX_REQUESTS_PER_WINDOW;
}

async function callDeepSeek(apiKey, systemPrompt, userPrompt) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(DEEPSEEK_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        max_tokens: 320,
        temperature: 0.5,
        top_p: 0.9,
      }),
    });

    if (!response.ok) {
      console.error('DeepSeek tutor error', response.status);
      return { error: 'Tutor service failed', status: 502 };
    }

    const data = await response.json();
    const explanation = safeExplanation(data?.choices?.[0]?.message?.content);
    if (!explanation) return { error: 'Tutor returned no explanation', status: 502 };
    return { explanation };
  } finally {
    clearTimeout(timeout);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { error: 'Method not allowed' });
  }

  if (rateLimited(req)) {
    return send(res, 429, { error: 'Too many tutor requests. Please try again later.' });
  }

  const contentLength = Number(req.headers?.['content-length'] || 0);
  if (contentLength > 16_000) {
    return send(res, 413, { error: 'Request too large' });
  }

  try {
    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      if (Buffer.byteLength(JSON.stringify(body), 'utf8') > 16_000) {
        return send(res, 413, { error: 'Request too large' });
      }
    } catch {
      return send(res, 400, { error: 'Invalid JSON' });
    }
    const request = buildTutorRequest(body);
    if (request.error) return send(res, request.status, { error: request.error });
    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (process.env.TUTOR_REMOTE_ENABLED !== 'true' || !apiKey) {
      return send(res, 503, { error: 'Remote tutor is disabled or not configured' });
    }
    const result = await callDeepSeek(apiKey, request.systemPrompt, request.userPrompt);
    if (result.error) return send(res, result.status, { error: result.error });
    return send(res, 200, { explanation: result.explanation, specialist: request.specialist });
  } catch (error) {
    if (error?.name === 'AbortError') {
      return send(res, 504, { error: 'Tutor timed out' });
    }
    console.error('Tutor endpoint error', error?.message || 'unknown');
    return send(res, 500, { error: 'Tutor request failed' });
  }
}
