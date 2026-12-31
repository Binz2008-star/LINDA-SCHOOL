import { CHILDREN } from '@/lib/children';

export type TutorLevel = 'early' | 'primary' | 'middle';
export function tutorLevel(age?: number): TutorLevel {
  return age !== undefined && age <= 8 ? 'early' : age !== undefined && age >= 12 ? 'middle' : 'primary';
}

interface TutorQuestion {
  question: string;
  options: string[];
  correctAnswer: number;
}
interface TutorInput {
  question: TutorQuestion;
  selectedIndex: number;
  subject: string;
  title: string;
  language: 'ar' | 'en';
  level: TutorLevel;
  extraSupport?: boolean;
}

// Prepared examples sometimes contain profile names (which can also be
// legitimate answer choices). Use the trusted local explanation in this
// case instead of changing educational meaning or sending names.
function containsProfileName(text: string): boolean {
  return Object.values(CHILDREN).some(profile =>
    text.includes(profile.nameAr) || new RegExp(`\\b${profile.nameEn}\\b`, 'i').test(text),
  );
}

export function tutorPayload(input: TutorInput) {
  const { question, selectedIndex, subject, title, language, level, extraSupport } = input;
  if ([title, question.question, ...question.options].some(containsProfileName)) return null;
  return {
    mode: 'answer-explanation',
    lesson: { subject, title },
    question: {
      question: question.question,
      options: question.options,
      correctAnswer: question.correctAnswer,
    },
    selectedIndex, language, level, extraSupport: extraSupport === true,
  };
}

export async function requestTutor(input: TutorInput, signal: AbortSignal): Promise<string> {
  const payload = tutorPayload(input);
  if (!payload) throw new Error('Use local explanation for family-specific content');
  const response = await fetch('/api/tutor', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error('Tutor unavailable');
  const data = await response.json() as { explanation?: unknown };
  if (typeof data.explanation !== 'string' || !data.explanation.trim()) throw new Error('Tutor response unavailable');
  return data.explanation.trim();
}
