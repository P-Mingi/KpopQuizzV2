// LOT-F F1: the browser side of the minor rule for kpopquiz.org (lib/ads/quiz-side-minor.ts).
import { describe, expect, it, vi } from 'vitest';

import { ATTR_AGE_TREATMENT, adPersonalisation } from '@/lib/cards/ads';
import { sideAdConfig, sideAdContext, sideAdKnownMinor, sideAdScriptAttrs, sideAdUnitAttrs, requestMode } from './quiz-side-ad';
import { MINOR_STORAGE_KEY, createMinorStore, minorStore } from './quiz-side-minor';

import type { MinorDeps, MinorStorage } from './quiz-side-minor';

const CFG = sideAdConfig({ NEXT_PUBLIC_NET_QUIZ_SIDE_AD: '1', NEXT_PUBLIC_ADSENSE_PUB_ID: 'ca-pub-1234567890123456', NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: '1234567890' } as never);
const ALL = { gdprApplies: true, eventStatus: 'useractioncomplete', purpose: { consents: { '1': true, '3': true, '4': true } } };

function mem(): MinorStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); }, removeItem: (k) => { data.delete(k); } };
}
function deps(o: Partial<MinorDeps> & { uid?: string | null; np?: boolean | null } = {}): { d: MinorDeps; userId: ReturnType<typeof vi.fn>; fetchNp: ReturnType<typeof vi.fn>; st: ReturnType<typeof mem> } {
  const st = mem();
  const userId = vi.fn(async () => (o.uid === undefined ? 'u1' : o.uid));
  const fetchNp = vi.fn(async () => (o.np === undefined ? false : o.np));
  return { d: { on: true, userId, storage: () => st, fetchNp, ...o }, userId, fetchNp, st };
}

describe('the minor state of the browser', () => {
  it('community off: guest, and not one call (no session read, no request, no storage)', async () => {
    const { d, userId, fetchNp, st } = deps({ on: false });
    const s = createMinorStore(d);
    expect(s.get()).toBe('guest');
    expect(await s.resolve()).toBe('guest');
    expect(await s.settled()).toBe('guest');
    expect(userId).not.toHaveBeenCalled();
    expect(fetchNp).not.toHaveBeenCalled();
    expect(st.data.size).toBe(0);
  });
  it('a guest: zero requests', async () => {
    const { d, fetchNp } = deps({ uid: null });
    const s = createMinorStore(d);
    expect(await s.resolve()).toBe('guest');
    expect(fetchNp).not.toHaveBeenCalled();
  });
  it('before the answer the state is loading, and loading is a known minor', () => {
    const s = createMinorStore(deps().d);
    expect(s.get()).toBe('loading');
    expect(sideAdKnownMinor(s.get())).toBe(true);
  });
  it('np true is a minor, np false is other; asked once per session, kept in sessionStorage', async () => {
    const a = deps({ np: true });
    const s1 = createMinorStore(a.d);
    expect(await s1.resolve()).toBe('minor');
    expect(a.fetchNp).toHaveBeenCalledTimes(1);
    expect(JSON.parse(a.st.data.get(MINOR_STORAGE_KEY)!)).toEqual({ u: 'u1', np: true });
    // another page of the same session: a new store, the stored answer, no new request
    const s2 = createMinorStore({ ...a.d });
    expect(await s2.resolve()).toBe('minor');
    expect(a.fetchNp).toHaveBeenCalledTimes(1);
    const b = deps({ np: false });
    expect(await createMinorStore(b.d).resolve()).toBe('other');
  });
  it('a failed request is a minor and is not stored (the next page asks again)', async () => {
    const a = deps({ np: null });
    expect(await createMinorStore(a.d).resolve()).toBe('minor');
    expect(a.st.data.size).toBe(0);
    const thrown = deps();
    thrown.fetchNp.mockRejectedValue(new Error('net'));
    expect(await createMinorStore(thrown.d).resolve()).toBe('minor');
    const noSession = deps();
    noSession.userId.mockRejectedValue(new Error('storage'));
    expect(await createMinorStore(noSession.d).resolve()).toBe('minor');
  });
  it('a slow answer: settled gives loading, which is a minor', async () => {
    const a = deps();
    a.fetchNp.mockImplementation(() => new Promise(() => undefined));
    expect(await createMinorStore(a.d).settled(20)).toBe('loading');
  });
  it('sign out clears the value; another account clears it and asks again', async () => {
    const a = deps({ np: true });
    const s = createMinorStore(a.d);
    await s.resolve();
    expect(a.st.data.size).toBe(1);
    s.onAuth('u2');
    expect(a.st.data.size).toBe(0);
    expect(s.get()).toBe('loading');
    s.onAuth(null);
    expect(s.get()).toBe('guest');
    expect(a.st.data.size).toBe(0);
    // a stored answer of ANOTHER account is never used
    a.st.data.set(MINOR_STORAGE_KEY, JSON.stringify({ u: 'u1', np: true }));
    const other = deps({ uid: 'u2', np: false });
    other.st.data.set(MINOR_STORAGE_KEY, JSON.stringify({ u: 'u1', np: true }));
    expect(await createMinorStore(other.d).resolve()).toBe('other');
    expect(other.fetchNp).toHaveBeenCalledTimes(1);
  });
  it('flag on and a minor: non personalised and the age tag go out, even with every consent; an adult is unchanged', async () => {
    const minor = sideAdKnownMinor(await createMinorStore(deps({ np: true }).d).resolve());
    const adult = sideAdKnownMinor(await createMinorStore(deps({ np: false }).d).resolve());
    expect(minor).toBe(true);
    expect(adult).toBe(false);
    expect(requestMode(sideAdContext(CFG, 'consent', minor), ALL)).toBe('non_personalised');
    expect(sideAdScriptAttrs(CFG, minor)).toMatchObject({ [ATTR_AGE_TREATMENT]: '1' });
    expect(sideAdUnitAttrs(CFG, minor)).toMatchObject({ [ATTR_AGE_TREATMENT]: '1' });
    expect(requestMode(sideAdContext(CFG, 'consent', adult), ALL)).toBe('personalised');
    expect(sideAdScriptAttrs(CFG, adult)).not.toHaveProperty(ATTR_AGE_TREATMENT);
    expect(adPersonalisation(ALL, { knownMinor: true })).toBe('non_personalised');
  });
  it('the browser binding with NEXT_PUBLIC_NET_COMMUNITY unset: guest, no request at all, the attributes are today\'s', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect(process.env.NEXT_PUBLIC_NET_COMMUNITY).toBeUndefined();
    const s = minorStore();
    expect(await s.settled()).toBe('guest');
    expect(f).not.toHaveBeenCalled();
    expect(sideAdUnitAttrs(CFG, sideAdKnownMinor(s.get()))).toEqual(sideAdUnitAttrs(CFG));
    expect(sideAdScriptAttrs(CFG, sideAdKnownMinor(s.get()))).toEqual(sideAdScriptAttrs(CFG));
    vi.unstubAllGlobals();
  });
});
