// UX-1 T8 (prototype A): "Play without a timer" on the blindtest and the ranked intro (44 px, the quiz's model), the
// ranked one starting an unranked practice run (owner); after each answer a 44 px "Pause" freezes the 3 s auto-next.
// The defaults do not change: 10 s per clip, 3 s before the next song.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { BT_STRINGS } from '@/lib/growth/bt-strings';
import { sampleCard } from '@/lib/ranked/test-fixtures';
import { cardState } from '@/lib/ranked/view';
import { CardView } from '@/components/ranked/ux-v1/card';

import { AUTO_NEXT_MS, TIMER_S } from './use-run';

import type { RankedApi } from '@/components/ranked/ux-v1/controller';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const run = read('./use-run.ts');
const game = read('./game.tsx');
const setup = read('./setup.tsx');
const ranked = read('../../ranked/ux-v1/use-ranked-run.ts');
const controller = read('../../ranked/ux-v1/controller.tsx');
const css = read('../../../styles/ux-v1/p6.css');

const NOW = new Date('2026-12-14T12:00:00.000Z');
function api(over: Partial<RankedApi> = {}): RankedApi {
  return {
    status: 'live', card: null, scope: 'global', setScope: () => undefined, ladder: { status: 'loading', view: null },
    play: () => undefined, starting: false, signIn: () => undefined, retry: () => undefined, ...over,
  };
}

describe('the defaults stay', () => {
  it('10 s per clip, 3 s before the next song', () => {
    expect(TIMER_S).toBe(10);
    expect(AUTO_NEXT_MS).toBe(3000);
  });
});

describe('Pause after an answer', () => {
  it('the texts of the prototype, in every language of the game', () => {
    expect(BT_STRINGS.en.pause).toBe('Pause');
    expect(BT_STRINGS.en.paused(false)).toBe('Paused. Press Next when you are ready.');
    expect(BT_STRINGS.en.paused(true)).toBe('Paused. Press See results when you are ready.');
    for (const s of Object.values(BT_STRINGS)) {
      expect(s.pause.length).toBeGreaterThan(0);
      expect(s.paused(false)).toContain(s.next);
      expect(s.paused(true)).toContain(s.seeResults);
    }
  });
  it('a paused reveal never leaves by itself (free, daily, challenge and ranked runs); the next song resets it', () => {
    expect(run).toContain("if (phase !== 'reveal' || paused) return;");
    expect(run).toContain('}, [phase, next, paused]);');
    expect(ranked).toContain("if (phase !== 'reveal' || paused) return;");
    expect(ranked).toContain('}, [phase, next, paused]);');
    expect(run.match(/setPaused\(false\);/g)?.length).toBeGreaterThanOrEqual(1);
    expect(ranked).toContain('    setPaused(false);\n');
  });
  it('the row: Pause | the line | Next; once paused the bar freezes in grey and the line says so; Tab pauses too (A2)', () => {
    expect(game).toContain('<Icon name="pause" size="sm" />{s.pause}</button>');
    expect(game).toContain("{run.paused ? s.paused(last) : s.nextIn(last, Math.round(AUTO_NEXT_MS / 1000))}");
    expect(game).toContain("className={`p6-autonext${run.paused ? ' is-frozen' : ''}`}");
    expect(game).toContain("if (phase === 'reveal' && e.key === 'Tab' && !run.paused) run.pause();");
    expect(css).toContain('.p6-autonext.is-frozen i { animation-play-state: paused; background: #8C857C; }');
    expect(css).toContain('.p6-pause, .p6-next { flex: none; height: 44px; padding: 0 16px; font-size: 15px; }');
    expect(css).toContain('.p6-nmsg.is-paused { color: var(--ux-ink); font-weight: 500; }');
  });
});

describe('Play without a timer', () => {
  it('free runs only: the daily and a challenge keep their 10 s', () => {
    expect(run).toContain("const off = m === 'free' && untimedRef.current;");
    expect(run).toContain('const handle: ReturnType<typeof setInterval> | null = timerOffRef.current ? null : setInterval(');
    expect(setup).toContain("{hub.run.untimed ? 'Use the timer' : 'Play without a timer'}");
    expect(css).toContain('min-height: 44px;');
  });
  it('without a timer the orb shows a clock and never drains', () => {
    expect(game).toContain("phase === 'playing' && !run.timerOff ? ' is-run' : ''");
    expect(game).toContain('<div className="p6-sec p6-sec-off" aria-hidden="true"><Icon name="clock" /></div>');
  });
  it('a ranked run always keeps its timer; the ranked page offers an unranked practice run instead', () => {
    expect(ranked).toContain('    untimed: false,\n    setUntimed: noop,\n    timerOff: false,');
    expect(controller).toContain('drill.setUntimed(true);');
    expect(controller).toContain('void drill.startFree(ALL_PICK, 10);');
    expect(controller).toContain('kicker="Practice, not ranked"');
  });
  it('the ranked guest card: "Play without a timer (practice, not ranked)" when the page offers it', async () => {
    const card = await sampleCard(NOW, 'guest');
    const withLink = renderToStaticMarkup(h(CardView, { state: cardState(card, 'live'), r: api({ card, practice: () => undefined }) }));
    expect(withLink).toContain('Sign in to play ranked');
    expect(withLink).toMatch(/<button type="button" class="p6-tlink p7-tlink">.*Play without a timer <small>\(practice, not ranked\)<\/small><\/button>/);
    const without = renderToStaticMarkup(h(CardView, { state: cardState(card, 'live'), r: api({ card }) }));
    expect(without).not.toContain('Play without a timer');
  });
});
