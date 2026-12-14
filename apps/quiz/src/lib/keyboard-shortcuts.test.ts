// UX-1 A3 (prototype D, WCAG 2.1.4): the "Keyboard shortcuts" switch. On by default; off, the one-key commands of the quiz,
// the blind test and the pack opening do nothing and the answer chips read A to D.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resetShortcutsForTest, setShortcuts, shortcutsOn, subscribeShortcuts } from './keyboard-shortcuts';

const SRC = join(__dirname, '..');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8');

describe('the shortcuts preference', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => (k in store ? store[k]! : null),
      setItem: (k: string, v: string) => { store[k] = v; },
      removeItem: (k: string) => { delete store[k]; },
    };
    resetShortcutsForTest();
  });
  afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; resetShortcutsForTest(); });

  it('is on by default, nothing stored', () => {
    expect(shortcutsOn()).toBe(true);
    expect(store).toEqual({});
  });

  it('off is kept on the device and told to the listeners; on again clears it', () => {
    const seen: boolean[] = [];
    subscribeShortcuts((on) => seen.push(on));
    setShortcuts(false);
    expect(shortcutsOn()).toBe(false);
    expect(store).toEqual({ 'kq:shortcuts': 'off' });
    resetShortcutsForTest();
    expect(shortcutsOn()).toBe(false);
    setShortcuts(true);
    expect(store).toEqual({});
    expect(seen).toEqual([false]);
  });

  it('stays on when local storage throws', () => {
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: () => { throw new Error('private'); } };
    resetShortcutsForTest();
    expect(shortcutsOn()).toBe(true);
  });
});

describe('the listeners and the switches', () => {
  it('the quiz and the blind test ignore 1 to 4 and Enter while off, the opening ignores F', () => {
    for (const f of ['components/quiz/ux-v1/game.tsx', 'components/blindtest/ux-v1/game.tsx']) {
      const s = read(f);
      expect(s).toMatch(/const onKey = \(e: KeyboardEvent\): void => \{\n\s+if \([^)]*!shortcutsOn\(\)\) return;/);
      expect(s).toContain('useShortcuts();');
    }
    expect(read('components/cards/v7-engine.tsx')).toContain("(e.key === 'f' || e.key === 'F') && !e.repeat && shortcutsOn()) this.setFF(true)");
    // Escape (reveal all) is not a one-character key: it stays
    expect(read('components/cards/v7-engine.tsx')).toContain("if (e.key === 'Escape') this.revealAll();");
  });

  it('the KpopCards panel has the switch after Vibration, on by default, with the prototype words', () => {
    const s = read('components/cards/kc-shell.tsx');
    const row = '<label className="srow"><span><b>Keyboard shortcuts (1 to 4, Enter, F)</b><small>Turn off if you use voice control.</small></span><input type="checkbox" className="switch" id="o-kbd" checked={keys} onChange={(e) => setKeys(e.target.checked)} /></label>';
    expect(s).toContain(row);
    expect(s.indexOf(row)).toBeGreaterThan(s.indexOf('id="o-hap"'));
    expect(s).toContain('const [keys, setKeys] = useShortcuts();');
  });

  it('the kpopquiz.org settings have the same switch after Sounds in games', () => {
    const s = read('components/profile/ux-v1/settings.tsx');
    expect(s).toContain('<b>Keyboard shortcuts (1 to 4, Enter)</b><small>Turn off if you use voice control.</small>');
    expect(s.indexOf('Keyboard shortcuts (1 to 4, Enter)')).toBeGreaterThan(s.indexOf('label="Sounds in games"'));
  });

  it('off, the answer chips read A to D and the Enter hint goes, as on a phone', () => {
    const p4 = read('styles/ux-v1/p4.css');
    expect(p4).toContain('html[data-kq-nokeys] .p4-ans .p4-k .p4-d { display: none; }');
    expect(p4).toContain('html[data-kq-nokeys] .p4-ans .p4-k .p4-t { display: inline; }');
    expect(p4).toContain('html[data-kq-nokeys] .p4-ians .p4-il .p4-k .p4-t { display: inline; }');
    const p6 = read('styles/ux-v1/p6.css');
    expect(p6).toContain('html[data-kq-nokeys] .p6-kd { display: none; }');
    expect(p6).toContain('html[data-kq-nokeys] .p6-kt { display: inline; }');
    expect(read('styles/ux-v1/a0.css')).toContain('html[data-kq-nokeys] .ux-kbd { display: none !important; }');
    expect(read('lib/keyboard-shortcuts.ts')).toContain("export const NO_KEYS_ATTR = 'data-kq-nokeys';");
  });
});
