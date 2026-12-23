// LOT-F F1: what the browser of kpopquiz.org knows about the visitor's age for the ad request. The pages are cached, so the server cannot say: the browser asks
// GET /api/community/me/ads (answer { np: boolean }, never the age band) ONCE per session, only when a session exists, and keeps the answer in sessionStorage.
//   - Never for a guest: no session means no request at all (the session is read from the browser's own storage, no network call of ours).
//   - NEXT_PUBLIC_NET_COMMUNITY off: the state is always `guest`, nothing is read, stored or asked. The ad request is today's.
//   - A failed request (network, 404, bad answer) counts as a minor and is not stored, so the next page asks again.
//   - Sign out, or another account: the stored answer is cleared (the stored answer carries the account it was asked for).
// Dependencies are injected so every rule is unit tested without a browser.
import { withBasePath } from '@/lib/site/base-path';

import type { SideAdMinorState, StorageLike } from './quiz-side-ad';

export const MINOR_PATH = '/api/community/me/ads';
export const MINOR_STORAGE_KEY = 'kq_ads_np';
/** How long a request waits for the answer before it goes out as a minor's (state `loading`). */
export const MINOR_WAIT_MS = 2500;

export interface MinorStorage extends StorageLike { removeItem(key: string): void }

export interface MinorDeps {
  /** NEXT_PUBLIC_NET_COMMUNITY. False: no read, no request, state guest. */
  on: boolean;
  /** The id of the signed in account read from the browser's own session, or null for a guest. Throws when it cannot be read. */
  userId: () => Promise<string | null>;
  /** sessionStorage, or null when the browser has none. */
  storage: () => MinorStorage | null;
  /** The route: true or false, or null for any failure. */
  fetchNp: () => Promise<boolean | null>;
}

export interface MinorStore {
  get(): SideAdMinorState;
  subscribe(fn: () => void): () => void;
  /** Reads the session, then the stored answer or the route (once per session). Never throws. */
  resolve(): Promise<SideAdMinorState>;
  /** resolve(), but at most `ms`: still unknown then means `loading`. */
  settled(ms?: number): Promise<SideAdMinorState>;
  /** The browser's session changed: null is a sign out, another id is another account. */
  onAuth(userId: string | null): void;
}

interface Stored { u: string; np: boolean }

function readStored(st: MinorStorage | null): Stored | null {
  try {
    const raw = st?.getItem(MINOR_STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { u?: unknown; np?: unknown };
    return typeof v.u === 'string' && typeof v.np === 'boolean' ? { u: v.u, np: v.np } : null;
  } catch { return null; }
}

export function createMinorStore(d: MinorDeps): MinorStore {
  let state: SideAdMinorState = d.on ? 'loading' : 'guest';
  let inflight: Promise<SideAdMinorState> | null = null;
  let knownUser: string | null = null;
  const listeners = new Set<() => void>();
  const set = (next: SideAdMinorState): SideAdMinorState => {
    if (state !== next) { state = next; for (const fn of [...listeners]) fn(); }
    return next;
  };
  const wipe = (): void => { try { d.storage()?.removeItem(MINOR_STORAGE_KEY); } catch { /* nothing */ } };

  const run = async (): Promise<SideAdMinorState> => {
    if (!d.on) return set('guest');
    let uid: string | null;
    try { uid = await d.userId(); } catch { return set('minor'); }
    if (!uid) { knownUser = null; wipe(); return set('guest'); }
    knownUser = uid;
    const cached = readStored(d.storage());
    if (cached && cached.u === uid) return set(cached.np ? 'minor' : 'other');
    wipe();
    let np: boolean | null = null;
    try { np = await d.fetchNp(); } catch { np = null; }
    if (np === null) return set('minor');
    try { d.storage()?.setItem(MINOR_STORAGE_KEY, JSON.stringify({ u: uid, np } satisfies Stored)); } catch { /* kept in memory only */ }
    return set(np ? 'minor' : 'other');
  };

  return {
    get: () => state,
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    resolve() { inflight ??= run().catch(() => set('minor')); return inflight; },
    settled(ms = MINOR_WAIT_MS) {
      if (!d.on) return Promise.resolve('guest');
      return new Promise((resolve) => {
        const t = setTimeout(() => resolve(state), ms);
        void this.resolve().then((s) => { clearTimeout(t); resolve(s); });
      });
    },
    onAuth(userId) {
      if (!d.on) return;
      if (userId === null) { if (knownUser !== null || state !== 'guest') { knownUser = null; inflight = null; wipe(); set('guest'); } return; }
      if (userId !== knownUser) { knownUser = userId; inflight = null; wipe(); set('loading'); }
    },
  };
}

// ---- the browser binding ------------------------------------------------------------------

let instance: MinorStore | null = null;

/** The one store of this tab. */
export function minorStore(): MinorStore {
  if (instance) return instance;
  // Written out in full so Next inlines the public flag.
  const on = process.env.NEXT_PUBLIC_NET_COMMUNITY === '1' || process.env.NEXT_PUBLIC_NET_COMMUNITY === 'true';
  const store = createMinorStore({
    on,
    userId: async () => {
      const { createBrowserClient } = await import('@/lib/supabase/client');
      const { data } = await createBrowserClient().auth.getSession();
      return data.session?.user?.id ?? null;
    },
    storage: () => { try { return window.sessionStorage; } catch { return null; } },
    fetchNp: async () => {
      try {
        const r = await fetch(withBasePath(MINOR_PATH), { method: 'GET', credentials: 'same-origin', cache: 'no-store' });
        if (!r.ok) return null;
        const j = (await r.json()) as { np?: unknown };
        return typeof j.np === 'boolean' ? j.np : null;
      } catch { return null; }
    },
  });
  instance = store;
  if (on && typeof window !== 'undefined') {
    void import('@/lib/supabase/client').then(({ createBrowserClient }) => {
      createBrowserClient().auth.onAuthStateChange((_e, session) => { store.onAuth(session?.user?.id ?? null); });
    }).catch(() => undefined);
  }
  return store;
}
