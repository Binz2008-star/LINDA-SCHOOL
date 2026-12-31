import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

type Level = 'early' | 'primary' | 'middle';
type Account = { id: string; username: string; nickname: string; role: 'parent' | 'child'; learning_level: Level | null };
type Child = { id: string; username: string; nickname: string; learning_level: Level; attempts: number; lessons_completed: number };
type Progress = { lesson_id: string; attempts: number; best_correct: number; total: number };
type Lesson = { id: string; subject: string; title: string; questions: Array<{ prompt: string; options: string[] }> };
type Score = { correct: number; total: number };

class FamilyError extends Error {
  constructor(readonly status: number) { super('Family accounts request failed'); }
}
async function api<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch('/api/family' + path, {
    method: data === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    ...(data === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  });
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new FamilyError(503);
  if (!response.ok) throw new FamilyError(response.status);
  return response.json() as Promise<T>;
}
function message(error: unknown) {
  if (error instanceof FamilyError) {
    if (error.status === 401) return 'بيانات الدخول غير صحيحة أو انتهت الجلسة.';
    if (error.status === 403) return 'هذا الإجراء غير مسموح لهذا الحساب.';
    if (error.status === 409) return 'الاسم غير متاح أو يوجد تعارض في الطلب.';
    if (error.status === 429) return 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.';
    if (error.status === 400) return 'تأكد من البيانات المدخلة.';
    if (error.status === 503 || error.status === 404) return 'الحسابات السحابية غير مفعّلة على هذا الخادم.';
  }
  return 'تعذر إكمال الطلب. حاول مرة أخرى.';
}

const inputClass = 'w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900';
const buttonClass = 'rounded-xl bg-indigo-700 px-5 py-3 text-white font-bold disabled:opacity-40';
const cardClass = 'rounded-2xl bg-white p-5 shadow-sm border border-slate-100';
const levelLabels: Record<Level, string> = { early: 'مبكر', primary: 'ابتدائي', middle: 'متوسط' };

function ProgressList({ rows }: { rows: Progress[] }) {
  if (!rows.length) return <p className="text-slate-500">لا توجد محاولات محفوظة بعد.</p>;
  const labels: Record<string, string> = { ar: 'العربية', en: 'الإنجليزية', math: 'الرياضيات', science: 'العلوم', islamic: 'التربية الإسلامية', values: 'القيم' };
  return <ul className="space-y-2">{rows.map(row => <li key={row.lesson_id} className="flex justify-between rounded-xl bg-slate-50 p-3">
    <span>{labels[row.lesson_id.split('-')[0]] ?? row.lesson_id}</span>
    <span className="font-bold" dir="ltr">{row.best_correct}/{row.total} · {row.attempts}</span>
  </li>)}</ul>;
}

function GuardianDashboard({ report }: { report: (error: unknown) => void }) {
  const [children, setChildren] = useState<Child[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const selection = useRef(0);
  const refresh = async () => {
    const data = await api<{ children: Child[] }>('/children');
    setChildren(data.children);
    setLoaded(true);
  };
  useEffect(() => { void refresh().catch(report); }, [report]);
  async function createChild(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    try {
      await api('/children', {
        username: fields.get('username'), nickname: fields.get('nickname'),
        password: fields.get('password'), level: fields.get('level'),
      });
      form.reset();
      await refresh();
    } catch (error) { report(error); }
    finally { setBusy(false); }
  }
  async function viewChild(id: string) {
    const version = ++selection.current;
    setSelected(id); setProgress([]);
    try {
      const result = await api<{ progress: Progress[] }>('/children/' + encodeURIComponent(id) + '/progress');
      if (version === selection.current) setProgress(result.progress);
    } catch (error) { if (version === selection.current) report(error); }
  }
  return <div className="grid gap-5 lg:grid-cols-2">
    <section className={cardClass}>
      <h2 className="text-xl font-black mb-4">إضافة حساب للطفل</h2>
      <p className="mb-4 text-sm text-slate-600">استخدم اسماً مستعاراً واسم دخول فريداً. لا تطلب تاريخ الميلاد أو بيانات شخصية.</p>
      <form className="grid gap-3" onSubmit={createChild}>
        <label>اسم مستعار<input className={inputClass} name="nickname" required maxLength={40} autoComplete="off" /></label>
        <label>اسم الدخول<input className={inputClass} name="username" pattern="[a-zA-Z0-9_][a-zA-Z0-9_.-]{2,39}" required dir="ltr" autoComplete="off" /></label>
        <label>كلمة مرور (12 حرفاً على الأقل)<input className={inputClass} name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" dir="ltr" /></label>
        <label>المستوى<select className={inputClass} name="level" defaultValue="primary">{Object.entries(levelLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <button disabled={busy} className={buttonClass}>{busy ? 'جارٍ الحفظ...' : 'إنشاء الحساب'}</button>
      </form>
    </section>
    <section className={cardClass}>
      <h2 className="text-xl font-black mb-4">أطفالي والتقدم الدراسي</h2>
      {!loaded && <p className="text-slate-500">جارٍ تحميل الحسابات...</p>}
      {loaded && !children.length && <p className="text-slate-500">أضف أول حساب للبدء.</p>}
      <div className="space-y-2">
        {children.map(child => <button key={child.id} onClick={() => void viewChild(child.id)} className={'block w-full rounded-xl border p-4 text-right ' + (selected === child.id ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200')}>
          <span className="font-bold">{child.nickname}</span><span className="block text-sm text-slate-600">{levelLabels[child.learning_level]} · {child.lessons_completed} دروس · {child.attempts} محاولات</span>
        </button>)}
      </div>
      {selected && <div className="mt-5"><h3 className="font-bold mb-3">أفضل النتائج لكل درس</h3><ProgressList rows={progress} /></div>}
    </section>
  </div>;
}

function LearnerDashboard({ report }: { report: (error: unknown) => void }) {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [attemptId, setAttemptId] = useState('');
  const [answers, setAnswers] = useState<Array<number | null>>([]);
  const [score, setScore] = useState<Score | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function refreshProgress() { setProgress((await api<{ progress: Progress[] }>('/progress')).progress); }
  useEffect(() => {
    void Promise.all([api<{ lessons: Lesson[] }>('/catalog'), api<{ progress: Progress[] }>('/progress')])
      .then(([catalog, result]) => { setLessons(catalog.lessons); setProgress(result.progress); }).catch(report);
  }, [report]);
  function begin(item: Lesson) {
    setLesson(item); setAttemptId(crypto.randomUUID()); setAnswers(item.questions.map(() => null)); setScore(null);
  }
  async function submit() {
    if (!lesson || answers.some(value => value === null) || pending.current) return;
    pending.current = true; setBusy(true);
    try {
      const result = await api<{ record: Score }>('/attempts', { attemptId, lessonId: lesson.id, answers });
      setScore(result.record); await refreshProgress();
    } catch (error) { report(error); }
    finally { pending.current = false; setBusy(false); }
  }
  const recommended = [...lessons].sort((left, right) => {
    const rank = (item: Lesson) => {
      const result = progress.find(row => row.lesson_id === item.id);
      return result ? result.best_correct / result.total : -1;
    };
    return rank(left) - rank(right);
  })[0];
  return <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
    <section className={cardClass}>
      <h2 className="text-xl font-black mb-4">{lesson ? lesson.title : 'الدروس التجريبية'}</h2>
      {!lesson ? <><div className="mb-4 rounded-xl bg-indigo-100 p-4">{recommended && <><p className="text-sm text-indigo-800">الدرس المقترح التالي</p><button onClick={() => begin(recommended)} className="font-bold text-indigo-900">{recommended.title}</button></>}</div><div className="grid gap-3 sm:grid-cols-2">{lessons.map(item => <button key={item.id} className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 font-bold text-indigo-900" onClick={() => begin(item)}>{item.title}</button>)}</div></> :
        <div className="space-y-4">
          {lesson.questions.map((question, qi) => <fieldset key={qi} className="rounded-xl border border-slate-200 p-4" disabled={busy || score !== null}>
            <legend className="font-bold px-1">{question.prompt}</legend>
            {question.options.map((option, oi) => <label key={oi} className="flex gap-3 items-center p-2 cursor-pointer"><input type="radio" name={`question-${qi}`} checked={answers[qi] === oi} onChange={() => setAnswers(current => current.map((value, i) => i === qi ? oi : value))} />{option}</label>)}
          </fieldset>)}
          {score ? <div className="rounded-xl bg-emerald-50 p-4"><p className="font-bold">نتيجتك: {score.correct} من {score.total}</p><p>تم حفظ المحاولة في حسابك.</p></div> : <button className={buttonClass} disabled={busy || answers.some(answer => answer === null)} onClick={() => void submit()}>{busy ? 'جارٍ الحفظ...' : 'تسليم الإجابات'}</button>}
          <button className="text-indigo-700 font-bold block" disabled={busy} onClick={() => setLesson(null)}>العودة إلى الدروس</button>
        </div>}
    </section>
    <aside className={cardClass}><h2 className="text-xl font-black mb-4">تقدمي الدراسي</h2><ProgressList rows={progress} /></aside>
  </div>;
}

export default function AccountSchool() {
  const [account, setAccount] = useState<Account | null>(null);
  const [initial, setInitial] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reportRef = useRef((reason: unknown) => {
    setError(message(reason));
    if (reason instanceof FamilyError && reason.status === 401) setAccount(null);
  });
  const report = reportRef.current;
  useEffect(() => {
    let active = true;
    void api<{ account: Account }>('/session').then(data => { if (active) setAccount(data.account); })
      .catch(reason => {
        if (!active) return;
        if (reason instanceof FamilyError && [503,404].includes(reason.status)) setUnavailable(true);
        else if (!(reason instanceof FamilyError && reason.status === 401)) report(reason);
      }).finally(() => { if (active) setInitial(false); });
    return () => { active = false; };
  }, [report]);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true); setError('');
    try {
      const result = await api<{ account: Account }>('/login', { username: values.get('username'), password: values.get('password') });
      form.reset();
      setAccount(result.account);
    } catch (reason) { report(reason); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true); setError('');
    try { await api('/logout', {}); setAccount(null); }
    catch (reason) { report(reason); }
    finally { setBusy(false); }
  }
  return <main dir="rtl" className="min-h-screen bg-slate-50 p-4 md:p-8">
    <div className="max-w-5xl mx-auto space-y-5">
      <header className="rounded-3xl bg-gradient-to-l from-indigo-800 to-indigo-600 text-white p-6 flex items-center justify-between gap-4 flex-wrap">
        <div><h1 className="text-2xl font-black">مدرسة الأبطال · الحسابات الأسرية</h1><p className="text-indigo-100 mt-1">نسخة تجريبية مع تقدم محفوظ على الخادم</p></div>
        {account && <button className="rounded-xl bg-indigo-950 px-4 py-2" disabled={busy} onClick={() => void logout()}>خروج</button>}
      </header>
      <a className="text-indigo-700 underline block" href="/">العودة إلى المدرسة المحلية</a>
      {error && <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800">{error}</div>}
      {initial ? <p>جارٍ التحقق من الجلسة...</p> : unavailable ? <div className={cardClass}><h2 className="font-bold">الحسابات السحابية لم تُفعّل بعد.</h2><p>يمكنك متابعة استخدام المدرسة المحلية بدون تغيير.</p></div> :
        !account ? <section className={cardClass + ' max-w-md mx-auto'}><h2 className="text-xl font-bold mb-4">تسجيل الدخول</h2><form className="space-y-3" onSubmit={login}>
          <label className="block">اسم الدخول<input className={inputClass} name="username" required maxLength={40} autoComplete="username" dir="ltr" /></label>
          <label className="block">كلمة المرور<input className={inputClass} type="password" name="password" required maxLength={128} autoComplete="current-password" dir="ltr" /></label>
          <button className={buttonClass + ' w-full'} disabled={busy}>{busy ? 'جارٍ الدخول...' : 'دخول'}</button>
        </form><p className="text-sm text-slate-500 mt-4">يُنشئ مدير المدرسة حساب ولي الأمر أولاً بطريقة آمنة.</p></section> :
        <><p className="text-xl font-bold">أهلاً بك، {account.nickname}</p>{account.role === 'parent' ? <GuardianDashboard key={account.id} report={report} /> : <LearnerDashboard key={account.id} report={report} />}</>}
    </div>
  </main>;
}
