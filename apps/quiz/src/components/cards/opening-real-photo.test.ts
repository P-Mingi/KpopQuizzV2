// CARDS-DESIGN-2: the faults seen on 2026-12-13 when the opening was played with real photos. Each test fails on the code of that day.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { layoutV7, summaryGeom, takeoverScale } from '@/lib/cards/opening-plan-v7';

import { faceVars, longClass } from './card-face';

const read = (p: string): string => readFileSync(join(__dirname, p), 'utf8');
const face = read('../../styles/cards/cards-face.css');
const opening = read('../../styles/cards/cards-opening-v7.css');
const engine = read('v7-engine.tsx');
const rule = (css: string, selector: string): string => {
  const at = css.indexOf(`${selector}{`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf('}', at));
};

describe('the photo stays lit when the card comes alive', () => {
  it('no script writes --fx or --fy on a card: there they are the place of the face, the centre of the light of a Full Art', () => {
    expect(rule(face, '.bvc .fa-dim')).toContain('at var(--fx)');
    const writers = readdirSync(__dirname).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.')).filter((f) => /setProperty\(\s*'--f[xy]'/.test(read(f)));
    // kc-tilt.ts keeps its old foil slide and is only tied to the back of the card view, which has no photo.
    expect(writers).toEqual(['kc-tilt.ts']);
    expect(read('card-detail.tsx')).toMatch(/[^a-zA-Z]tilt\([^)]*\.d-back/);
  });
  it('the opening moves its card with the one light of the design, also while it is dragged', () => {
    expect(engine.match(/setLight\(/g)?.length).toBeGreaterThanOrEqual(3);
    expect(engine).not.toMatch(/(topCard|card)\.style\.setProperty\('--[rg][xyo]'/);
  });
});

describe('the back of the card', () => {
  it('its two words sit at the bottom: without top:auto the base layer (inset 0) sends them to the top, one over the other', () => {
    for (const s of ['.bvc .bk-word', '.bvc .bk-set']) { expect(rule(face, s)).toContain('top:auto'); expect(rule(face, s)).toContain('bottom:'); }
  });
});

describe('the Full Art moment fits the screen and says each thing once', () => {
  it('under the card there is room for the four lines on every phone', () => {
    for (const [w, h] of [[360, 640], [360, 740], [375, 667], [390, 844], [430, 932], [1440, 900]] as const) {
      const L = layoutV7(w, h); const t = takeoverScale(L);
      const bottom = L.cy + t.dy + (L.cardH * t.s) / 2;
      expect(h - bottom, `${w}x${h}`).toBeGreaterThanOrEqual(150);
    }
  });
  it('the odds are in the line under the card only, and the count of editions is written once', () => {
    expect(engine).not.toContain('v7-odds"');
    expect(read('v7-opening.tsx')).toMatch(/EditionLadder, \{[^}]*label: false/);
  });
  it('the dark plate behind the line goes with its words: left empty it drew a dark band across the last screen', () => {
    expect(rule(opening, '.bvc .v7-label.v7-plate:empty')).toContain('background:none');
  });
  it('New is quieter than the rarity: a small dark stamp, never a filled block of the brand colour', () => {
    const r = rule(opening, '.bvc .v7-stamp');
    expect(r).toContain('font-size:13px'); expect(r).toContain('background:rgba(12,10,16,.72)');
  });
  it('the words about opening the pack leave with the pack', () => {
    expect(engine).toMatch(/G\.phase = 'opening';[^\n]*\n\s*this\.setHint\(''\);/);
  });
});

describe('the last screen', () => {
  it('shows the edition beside the name (a tag of the opening starts at opacity 0)', () => {
    expect(rule(opening, '.v7-tag')).toContain('opacity:0');
    expect(rule(opening, '.bvc .v7-sum-line .v7-tag')).toContain('opacity:1');
  });
  it('on a phone the word of each card sits under it, clear of the totals', () => {
    expect(rule(opening, '  .bvc .v7-sc:not(.v7-sc-best) .v7-chip')).toContain('top:calc(100% + 8px)');
    for (const [w, h] of [[360, 740], [390, 844], [430, 932]] as const) {
      const g = summaryGeom(layoutV7(w, h), 5, 2);
      const lowest = Math.max(...g.pos.map((p) => p.y + (g.h * p.s) / 2));
      expect(g.totY - (lowest + 8 + 12), `${w}x${h}`).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('the last screen follows W1: the headline, the ladder, the totals, the progress chips, the two buttons', () => {
  const sizes = [[320, 568], [360, 640], [375, 667], [390, 664], [390, 844], [430, 932], [1440, 900]] as const;
  it('the buttons and the lines under them stay on the screen, on every size, with everything the summary can add', () => {
    for (const [w, h] of [...sizes, [390, 620], [393, 659], [412, 730]] as const) for (const extra of [0, 24, 48, 72]) {
      const g = summaryGeom(layoutV7(w, h), 5, 2, extra, { ladder: true, progress: true, rows: 0 });
      if (h > 600) expect(g.actY + 56 + extra, `${w}x${h} +${extra}`).toBeLessThanOrEqual(h);
      expect(g.actY + 56, `${w}x${h}`).toBeLessThanOrEqual(h);
    }
  });
  it('a tall phone gets the ladder and the chips, Safari on an iPhone too, a very short one keeps the buttons', () => {
    const more = { ladder: true, progress: true, rows: 0 };
    expect(summaryGeom(layoutV7(390, 844), 5, 2, 72, more)).toMatchObject({ ladder: true, progress: true, w: summaryGeom(layoutV7(390, 844), 5, 2).w });
    // An iPhone in Safari: 664 px. The cards get smaller first, and the ladder is always there.
    expect(summaryGeom(layoutV7(390, 664), 5, 2, 24, more)).toMatchObject({ ladder: true, progress: true });
    expect(summaryGeom(layoutV7(390, 664), 5, 2, 72, more)).toMatchObject({ ladder: true });
    expect(summaryGeom(layoutV7(320, 568), 5, 2, 24, more)).toMatchObject({ ladder: false, progress: false });
  });
  it('Open another is the first and main button when packs are left, and the best card is not said twice', () => {
    const src = read('v7-opening.tsx');
    expect(src.indexOf('Open another (')).toBeLessThan(src.indexOf('>Done</button>'));
    expect(src).toMatch(/stockLeft > 0 \? <button type="button" className="v7-btn-primary"/);
    expect(src).toContain("t.kind !== 'best'");
  });
});

describe('a long name stays whole on a small card', () => {
  it('carries its length from 14 letters, and the three sizes of container read it', () => {
    const c = { a: '#000', b: '#111', c: '#222' };
    expect(faceVars(c, 50, 30, 'Manon Bannerman')).toMatchObject({ '--nl': 15 });
    expect(faceVars(c, 50, 30, 'Song Eun-seok')).not.toHaveProperty('--nl');
    expect(longClass("Girls' Generation")).toBe(' kb-long');
    for (const q of ['kbc (max-width:149px)', 'kbp2 (max-width:298px)', 'kbp3 (max-width:447px)']) expect(face).toContain(`@container ${q}{.bvc .kb-long .kb-name{`);
  });
  it('the lines under the buttons come in with them, not before', () => {
    expect(rule(opening, '.v7-sum-extra')).toContain('opacity:0');
    expect(read('v7-engine.tsx')).toContain("['.sum-extra', 3]");
  });
});
