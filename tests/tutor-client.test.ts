import test from 'node:test';
import assert from 'node:assert/strict';
import { tutorPayload, tutorLevel, requestTutor } from '../client/src/lib/tutorClient';
import { CHILDREN } from '../client/src/lib/children';

test('browser strips profile identity and uses coarse level', () => {
  const profile = Object.values(CHILDREN)[0];
  const input = {
    question: { question: `${profile.nameEn} counts two apples`, options: ['1', '2'], correctAnswer: 1, privateField: 'never send' },
    selectedIndex: 0, subject: 'math', title: `${profile.nameAr} learns numbers`,
    language: 'en' as const, level: tutorLevel(profile.age), extraSupport: true,
    learner: profile,
  };
  assert.equal(tutorPayload(input), null);
  const serialized = JSON.stringify(tutorPayload({
    ...input, title: 'Addition', question: { ...input.question, question: '2+2?' },
  }));
  assert(!serialized.includes(profile.nameAr));
  assert(!serialized.includes(profile.nameEn));
  assert(!serialized.includes('privateField'));
  assert(!serialized.includes('learner'));
  assert.equal(tutorLevel(7), 'early');
  assert.equal(tutorLevel(10), 'primary');
  assert.equal(tutorLevel(13), 'middle');
});
test('browser requests only same-origin tutor endpoint and consumes its contract', async () => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    assert.equal(input, '/api/tutor');
    assert.equal(init?.headers && 'Authorization' in init.headers, false);
    assert.equal(init?.method, 'POST');
    return new Response(JSON.stringify({ explanation: 'Test explanation' }), { status: 200 });
  };
  try {
    const result = await requestTutor({
      question: { question: '2+2?', options: ['3', '4'], correctAnswer: 1 },
      selectedIndex: 0, subject: 'math', title: 'Add', language: 'en', level: 'primary',
    }, new AbortController().signal);
    assert.equal(result, 'Test explanation');
  } finally { globalThis.fetch = oldFetch; }
});
