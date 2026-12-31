import type { ChildProfile } from '@/lib/children';
import type { QuizQuestion } from '@/lib/quizData';
import { requestTutor, tutorLevel } from '@/lib/tutorClient';
import { useCallback, useEffect, useRef, useState } from 'react';

interface TutorState {
  explanation: string;
  loading: boolean;
  error: string | null;
}
interface ExplainOptions {
  weakTopics?: string[];
  accuracy?: number | null;
  child?: ChildProfile;
}
const initialState: TutorState = { explanation: '', loading: false, error: null };

export function useDeepSeekTutor() {
  const [state, setState] = useState<TutorState>(initialState);
  const abortRef = useRef<AbortController | null>(null);
  const reset = useCallback(() => {
    abortRef.current?.abort();
    setState(initialState);
  }, []);
  useEffect(() => () => abortRef.current?.abort(), []);

  const explain = useCallback(async (question: QuizQuestion, selectedIndex: number, options: ExplainOptions = {}) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const fallback = question.explanation || (question.language === 'ar' ? 'لا يوجد شرح متاح.' : 'No explanation available.');
    setState({ explanation: '', loading: true, error: null });
    const extraSupport = (options.accuracy != null && options.accuracy < 50) ||
      options.weakTopics?.some(topic => topic === question.subject || topic === question.lesson);
    try {
      const explanation = await requestTutor({
        question, selectedIndex, subject: question.subject, title: question.lesson || question.subject,
        language: question.language, level: tutorLevel(options.child?.age), extraSupport,
      }, controller.signal);
      if (!controller.signal.aborted) setState({ explanation, loading: false, error: null });
    } catch {
      if (!controller.signal.aborted) setState({ explanation: fallback, loading: false, error: null });
    }
  }, []);

  return { ...state, explain, reset };
}
