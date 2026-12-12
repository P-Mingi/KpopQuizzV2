// KpopCards (agent C): the two switches of the opening, sound and vibration, as a tiny store. CARDS-DESIGN-2: the synthesised sound is OFF by default
// (vibration stays on, where the device has it); the switch of the top bar turns it on, and the choice is kept on the device only. The server still
// stores a `sound` value (file 107 defaults it to true), but it never decides: it would switch on, behind the player's back, a sound the player never
// asked for. The top bar reads and writes the switches here; the opening reads them. They live in local storage; when the server prefs of file 107
// exist, `setPrefsSink` gives the store a function that saves them there too, and `applyServerPrefs` loads the vibration at sign in.
export interface OpeningPrefs { sound: boolean; vibration: boolean }
const KEY = 'kpopcards:prefs';
const DEFAULTS: OpeningPrefs = { sound: false, vibration: true };
let cur: OpeningPrefs | null = null;
/** What the player chose on this device (only these keys are saved). */
let saved: Partial<OpeningPrefs> = {};
const subs = new Set<(p: OpeningPrefs) => void>();
let sink: ((p: OpeningPrefs) => void) | null = null;

function read(): OpeningPrefs {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const j = JSON.parse(raw) as Partial<OpeningPrefs>;
    saved = {};
    if (typeof j.sound === 'boolean') saved.sound = j.sound;
    if (typeof j.vibration === 'boolean') saved.vibration = j.vibration;
    return { sound: saved.sound ?? DEFAULTS.sound, vibration: saved.vibration ?? DEFAULTS.vibration };
  } catch { return { ...DEFAULTS }; }
}
export function getPrefs(): OpeningPrefs {
  if (!cur) cur = read();
  return cur;
}
function commit(p: OpeningPrefs, toSink: boolean): void {
  cur = p;
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode: the switch still works for this visit */ }
  subs.forEach((f) => f(p));
  if (toSink && sink) sink(p);
}
export function setPref(key: keyof OpeningPrefs, value: boolean): void { saved = { ...saved, [key]: value }; commit({ ...getPrefs(), [key]: value }, true); }
/** The server's values load without being sent back. The sound is never taken from the server (see the top of the file); the vibration is, unless the player chose it here. */
export function applyServerPrefs(p: Partial<OpeningPrefs>): void {
  const next = { ...getPrefs() };
  if (p.vibration !== undefined && saved.vibration === undefined) next.vibration = p.vibration;
  cur = next;
  subs.forEach((f) => f(next));
}
export function setPrefsSink(f: ((p: OpeningPrefs) => void) | null): void { sink = f; }
export function subscribePrefs(f: (p: OpeningPrefs) => void): () => void { subs.add(f); return () => { subs.delete(f); }; }
/** For the tests. */
export function resetPrefsForTest(): void { cur = null; saved = {}; subs.clear(); sink = null; }
