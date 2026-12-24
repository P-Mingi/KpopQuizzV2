// CM-SP01: the store behind useSpacesPulse: one call per page load, no refetch under 60 seconds, only while the tab is visible, null on error.
import { describe, expect, it } from 'vitest';

import { createPulseStore, PULSE_MIN_MS } from './spaces-pulse-store';

const GOOD = { online: null, spaces: [{ space_id: 1, unread: 3, mention: false, active: null }], circle: [] };
function rig(answer: () => unknown = () => GOOD) {
  const t = { now: 1_000_000, visible: true, calls: 0, fail: false };
  const store = createPulseStore({
    fetchJson: async () => { t.calls += 1; if (t.fail) throw new Error('down'); return answer(); },
    now: () => t.now, visible: () => t.visible,
  });
  return { t, store };
}
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('createPulseStore', () => {
  it('fetches once on the first subscriber, and not again for the next ones or for a refresh under 60 seconds', async () => {
    const { t, store } = rig();
    const a = store.subscribe(() => {}); const b = store.subscribe(() => {});
    await flush();
    expect(t.calls).toBe(1);
    expect(store.get()).toEqual(GOOD);
    t.now += PULSE_MIN_MS - 1; await store.refresh(); await store.refresh();
    expect(t.calls).toBe(1);
    t.now += 1; await store.refresh();
    expect(t.calls).toBe(2);
    a(); b();
  });

  it('does not ask while the tab is hidden, and asks when it is visible again', async () => {
    const { t, store } = rig();
    t.visible = false;
    store.subscribe(() => {}); await flush();
    expect(t.calls).toBe(0); expect(store.get()).toBeNull();
    t.now += 10 * PULSE_MIN_MS; await store.refresh(); expect(t.calls).toBe(0);
    t.visible = true; await store.refresh();
    expect(t.calls).toBe(1); expect(store.get()).toEqual(GOOD);
  });

  it('never has two calls in flight', async () => {
    let release: () => void = () => {};
    const t = { calls: 0 };
    const store = createPulseStore({ fetchJson: () => { t.calls += 1; return new Promise((r) => { release = () => r(GOOD); }); }, now: () => 5_000_000 + t.calls * 10 * PULSE_MIN_MS, visible: () => true });
    const p1 = store.refresh(); const p2 = store.refresh();
    await p2; expect(t.calls).toBe(1);
    release(); await p1; expect(store.get()).toEqual(GOOD);
  });

  it('an error is null, and so are the numbers after a later failure: no stale or invented count', async () => {
    const { t, store } = rig();
    t.fail = true;
    await store.refresh();
    expect(store.get()).toBeNull();
    t.fail = false; t.now += PULSE_MIN_MS; await store.refresh();
    expect(store.get()).toEqual(GOOD);
    t.fail = true; t.now += PULSE_MIN_MS; await store.refresh();
    expect(store.get()).toBeNull();
  });

  it('a bad answer is null; a good one is clamped; subscribers are told', async () => {
    const { t, store } = rig(() => ({ online: 7, spaces: [{ space_id: 1, unread: 900, mention: true, active: 1 }], circle: [] }));
    let told = 0; store.subscribe(() => { told += 1; });
    await flush();
    expect(store.get()).toEqual({ online: 7, spaces: [{ space_id: 1, unread: 100, mention: true, active: null }], circle: [] });
    expect(told).toBe(1);
    const bad = rig(() => ({ nope: true }));
    await bad.store.refresh(); expect(bad.store.get()).toBeNull();
    void t;
  });

  it('an unsubscribed listener is not told again', async () => {
    const { t, store } = rig();
    let told = 0; const off = store.subscribe(() => { told += 1; }); await flush(); off();
    t.now += PULSE_MIN_MS; await store.refresh();
    expect(told).toBe(1);
  });
});
