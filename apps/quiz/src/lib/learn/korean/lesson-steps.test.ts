import { describe, expect, it } from 'vitest';

import { advanceRun, judgeBuild, known, lessonSteps, mk, others, preview, same, startRun, type Step } from './lesson-steps';
import { ALBUMS, LESSONS } from './lessons';
import { LETTERS } from './letters';
import { parseDone, loadDone, saveDone } from './progress';

/** A repeatable random source, so a failure can be replayed. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
}
const RUNS = Array.from({ length: 40 }, (_, n) => n + 1);
const build = (s: Step): s is Extract<Step, { kind: 'build' }> => s.kind === 'build';

describe('syllable blocks', () => {
  it('composes the blocks of every lesson, inside the Hangul range', () => {
    for (const l of LESSONS) for (const b of l.blocks) expect(mk(b.c, b.v, b.f), `${b.c}${b.v}${b.f}`).toMatch(/^[\uac00-\ud7a3]$/);
    expect(mk('ㅁ', 'ㅗ')).toBe('모');
    expect(mk('ㅗ', 'ㅁ')).toBeNull();
    expect(mk('', '')).toBeNull();
  });

  it('gives back exactly the word of a lesson from its own blocks', () => {
    const made = new Set(LESSONS.flatMap((l) => l.blocks.map((b) => mk(b.c, b.v, b.f))));
    expect(made.has('모')).toBe(true);
  });
});

describe('the steps of the 20 lessons', () => {
  it('are 20, in 6 albums that hold each lesson once', () => {
    expect(LESSONS).toHaveLength(20);
    expect(ALBUMS.flatMap((a) => a.lessons)).toEqual(LESSONS.map((_, i) => i));
  });

  it.each(LESSONS.map((l, i) => [i + 1, l.name]))('lesson %i (%s) is always playable', (n) => {
    const i = n - 1;
    const l = LESSONS[i]!;
    for (const seed of RUNS) {
      const steps = lessonSteps(i, seeded(seed));
      expect(steps.filter((s) => s.kind === 'teach').map((s) => s.kind === 'teach' && s.letter)).toEqual(l.newLetters);
      for (const s of steps) {
        if (s.kind === 'choice') {
          expect(s.options, s.ask).toContain(s.answer);
          expect(new Set(s.options).size, `${s.ask} ${s.options.join()}`).toBe(s.options.length);
          expect(s.options.length, s.ask).toBeGreaterThanOrEqual(3);
          expect(s.options).not.toContain(null);
        }
        if (build(s)) {
          for (const p of s.parts) expect(s.tiles).toContain(p);
          expect(judgeBuild(s, s.parts).ok).toBe(true);
          expect(preview(s.parts)).toBe(s.say);
          for (const t of s.tiles) if (!s.parts.includes(t)) for (const p of s.parts) expect(same(t, p), `${t} against ${p}`).toBe(false);
        }
      }
      // It ends on reading the names of the lesson.
      expect(steps.slice(-1 - l.extras.length).map((s) => s.kind === 'choice' && s.big)).toEqual([l.k, ...l.extras.map((x) => x.k)]);
    }
  });

  it('never offers ae against e', () => {
    for (const seed of RUNS) {
      const o = others('ㅐ', known(19), seeded(seed));
      expect(o).toHaveLength(3);
      expect(o).not.toContain('ㅔ');
      expect(o).not.toContain('ㅐ');
    }
  });

  it('brings two older letters back from the third lesson on', () => {
    const count = (i: number): number => lessonSteps(i, seeded(3)).filter((s) => s.kind === 'choice' && s.ask.startsWith('Which letter')).length;
    expect([count(0), count(1), count(2), count(19)]).toEqual([0, 0, 1, 1]);
  });

  it('reminds that the consonant comes first only when a vowel was picked first', () => {
    const s = lessonSteps(0, seeded(1)).find(build)!;
    expect(judgeBuild(s, [s.parts[1]!, s.parts[0]!]).message).toMatch(/^The consonant always comes first\. /);
    expect(judgeBuild(s, s.parts).message).not.toContain('comes first');
  });

  it('replays a mistake at the end and finishes only when everything is right', () => {
    let run = startRun(lessonSteps(0, seeded(2)));
    const first = run.queue[0];
    run = advanceRun(run, false);
    expect(run.queue.at(-1)).toBe(first);
    expect([run.queue.length, run.right, run.misses]).toEqual([run.total, 0, 1]);
    while (run.queue.length) run = advanceRun(run, true);
    expect([run.right, run.misses, run.turn]).toEqual([run.total, 1, run.total + 1]);
    expect(advanceRun(run, false)).toBe(run);
  });

  it('says every letter in plain words', () => {
    for (const c of known(19)) expect(LETTERS[c], c).toBeDefined();
  });
});

describe('progress in the browser', () => {
  const store = (initial: string | null) => {
    let v = initial;
    return () => ({ getItem: () => v, setItem: (_: string, x: string) => { v = x; } });
  };

  it('keeps lesson ids and drops anything else', () => {
    expect(parseDone('["l0","l0","w3","n12","x1",7,"l999"]')).toEqual(['l0', 'w3', 'n12']);
    expect(parseDone('{')).toEqual([]);
    expect(parseDone(null)).toEqual([]);
    const s = store(null);
    saveDone(['l1'], s);
    expect(loadDone(s)).toEqual(['l1']);
  });

  it('works without storage', () => {
    const closed = (): never => { throw new Error('SecurityError'); };
    expect(loadDone(closed)).toEqual([]);
    expect(() => saveDone(['l1'], closed)).not.toThrow();
  });
});
