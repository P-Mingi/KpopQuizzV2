// UX-1 A3 (prototype D, WCAG 2.1.4): the "Keyboard shortcuts" switch, on by default. Off, the one-key commands do nothing: 1 to 4
// and Enter in the quiz and the blind test, F in the pack opening; the answer chips then show A to D, as on a phone (the html
// attribute below). Voice control (Voice Control, Dragon) types digits and would answer by mistake. The choice stays on the
// device (localStorage), beside the opening's sound and vibration (lib/cards/opening-prefs.ts); it is never sent to a server.
import { useEffect, useState } from 'react';

const KEY = 'kq:shortcuts';
/** On <html> while the shortcuts are off; the answer chips read it (styles/ux-v1/p4.css, p6.css). */
export const NO_KEYS_ATTR = 'data-kq-nokeys';

let cur: boolean | null = null;
const subs = new Set<(on: boolean) => void>();

/** Read at each key press by the listeners. */
export function shortcutsOn(): boolean {
  if (cur === null) {
    try { cur = typeof localStorage === 'undefined' ? true : localStorage.getItem(KEY) !== 'off'; } catch { cur = true; }
  }
  return cur;
}

function mark(on: boolean): void {
  if (typeof document !== 'undefined') document.documentElement.toggleAttribute(NO_KEYS_ATTR, !on);
}

export function setShortcuts(on: boolean): void {
  cur = on;
  try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'off'); } catch { /* private mode: the switch still works for this visit */ }
  mark(on);
  subs.forEach((f) => f(on));
}

export function subscribeShortcuts(f: (on: boolean) => void): () => void {
  subs.add(f);
  return () => { subs.delete(f); };
}

/** The switch's state after mount (the server and the first paint agree on "on"); marks <html> for the chips. */
export function useShortcuts(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const v = shortcutsOn();
    setOn(v);
    mark(v);
    return subscribeShortcuts(setOn);
  }, []);
  return [on, setShortcuts];
}

/** For the tests. */
export function resetShortcutsForTest(): void { cur = null; subs.clear(); }
