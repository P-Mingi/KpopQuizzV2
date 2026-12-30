// The lessons finished in this browser. No account, no server, no table. Storage can be closed or full (private windows):
// the course then works without keeping anything.

const KEY = 'kq_korean_done';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const browserStore = (): Store => window.localStorage;

/** A lesson id: 'l' (letters), 'w' (words) or 'n' (numbers) and its index. */
export function parseDone(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(value) ? [...new Set(value.filter((x): x is string => typeof x === 'string' && /^[lwn]\d{1,2}$/.test(x)))] : [];
  } catch {
    return [];
  }
}

export function loadDone(store: () => Store = browserStore): string[] {
  try {
    return parseDone(store().getItem(KEY));
  } catch {
    return [];
  }
}

export function saveDone(done: readonly string[], store: () => Store = browserStore): void {
  try {
    store().setItem(KEY, JSON.stringify(done));
  } catch {
    // Nothing kept: the lesson itself still works.
  }
}
