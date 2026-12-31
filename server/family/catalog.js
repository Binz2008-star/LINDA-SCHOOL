// Versioned, synthetic starter lessons. Correct answers remain server-side;
// no learner names, open-ended text, photos, or external AI are involved.
const primary = [
  { id: 'ar-v1', subject: 'arabic', title: 'اللغة العربية: الجملة', questions: [
    { prompt: 'أيّ كلمة تدل على فعل؟', options: ['كتاب', 'قرأ', 'مدرسة'], correct: 1 },
    { prompt: 'أيّ علامة نضعها في نهاية السؤال؟', options: ['؟', '،', '.'], correct: 0 },
  ] },
  { id: 'en-v1', subject: 'english', title: 'English: everyday words', questions: [
    { prompt: 'What do we use to write?', options: ['A pen', 'A chair', 'A shoe'], correct: 0 },
    { prompt: 'Choose the correct sentence.', options: ['I is happy.', 'I are happy.', 'I am happy.'], correct: 2 },
  ] },
  { id: 'math-v1', subject: 'math', title: 'الرياضيات: الأعداد', questions: [
    { prompt: 'كم ناتج 7 + 5؟', options: ['10', '12', '13'], correct: 1 },
    { prompt: 'أي عدد أكبر؟', options: ['9', '14', '7'], correct: 1 },
  ] },
  { id: 'science-v1', subject: 'science', title: 'العلوم: الطبيعة', questions: [
    { prompt: 'ماذا يحتاج النبات لينمو؟', options: ['الماء والضوء', 'البلاستيك', 'الزجاج فقط'], correct: 0 },
    { prompt: 'ما الحالة التي يكون عليها الجليد؟', options: ['غازية', 'سائلة', 'صلبة'], correct: 2 },
  ] },
  { id: 'islamic-v1', subject: 'islamic', title: 'التربية الإسلامية: العبادات', questions: [
    { prompt: 'كم عدد الصلوات المفروضة في اليوم والليلة؟', options: ['ثلاث', 'خمس', 'سبع'], correct: 1 },
    { prompt: 'في أي شهر يصوم المسلمون الصيام المفروض؟', options: ['رمضان', 'شوال', 'محرم'], correct: 0 },
  ] },
  { id: 'values-v1', subject: 'values', title: 'القيم: الصدق والتعاون', questions: [
    { prompt: 'ماذا تفعل عندما تخطئ؟', options: ['أخفي الخطأ', 'أقول الحقيقة وأصلحه', 'ألوم الآخرين'], correct: 1 },
    { prompt: 'كيف تساعد زميلاً يحتاج المساعدة؟', options: ['أستهزئ به', 'أتجاهله', 'أتعاون معه باحترام'], correct: 2 },
  ] },
];
const early = [
  { id: 'ar-early-v1', subject: 'arabic', title: 'العربية: الحروف والكلمات', questions: [
    { prompt: 'بأي حرف تبدأ كلمة باب؟', options: ['م', 'ب', 'س'], correct: 1 },
    { prompt: 'أي كلمة اسم حيوان؟', options: ['قطة', 'باب', 'قلم'], correct: 0 },
  ] },
  { id: 'en-early-v1', subject: 'english', title: 'English: first words', questions: [
    { prompt: 'Which is a color?', options: ['Red', 'Dog', 'Book'], correct: 0 },
    { prompt: 'Which is an animal?', options: ['Pen', 'Cat', 'Table'], correct: 1 },
  ] },
  { id: 'math-early-v1', subject: 'math', title: 'الرياضيات: العدّ', questions: [
    { prompt: 'كم ناتج 2 + 1؟', options: ['2', '3', '4'], correct: 1 },
    { prompt: 'أي عدد أصغر؟', options: ['5', '7', '3'], correct: 2 },
  ] },
  { id: 'science-early-v1', subject: 'science', title: 'العلوم: الحواس', questions: [
    { prompt: 'بماذا نرى؟', options: ['العينين', 'الأذنين', 'الأنف'], correct: 0 },
    { prompt: 'بماذا نسمع؟', options: ['اليدين', 'الأذنين', 'القدمين'], correct: 1 },
  ] },
  { id: 'islamic-early-v1', subject: 'islamic', title: 'التربية الإسلامية: التحية', questions: [
    { prompt: 'ما تحية الإسلام؟', options: ['السلام عليكم', 'تصبح على خير', 'إلى اللقاء'], correct: 0 },
    { prompt: 'ماذا نقول رداً على السلام عليكم؟', options: ['مرحباً فقط', 'وعليكم السلام', 'إلى اللقاء'], correct: 1 },
  ] },
  { id: 'values-early-v1', subject: 'values', title: 'القيم: الاحترام', questions: [
    { prompt: 'ماذا نقول عندما يساعدنا شخص؟', options: ['شكراً', 'ابتعد', 'لا شيء'], correct: 0 },
    { prompt: 'ماذا نفعل عندما نحتاج المساعدة؟', options: ['نصرخ', 'نطلبها بأدب', 'نؤذي أحداً'], correct: 1 },
  ] },
];
const middle = [
  { id: 'ar-middle-v1', subject: 'arabic', title: 'العربية: النحو والتعبير', questions: [
    { prompt: 'ما نوع جملة «قرأ الطالب الكتاب»؟', options: ['اسمية', 'فعلية', 'استفهامية'], correct: 1 },
    { prompt: 'ما الفاعل في جملة «كتب الطالب الدرس»؟', options: ['كتب', 'الدرس', 'الطالب'], correct: 2 },
  ] },
  { id: 'en-middle-v1', subject: 'english', title: 'English: grammar', questions: [
    { prompt: 'Choose the past tense of go.', options: ['Gone', 'Went', 'Going'], correct: 1 },
    { prompt: 'Choose the correct comparison.', options: ['More fast', 'Fastest than', 'Faster than'], correct: 2 },
  ] },
  { id: 'math-middle-v1', subject: 'math', title: 'الرياضيات: الكسور والجبر', questions: [
    { prompt: 'كم ناتج 1/2 + 1/4؟', options: ['2/6', '3/4', '1/6'], correct: 1 },
    { prompt: 'إذا كان 3x = 15، فما قيمة x؟', options: ['3', '12', '5'], correct: 2 },
  ] },
  { id: 'science-middle-v1', subject: 'science', title: 'العلوم: المادة والطاقة', questions: [
    { prompt: 'ما وحدة قوة النظام الدولي؟', options: ['النيوتن', 'الكيلوغرام', 'المتر'], correct: 0 },
    { prompt: 'أي عملية تحوّل السائل إلى غاز؟', options: ['التجمد', 'التبخر', 'التكاثف'], correct: 1 },
  ] },
  { id: 'islamic-middle-v1', subject: 'islamic', title: 'التربية الإسلامية: أركان الإسلام', questions: [
    { prompt: 'كم عدد أركان الإسلام؟', options: ['أربعة', 'خمسة', 'ستة'], correct: 1 },
    { prompt: 'أي مما يلي من أركان الإسلام؟', options: ['الزكاة', 'السباحة', 'القراءة الحرة'], correct: 0 },
  ] },
  { id: 'values-middle-v1', subject: 'values', title: 'القيم: المسؤولية الرقمية', questions: [
    { prompt: 'وجدت خبراً مفاجئاً على الإنترنت. ماذا تفعل قبل نشره؟', options: ['أنشر فوراً', 'أتحقق من مصدر موثوق', 'أضيف تفاصيل غير مؤكدة'], correct: 1 },
    { prompt: 'طلب شخص غريب كلمة المرور. ما التصرف الصحيح؟', options: ['أرسلها', 'أخبر صديقاً بها', 'أرفض وأخبر شخصاً بالغاً موثوقاً'], correct: 2 },
  ] },
];
const tracks = Object.freeze({ early, primary, middle });
export function publicLessons(level) {
  const lessons = tracks[level] ?? [];
  return lessons.map(({ id, subject, title, questions }) => ({
    id, subject, title, questions: questions.map(({ prompt, options }) => ({ prompt, options })),
  }));
}
export function gradeLesson(lessonId, answers, level) {
  const lesson = (tracks[level] ?? []).find(item => item.id === lessonId);
  if (!lesson || !Array.isArray(answers) || answers.length !== lesson.questions.length) return null;
  if (answers.some((answer, i) => !Number.isInteger(answer) || answer < 0 || answer >= lesson.questions[i].options.length)) return null;
  return {
    correct: answers.filter((answer, i) => answer === lesson.questions[i].correct).length,
    total: lesson.questions.length,
  };
}
