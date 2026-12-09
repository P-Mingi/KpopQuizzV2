// INSTA-1 lane D: turns the verified sourced trivia files and the Team quizzes into pools of quiz questions with options and a source.
//  - Sourced trivia (src/lib/trivia/sourced/*.json): only items with status verified, a source, a checker and a date (shownFacts). A fact holds a question
//    and its answer but no wrong options: the options come from the answers of the SAME file that look alike (a year, a number, a short name), and for a
//    year or a number the neighbours of the answer. Nothing is invented as a fact: a wrong option is only ever a wrong option, and the answer is the verified one.
//  - Team quizzes: multiple choice questions with 4 text options, the question's own `correct` index, source "kpopVerse Team quiz".
import { allSourcedTriviaFiles, shownFacts } from '@/lib/trivia/sourced/store';

import type { SourcedTriviaFile } from '@/lib/trivia/sourced/types';
import type { QuizCandidate, QuizPool } from './types';

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen'];
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const norm = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, ' ');

type Shape = 'year' | 'digits' | 'word' | 'text';
export function shapeOf(answer: string): Shape {
  const a = answer.trim();
  if (/^(19|20)\d{2}$/.test(a)) return 'year';
  if (/^\d{1,4}$/.test(a)) return 'digits';
  if (NUMBER_WORDS.includes(a.toLowerCase())) return 'word';
  return 'text';
}

/** Wrong options for a numeric answer: its neighbours, never the answer, never a negative number or a year in the future. */
function neighbours(answer: string, shape: Shape, nowYear: number): string[] {
  const out: string[] = [];
  if (shape === 'year') {
    const y = Number(answer);
    for (const d of [-1, 1, -2, 2, -3, 3]) if (y + d <= nowYear) out.push(String(y + d));
  } else if (shape === 'digits') {
    const n = Number(answer);
    for (const d of [-1, 1, -2, 2, 3]) if (n + d >= 0) out.push(String(n + d));
  } else if (shape === 'word') {
    const i = NUMBER_WORDS.indexOf(answer.toLowerCase());
    for (const d of [-1, 1, -2, 2, 3]) if (NUMBER_WORDS[i + d]) out.push(cap(NUMBER_WORDS[i + d] as string));
  }
  return out;
}

const wordCount = (s: string): number => s.trim().split(/\s+/).length;

/** Builds 3 or 4 options (the answer first) for a fact, or null when the file offers no honest wrong option. */
export function optionsFor(question: string, answer: string, others: readonly string[], nowYear: number): string[] | null {
  const shape = shapeOf(answer);
  const q = norm(question);
  const taken = new Set([norm(answer)]);
  const wrong: string[] = [];
  const add = (s: string): void => {
    const k = norm(s);
    if (k === '' || taken.has(k) || q.includes(k) || k.includes(norm(answer)) || norm(answer).includes(k)) return;
    taken.add(k);
    wrong.push(s.trim());
  };
  if (shape === 'text') {
    const w = wordCount(answer) <= 2 ? 'short' : 'long';
    for (const o of others) if (shapeOf(o) === 'text' && (wordCount(o) <= 2 ? 'short' : 'long') === w && o.length <= 40) add(o);
  } else {
    for (const o of others) if (shapeOf(o) === shape) add(o);
    for (const n of neighbours(answer, shape, nowYear)) add(n);
  }
  if (wrong.length < 2) return null;
  return [answer.trim(), ...wrong.slice(0, 3)];
}

const publishers = (names: readonly string[]): string => [...new Set(names)].slice(0, 3).join(', ');

export function poolFromSourcedFile(file: SourcedTriviaFile, nowYear: number): QuizPool | null {
  const facts = shownFacts(file);
  const answers = facts.map((f) => f.answer);
  const candidates: QuizCandidate[] = [];
  for (const f of facts) {
    const options = optionsFor(f.question, f.answer, answers, nowYear);
    const source = publishers(f.sources.map((s) => s.publisher));
    if (!options || source === '') continue;
    candidates.push({ text: f.question.trim(), options, answer: f.answer.trim(), source });
  }
  if (candidates.length < 4) return null;
  return { origin: { kind: 'trivia', id: file.group }, groupSlug: file.group, groupName: file.groupsData.name, candidates };
}

export function sourcedPools(nowYear: number): QuizPool[] {
  return allSourcedTriviaFiles().map((f) => poolFromSourcedFile(f, nowYear)).filter((p): p is QuizPool => p !== null);
}

export interface TeamQuizRow {
  id: string;
  title: string;
  group: { slug: string; name: string };
  questions: unknown;
}

/** A multiple choice question of a Team quiz: 4 non-empty text options and a valid `correct` index. Other question types are left out. */
export function teamPool(q: TeamQuizRow): QuizPool | null {
  const list = Array.isArray(q.questions) ? (q.questions as unknown[]) : [];
  const candidates: QuizCandidate[] = [];
  for (const raw of list) {
    const r = raw as { question?: unknown; options?: unknown; correct?: unknown; image_url?: unknown; clues?: unknown };
    if (typeof r.question !== 'string' || !Array.isArray(r.options) || typeof r.correct !== 'number') continue;
    if (r.image_url !== undefined || r.clues !== undefined) continue;
    const opts = r.options as unknown[];
    if (opts.length !== 4 || !opts.every((o) => typeof o === 'string' && o.trim() !== '')) continue;
    const answer = opts[r.correct];
    if (typeof answer !== 'string') continue;
    candidates.push({ text: r.question.trim(), options: [answer, ...(opts as string[]).filter((_, i) => i !== r.correct)].map((s) => s.trim()), answer: answer.trim(), source: `kpopVerse Team quiz, ${q.title.trim()}` });
  }
  if (candidates.length < 4) return null;
  return { origin: { kind: 'team_quiz', id: q.id }, groupSlug: q.group.slug, groupName: q.group.name, candidates };
}
