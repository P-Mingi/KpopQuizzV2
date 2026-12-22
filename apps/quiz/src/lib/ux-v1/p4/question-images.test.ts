// UX-1 T3 (prototype A): the timer starts once the question's pictures are decoded (2.5 s at most); the pictures come
// smaller from the site's optimizer when their host allows, and are never hidden or replaced.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { READY_CAP_MS, TILE_SIZES, TILE_WIDTHS, QIMG_WIDTHS, questionImages, shownImage } from './question-images';

const SUPA = 'https://rdkgouofytwfdpbxbzio.supabase.co/storage/v1/object/public/quiz-images/quiz-images/2026/08/e30accf2.jpg';

describe('shownImage', () => {
  it('a picture on an optimizer host: the same picture at 220 and 640 wide (widths next.config.ts already allows)', () => {
    const s = shownImage(SUPA, TILE_WIDTHS, TILE_SIZES);
    expect(s.original).toBe(SUPA);
    expect(s.src).toBe(`/_next/image?url=${encodeURIComponent(SUPA)}&w=640&q=75`);
    expect(s.srcSet).toBe(`/_next/image?url=${encodeURIComponent(SUPA)}&w=220&q=75 220w, /_next/image?url=${encodeURIComponent(SUPA)}&w=640&q=75 640w`);
    expect(s.sizes).toBe('(max-width: 640px) 46vw, 290px');
  });
  it('any other host or a relative path keeps its file as is', () => {
    expect(shownImage('https://example.org/a.jpg', TILE_WIDTHS, TILE_SIZES)).toEqual({ src: 'https://example.org/a.jpg', original: 'https://example.org/a.jpg' });
    expect(shownImage('/mascot/mascot-sad.png', QIMG_WIDTHS, '100vw')).toEqual({ src: '/mascot/mascot-sad.png', original: '/mascot/mascot-sad.png' });
  });
  it('the widths are optimizer widths (any other is a 400 answer)', () => {
    const cfg = readFileSync(fileURLToPath(new URL('../../../../next.config.ts', import.meta.url)), 'utf8');
    expect(cfg).toContain('imageSizes: [32, 48, 64, 96, 128, 220],');
    expect(cfg).toContain('deviceSizes: [640, 750, 828, 1080, 1200],');
    for (const w of [...TILE_WIDTHS, ...QIMG_WIDTHS]) expect([32, 48, 64, 96, 128, 220, 640, 750, 828, 1080, 1200]).toContain(w);
  });
});

describe('questionImages', () => {
  it('an intruder question: its four tiles; an image question: its one picture; a text question: none (ready at once)', () => {
    const intruder = { question: 'who is in illit?', options: [1, 2, 3, 4].map((i) => ({ label: 'is it her?', image_url: SUPA.replace('e30accf2', `t${i}`) })), correct: 0 } as never;
    expect(questionImages(intruder, 'intruder')).toHaveLength(4);
    expect(questionImages({ question: 'Who?', image_url: SUPA, options: ['A', 'B'], correct: 0 } as never, 'image')).toHaveLength(1);
    expect(questionImages({ question: 'Who?', options: ['A', 'B'], correct: 0 } as never, 'multiple_choice')).toEqual([]);
    expect(questionImages(undefined, 'intruder')).toEqual([]);
  });
  it('a picture the game does not draw (public/idols without a recorded source) is not waited for', () => {
    expect(questionImages({ question: 'Who?', image_url: '/idols/Jin%20BTS.jpg', options: ['A', 'B'], correct: 0 } as never, 'image')).toEqual([]);
  });
  it('the ceiling is the prototype\'s 2.5 s', () => {
    expect(READY_CAP_MS).toBe(2500);
  });
});

describe('the run and the game', () => {
  const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
  const run = read('../../../components/quiz/ux-v1/quiz-run.tsx');
  const game = read('../../../components/quiz/ux-v1/game.tsx');
  const css = read('../../../styles/ux-v1/p4.css');
  it('no tick, no answer and no question time before the pictures are in; the next question loads meanwhile', () => {
    expect(run).toContain("const questionReady = qKey === '' || curImages.length === 0 || readyKey === qKey || allDecoded(curImages);");
    expect(run).toContain('if (!timerOn || confirmOpen || !questionReady) return;');
    expect(run).toContain("if (state.phase !== 'playing' || !questionReady) return;");
    expect(run).toMatch(/void preloadImages\(curImages\)\.then\(\(\) => \{\s*if \(!live\) return;\s*questionStart\.current = Date\.now\(\);\s*setReadyKey\(qKey\);/);
    expect(run).toContain('if (ahead.length > 0) void preloadImages(ahead, 30000);');
    expect(run).toContain('loading={!questionReady}');
  });
  it('the game: grey ring with three dots and "Get ready...", answers disabled, then a 220 ms pop', () => {
    expect(game).toContain("else if (loading) { ringCls += ' is-wait'; ringLabel = 'Get ready'; }");
    expect(game).toContain(': loading ? <span className="p4-dots"><i /><i /><i /></span>');
    expect(game).toContain(': loading && !answered ? <p className="p4-ringcap" aria-hidden="true">Get ready...</p>');
    expect(game).toContain(': <p className="p4-ringcap" aria-hidden="true" />}');
    expect(game).toContain('disabled={answered || loading}');
    expect(css).toContain('.p4-tring.is-wait .p4-fg { stroke: #CFC8C0; stroke-dashoffset: 0 !important; transition: none; }');
    expect(css).toContain('.p4-tring.is-go { animation: p4-ringpop 220ms var(--ux-spring); }');
  });
  it('a picture the optimizer refuses falls back to its own file: never hidden, never replaced', () => {
    expect(game).toContain("el.removeAttribute('srcset');");
    expect(game).toContain('el.src = shown.original;');
  });
});
