import { describe, expect, it } from 'vitest';

import { judgeBuild, type Step } from './lesson-steps';
import { NUMBER_ALBUMS, NUMBER_LESSONS, rangeText, say, taught } from './numbers';
import { LESSON_TOTAL, nextId, numberSteps, stepsFor, won, wordSteps, type LessonId } from './part-steps';
import { WORD_LESSONS } from './words';

function seeded(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
}
const RUNS = Array.from({ length: 40 }, (_, n) => n + 1);

/** Every step can be passed: the right answer is offered once, the tiles make the number. */
function playable(steps: Step[], where: string): void {
  expect(steps.length, where).toBeGreaterThan(0);
  for (const s of steps) {
    if (s.kind === 'choice') {
      expect(s.options, `${where} ${s.ask}`).toContain(s.answer);
      expect(new Set(s.options).size, `${where} ${s.ask} ${s.options.join()}`).toBe(s.options.length);
      expect(s.options.length).toBeGreaterThanOrEqual(s.hints ? 2 : 4);
    }
    if (s.kind === 'build') {
      const left = [...s.tiles];
      for (const p of s.parts) { expect(left, `${where} ${s.ask}`).toContain(p); left.splice(left.indexOf(p), 1); }
      expect(judgeBuild(s, s.parts)).toEqual({ ok: true, message: s.message });
      expect(s.compose).toBe(false);
    }
    if (s.kind === 'pad') expect(String(s.n).length).toBeLessThanOrEqual(3);
  }
}

describe('the word lessons', () => {
  it('are 10 of 6 words, and every run can be passed', () => {
    expect(WORD_LESSONS.map((w) => w.words.length)).toEqual(Array(10).fill(6));
    WORD_LESSONS.forEach((w, i) => {
      for (const seed of RUNS) {
        const steps = wordSteps(i, seeded(seed));
        playable(steps, w.title);
        expect([steps.filter((s) => s.kind === 'word').length, steps.filter((s) => s.kind === 'choice').length]).toEqual([6, 12]);
      }
    });
  });
});

describe('the number lessons', () => {
  it('are 13, in three groups that hold each once', () => {
    expect(NUMBER_LESSONS).toHaveLength(13);
    expect(NUMBER_ALBUMS.flatMap((a) => a.lessons)).toEqual(NUMBER_LESSONS.map((_, i) => i));
    expect(LESSON_TOTAL).toBe(43);
  });

  it('teach 0 to 100 in the first set and 1 to 99 in the second', () => {
    expect([rangeText(1), taught(1).length, rangeText(2), taught(2).length]).toEqual(['0 to 100', 101, '1 to 99', 99]);
  });

  it.each(NUMBER_LESSONS.map((u, i) => [i, u.title]))('lesson %i (%s) is always playable, with numbers of its own range', (i) => {
    const u = NUMBER_LESSONS[i as number]!;
    for (const seed of RUNS) {
      const steps = numberSteps(i as number, seeded(seed));
      playable(steps, u.title);
      for (const s of steps) {
        if (s.kind !== 'pad' || u.from === undefined) continue;
        expect(s.n >= u.from && s.n <= u.to!, `${u.title} ${s.n}`).toBe(true);
        expect(s.big).toBe(say(u.set as 1 | 2, s.n));
      }
    }
  });

  it('use every exercise, and draw other numbers on another run', () => {
    const kinds = new Set(NUMBER_LESSONS.flatMap((_, i) => numberSteps(i, seeded(5)).map((s) => (s.kind === 'choice' ? s.ask.split(' ').slice(0, 2).join(' ') : s.kind))));
    for (const k of ['rule', 'number', 'word', 'build', 'pad', 'Which number', 'How do', 'Which set', 'What does']) expect([...kinds], k).toContain(k);
    const pads = (seed: number): string => numberSteps(4, seeded(seed)).map((s) => (s.kind === 'pad' ? s.n : '')).join();
    expect(pads(1)).not.toBe(pads(2));
  });

  it('show the zero rule after its numbers', () => {
    const steps = numberSteps(1, seeded(1));
    expect(steps[0]!.kind).toBe('number');
    expect(steps.findIndex((s) => s.kind === 'rule')).toBeGreaterThan(0);
  });
});

describe('ids', () => {
  it('walk each part to its end, and every lesson has an end screen', () => {
    expect([nextId('l0'), nextId('l19'), nextId('w9'), nextId('n12'), nextId('n0')]).toEqual(['l1', null, null, null, 'n1']);
    for (let id: LessonId | null = 'n0'; id; id = nextId(id)) {
      expect(won(id).items.length, id).toBeGreaterThan(0);
      expect(stepsFor(id, seeded(1)).length).toBeGreaterThan(0);
    }
    for (const id of ['l0', 'w0'] as const) expect(won(id).items.length).toBeGreaterThan(0);
  });
});
