// The exercises of one letter lesson, as the validated prototype builds them. Pure: the random source is a parameter.
import { LESSONS } from './lessons';
import { LETTERS } from './letters';
import { shuffle, type Rng } from './numbers';

import type { Block, Rule } from './lessons';

const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const VOWELS = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const FINALS = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';

const isVowel = (c: string): boolean => VOWELS.includes(c);
/** ㅐ and ㅔ sound the same today: one is never offered against the other. */
export const same = (a: string, b: string): boolean => 'ㅐㅔ'.includes(a) && 'ㅐㅔ'.includes(b);

/** The syllable block of initial + vowel + final ('' for none), or null when the letters do not make one. */
export function mk(c: string, v: string, f = ''): string | null {
  const [i, j, k] = [INITIALS.indexOf(c), VOWELS.indexOf(v), f ? FINALS.indexOf(f) : 0];
  if (c.length !== 1 || v.length !== 1 || i < 0 || j < 0 || k < 0) return null;
  return String.fromCharCode(0xac00 + (i * 21 + j) * 28 + k);
}

/** The letters met in the lessons up to and including `i`. */
export const known = (i: number): string[] => [...new Set(LESSONS.slice(0, i + 1).flatMap((l) => l.newLetters))];

/** Three wrong letters of the same kind (vowel or consonant), from the known ones first. */
export function others(c: string, pool: readonly string[], rng: Rng): string[] {
  const fits = (z: string): boolean => z !== c && isVowel(z) === isVowel(c) && !same(z, c);
  let list = shuffle(pool.filter(fits), rng);
  if (list.length < 3) list = [...list, ...Object.keys(LETTERS).filter((z) => fits(z) && !list.includes(z))];
  return list.reduce<string[]>((out, z) => (out.some((q) => same(q, z)) ? out : [...out, z]), []).slice(0, 3);
}

export type Step =
  | { kind: 'rule'; rule: Rule }
  | { kind: 'teach'; letter: string }
  /** `big` is shown above the options; `korean` says the options are Korean; `say` is the text the Listen button plays after the answer. */
  | { kind: 'choice'; ask: string; big: string; options: string[]; korean: boolean; answer: string; message: string; say: string; hints?: string[] }
  /** `compose`: the tiles make one syllable block (letters); otherwise they are put side by side (numbers). */
  | { kind: 'build'; ask: string; tiles: string[]; parts: string[]; message: string; say: string; compose: boolean }
  | { kind: 'word'; ko: string; en: string; roman: string }
  | { kind: 'number'; n: number; ko: string; roman: string; why: string }
  | { kind: 'pad'; ask: string; big: string; n: number; message: string };

const soundOf = (c: string): string => LETTERS[c]!.sound;
const letterMessage = (c: string): string => `${c} is ${soundOf(c) === 'silent' ? 'silent at the start of a block' : `"${soundOf(c)}"`}.`;
const partsOf = (b: Block): string[] => [b.c, b.v, b.f].filter(Boolean);
const blockMessage = (b: Block): string => `${partsOf(b).join(' + ')} = ${mk(b.c, b.v, b.f)!}, "${b.roman}"`;

function soundStep(c: string, pool: readonly string[], rng: Rng): Step {
  return { kind: 'choice', ask: 'Which sound is it?', big: c, options: shuffle([c, ...others(c, pool, rng)], rng).map(soundOf), korean: false, answer: soundOf(c), message: letterMessage(c), say: c };
}

/** The steps of letter lesson `i` (0 to 19). */
export function lessonSteps(i: number, rng: Rng = Math.random): Step[] {
  const lesson = LESSONS[i]!;
  const pool = known(i);
  const steps: Step[] = [];
  if (lesson.rule) steps.push({ kind: 'rule', rule: lesson.rule });
  for (const c of lesson.newLetters) steps.push({ kind: 'teach', letter: c });
  for (const c of lesson.newLetters) steps.push(soundStep(c, pool, rng));

  lesson.blocks.forEach((b, j) => {
    const answer = mk(b.c, b.v, b.f)!;
    if (j === 1) {
      const wrong = [...others(b.v, pool, rng).map((v) => mk(b.c, v, b.f)), ...others(b.c, pool, rng).map((c) => mk(c, b.v, b.f))].filter((x): x is string => x !== null && x !== answer);
      steps.push({ kind: 'choice', ask: `Which block says "${b.roman}"?`, big: '', options: shuffle([answer, ...shuffle([...new Set(wrong)], rng).slice(0, 3)], rng), korean: true, answer, message: blockMessage(b), say: answer });
      return;
    }
    const parts = partsOf(b);
    const extra = shuffle(pool.filter((z) => !parts.includes(z) && !parts.some((q) => same(q, z))), rng).slice(0, 4 - parts.length);
    steps.push({ kind: 'build', ask: `Build "${b.roman}"`, tiles: shuffle([...parts, ...extra], rng), parts, message: blockMessage(b), say: answer, compose: true });
  });

  // Two letters of earlier lessons come back, from the third lesson on.
  const old = shuffle(pool.filter((c) => c !== 'ㅇ' && !lesson.newLetters.includes(c)), rng);
  if (i > 1 && old.length > 1) {
    const [a, b] = [old[0]!, old[1]!];
    steps.push({ kind: 'choice', ask: `Which letter sounds like "${soundOf(a)}"?`, big: '', options: shuffle([a, ...others(a, pool, rng)], rng), korean: true, answer: a, message: letterMessage(a), say: a });
    steps.push(soundStep(b, pool, rng));
  }

  const reads = [
    { k: lesson.k, name: lesson.name, note: lesson.note ?? `${lesson.name} is in ${lesson.group}.`, options: lesson.options, fresh: false },
    ...lesson.extras.map((x) => ({ ...x, fresh: true })),
  ];
  for (const r of reads) {
    steps.push({ kind: 'choice', ask: r.fresh ? 'New one. Can you read it?' : 'What does it say?', big: r.k, options: shuffle([r.name, ...r.options], rng), korean: false, answer: r.name, message: `${r.k} is ${r.name}. ${r.note}`, say: r.k });
  }
  return steps;
}

/** The block being built from the picked tiles: null until a vowel is picked, '?' when they do not make one. */
export function preview(picked: readonly string[]): string | null {
  if (picked.length < 2) return null;
  return mk(picked[0]!, picked[1]!, picked[2] ?? '') ?? '?';
}

/** A finished build: right or not, and what to say. */
export function judgeBuild(step: Extract<Step, { kind: 'build' }>, picked: readonly string[]): { ok: boolean; message: string } {
  const ok = picked.join() === step.parts.join();
  return { ok, message: !ok && isVowel(picked[0] ?? '') ? `The consonant always comes first. ${step.message}` : step.message };
}

export interface Run { queue: Step[]; total: number; right: number; misses: number; turn: number }

export function startRun(queue: Step[]): Run {
  return { queue, total: queue.length, right: 0, misses: 0, turn: 0 };
}

/** Leave the current step: right (or only read) drops it, wrong sends it to the end. No lives: the run ends when all are right. */
export function advanceRun(run: Run, ok: boolean): Run {
  const [head, ...rest] = run.queue;
  if (!head) return run;
  return { ...run, queue: ok ? rest : [...rest, head], right: ok ? run.right + 1 : run.right, misses: ok ? run.misses : run.misses + 1, turn: run.turn + 1 };
}
