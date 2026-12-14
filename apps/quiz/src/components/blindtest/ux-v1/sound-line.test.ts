// UX-1 Q13 (prototype D, A1): the blind test says it needs sound next to Start, with a way out to a written quiz.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { UX_ICONS } from '@/lib/ux-v1/a0/icons';

import { BtSoundLine } from './sound-line';

const css = readFileSync(fileURLToPath(new URL('../../../styles/ux-v1/p6.css', import.meta.url)), 'utf8');
const rule = (sel: string): string => {
  const at = css.indexOf(`${sel} {`);
  expect(at, sel).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('BtSoundLine', () => {
  it('says the game needs sound and links a written quiz, with the headphones icon', () => {
    const html = renderToStaticMarkup(h(BtSoundLine));
    expect(html).toContain('class="p6-snd"');
    expect(html).toContain('You need sound for this one. Can&#x27;t listen? <a href="/quizzes">Try a written quiz</a> instead.');
    expect(html).toContain(`<path d="${'M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3'}"/>`);
    expect(html).toContain('aria-hidden="true"');
    expect(UX_ICONS.headphones).toBeDefined();
  });

  it('the tap screen variant carries is-tap', () => {
    expect(renderToStaticMarkup(h(BtSoundLine, { tap: true }))).toContain('class="p6-snd is-tap"');
  });

  it('draws the mockup values: 14/20 muted, 16 px icon, a 44 px link zone; 13 px centred on the tap screen', () => {
    const line = rule('.p6-snd');
    for (const d of ['display: flex', 'gap: 8px', 'align-items: flex-start', 'margin-top: 12px', 'font-size: 14px', 'line-height: 20px', 'color: var(--ux-muted)']) expect(line).toContain(d);
    const ico = rule('.p6-snd .ux-ico');
    for (const d of ['width: 16px', 'height: 16px', 'margin-top: 2px', 'stroke-width: 2']) expect(ico).toContain(d);
    const link = rule('.p6-snd a');
    for (const d of ['color: var(--ux-pink-ink)', 'font-weight: 600', 'padding: 12px 0', 'margin: -12px 0']) expect(link).toContain(d);
    const tap = rule('.p6-snd.is-tap');
    for (const d of ['text-align: center', 'font-size: 13px']) expect(tap).toContain(d);
  });

  it('the hub renders it under the intro, the game on the English tap screen only', () => {
    const hub = readFileSync(fileURLToPath(new URL('./hub.tsx', import.meta.url)), 'utf8');
    expect(hub.indexOf('<BtSoundLine />')).toBeGreaterThan(hub.indexOf('className="p6-lead"'));
    expect(hub.indexOf('<BtSoundLine />')).toBeLessThan(hub.indexOf('<BtSetupLoader />'));
    const game = readFileSync(fileURLToPath(new URL('./game.tsx', import.meta.url)), 'utf8');
    expect(game).toContain("{phase === 'tap' && s.lang === 'en' ? <BtSoundLine tap /> : null}");
  });
});
