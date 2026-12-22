// UX-1 Q19 (prototype B, W5 and W7): the KpopCards texts of the pull history and of the ad cap toast. A pack is opened with shards, never bought (packs
// are never sold), and the cap toast counts down to the reset instead of naming a time zone. The ad tile itself is left to its own prototype (E-tuile-pub).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { adCopy } from '@/lib/cards/ads';

const read = (p: string): string => readFileSync(join(__dirname, p), 'utf8');

describe('the pull history', () => {
  it('says "Opened with shards" for a pack opened with shards (the signed-in lobby pin renders the history)', () => {
    const pin = read('../__cards_upgrade_off__/lobby-ready.html');
    expect(pin).toContain('<span>Opened with shards</span>');
    expect(pin).not.toMatch(/[Bb]ought/);
    expect(read('lobby-view.tsx')).toContain("shards: 'Opened with shards'");
  });
  it('on a phone the row is drawn as the prototype draws it: gap 4px 12px, padding 12px 14px, a 92 px time column, no width on the rarity', () => {
    const css = readFileSync(join(__dirname, '../../styles/cards/kpopcards.css'), 'utf8').replace(/\s+/g, ' ');
    expect(css).toContain('@media (max-width:620px){ .bvc .hist li{gap:4px 12px;padding:12px 14px} .bvc .hist .when{min-width:92px} .bvc .hist .best{min-width:0} }');
  });
});

describe('the ad cap toast', () => {
  it('is a countdown to the reset of the ads (the server day), worked out when the toast shows', () => {
    const lobby = read('lobby-view.tsx');
    expect(lobby).toContain("toast(ad.toastCap((w ? Date.parse(w.midnightAt) : nextParisMidnight(Date.now())) - Date.now()))");
    expect(adCopy('shards').toastCap((5 * 60 + 12) * 60000)).toBe('No more ads today. New ads in 5 h 12 min.');
  });
  it('no KpopCards player text names Paris time or says a pack is bought', () => {
    const files = readdirSync(__dirname).filter((f) => f.endsWith('.tsx')).map((f) => read(f)).concat(read('../../lib/cards/ads.ts'));
    // the strings of the code, not its comments (a comment may quote an older prototype)
    const code = files.map((s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1'));
    const literals = code.flatMap((s) => s.match(/'[^'\n]*'|`[^`\n]*`|"[^"\n]*"/g) ?? []);
    expect(literals.length).toBeGreaterThan(500);
    expect(literals.filter((l) => /Paris time|[Bb]ought with/.test(l))).toEqual([]);
  });
});
