// The exercises of the word lessons (part 2) and the number lessons (part 3), as the validated prototype builds them. Numbers are
// drawn here, in the browser, when a lesson starts: none is ever in an address. Pure: the random source is a parameter.
import { lessonSteps, type Step } from './lesson-steps';
import { LESSONS } from './lessons';
import { NATIVE_DIGITS, NATIVE_TENS, NUMBER_LESSONS, ROMAN, SET_HINTS, SINO_DIGITS, near, parts, say, shuffle, why, type NumberSet, type Rng } from './numbers';
import { WORD_LESSONS, type Word } from './words';

export type Part = 'letters' | 'words' | 'numbers';
/** A lesson id: 'l', 'w' or 'n' and its index in that part. */
export type LessonId = `${'l' | 'w' | 'n'}${number}`;

const PARTS = { l: { part: 'letters', count: LESSONS.length }, w: { part: 'words', count: WORD_LESSONS.length }, n: { part: 'numbers', count: NUMBER_LESSONS.length } } as const;

export const partOf = (id: LessonId): Part => PARTS[id[0] as 'l'].part;
export const indexOf = (id: LessonId): number => Number(id.slice(1));
export const LESSON_TOTAL = LESSONS.length + WORD_LESSONS.length + NUMBER_LESSONS.length;

/** The finished lessons that still exist, once each: what a browser kept may name a lesson that is not there. */
export const knownDone = (done: readonly string[]): LessonId[] =>
  (['l', 'w', 'n'] as const).flatMap((p) => Array.from({ length: PARTS[p].count }, (_, i): LessonId => `${p}${i}`)).filter((id) => done.includes(id));

/** The address of a lesson is a fragment of the course page, never a query: '#lesson-l3'. */
export const lessonHash = (id: LessonId): string => `#lesson-${id}`;
export const lessonFromHash = (hash: string): LessonId | null => knownDone([hash.replace(/^#lesson-/, '')])[0] ?? null;

/** The next lesson of the same part, or null after its last one. */
export function nextId(id: LessonId): LessonId | null {
  const i = indexOf(id) + 1;
  return i < PARTS[id[0] as 'l'].count ? `${id[0] as 'l'}${i}` : null;
}

const choice = (ask: string, big: string, answer: string, wrong: readonly string[], korean: boolean, message: string, sayText: string, rng: Rng): Step =>
  ({ kind: 'choice', ask, big, options: shuffle([answer, ...wrong], rng), korean, answer, message, say: sayText });

/** Words and counting words: met three by three with their meaning, then written from the meaning. */
function meetThenWrite(words: readonly Word[], rng: Rng): Step[] {
  const rest = (w: Word): Word[] => shuffle(words.filter((z) => z !== w), rng).slice(0, 3);
  const message = (w: Word): string => `${w.ko} means "${w.en}".`;
  const steps: Step[] = [];
  for (let g = 0; g < words.length; g += 3) {
    const group = words.slice(g, g + 3);
    for (const w of group) steps.push({ kind: 'word', ko: w.ko, en: w.en, roman: w.roman });
    for (const w of shuffle(group, rng)) steps.push(choice('What does it mean?', w.ko, w.en, rest(w).map((z) => z.en), false, message(w), w.ko, rng));
  }
  for (const w of shuffle(words, rng)) steps.push(choice(`How do you write "${w.en}"?`, '', w.ko, rest(w).map((z) => z.ko), true, message(w), w.ko, rng));
  return steps;
}

export const wordSteps = (i: number, rng: Rng = Math.random): Step[] => meetThenWrite(WORD_LESSONS[i]!.words, rng);

const numberMessage = (set: NumberSet, n: number): string => `${n} is ${say(set, n)}.${why(set, n) ? ` ${why(set, n)}` : ''}`;

/** `count` different numbers from a to b. */
function draw(a: number, b: number, count: number, rng: Rng): number[] {
  return shuffle(Array.from({ length: b - a + 1 }, (_, i) => a + i), rng).slice(0, count);
}

export function numberSteps(i: number, rng: Rng = Math.random): Step[] {
  const u = NUMBER_LESSONS[i]!;
  // The second lesson shows its rule (zero) after the numbers, not before them.
  const ruleLast = i === 1;
  const steps: Step[] = u.rule && !ruleLast ? [{ kind: 'rule', rule: u.rule }] : [];
  if (u.counting) return [...steps, ...meetThenWrite(u.counting, rng)];
  if (u.which) {
    return [...steps, ...shuffle(u.which, rng).map((q): Step => ({
      kind: 'choice', ask: 'Which set do you use?', big: q.thing, options: ['Set 1', 'Set 2'], hints: [SET_HINTS[1], SET_HINTS[2]], korean: false,
      answer: `Set ${q.set}`, message: `${q.thing}: set ${q.set}. ${q.ko} is ${q.en}.`, say: q.ko,
    }))];
  }

  const set = u.set as NumberSet;
  const show = (n: number): Step => ({ kind: 'number', n, ko: say(set, n), roman: ROMAN[set][n] ?? '', why: why(set, n) });
  const which = (n: number, pool?: readonly number[]): Step => choice('Which number is it?', say(set, n), String(n), near(set, n, pool, rng).map(String), false, numberMessage(set, n), '', rng);
  const write = (n: number, pool?: readonly number[]): Step => choice(`How do you write ${n}?`, String(n), say(set, n), near(set, n, pool, rng).map((x) => say(set, x)), true, numberMessage(set, n), '', rng);

  if (u.list) {
    for (let g = 0; g < u.list.length; g += 3) {
      const group = u.list.slice(g, g + 3);
      steps.push(...group.map(show), ...shuffle(group, rng).map((n) => which(n, u.list)));
    }
    if (ruleLast && u.rule) steps.push({ kind: 'rule', rule: u.rule });
    return [...steps, ...shuffle(u.list, rng).map((n) => write(n, u.list))];
  }

  // A range: the examples, then numbers drawn now. Build, recognise, write, and type the last ones.
  const small = u.to! - u.from! < 11;
  const drawn = draw(u.from!, u.to!, small ? 9 : u.big ? 13 : 11, rng);
  const [a, b, c] = small ? [3, 5, 7] : [4, 7, 9];
  const build = (n: number): Step => {
    const wanted = parts(set, n);
    const pool = set === 1 ? SINO_DIGITS.slice(1) : [...NATIVE_TENS.slice(1), ...NATIVE_DIGITS.slice(1)];
    const extra = shuffle(pool.filter((z) => !wanted.includes(z)), rng).slice(0, (set === 1 ? 6 : 4) - wanted.length);
    return { kind: 'build', ask: `Build ${n}`, tiles: shuffle([...wanted, ...extra], rng), parts: wanted, message: numberMessage(set, n), say: '', compose: false };
  };
  steps.push(...(u.examples ?? []).map(show));
  steps.push(...drawn.slice(0, a).map((n) => (n > 10 && n < 100 && n % 10 ? build(n) : which(n))));
  steps.push(...drawn.slice(a, b).map((n) => which(n)), ...drawn.slice(b, c).map((n) => write(n)));
  steps.push(...drawn.slice(c).map((n): Step => ({ kind: 'pad', ask: 'Type the number', big: say(set, n), n, message: numberMessage(set, n) })));
  return steps;
}

export function stepsFor(id: LessonId, rng: Rng = Math.random): Step[] {
  const i = indexOf(id);
  return partOf(id) === 'letters' ? lessonSteps(i, rng) : partOf(id) === 'words' ? wordSteps(i, rng) : numberSteps(i, rng);
}

/** What the end screen shows: its title and the pairs just learnt. */
export function won(id: LessonId): { title: string; items: { ko: string; en: string }[] } {
  const i = indexOf(id);
  if (partOf(id) === 'words') return { title: 'You know these words now', items: WORD_LESSONS[i]!.words };
  if (partOf(id) === 'numbers') {
    const u = NUMBER_LESSONS[i]!;
    const items = u.counting ?? u.which?.filter((q) => q.ko === '세 시' || q.ko === '삼십 분')
      ?? (u.list ?? u.examples ?? []).map((n) => ({ ko: say(u.set as NumberSet, n), en: String(n) }));
    return { title: 'You can say these now', items };
  }
  const l = LESSONS[i]!;
  return { title: 'You can read this now', items: [l, ...l.extras].map((x) => ({ ko: x.k, en: x.name })) };
}
