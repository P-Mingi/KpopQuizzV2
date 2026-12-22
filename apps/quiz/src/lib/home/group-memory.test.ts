// UX-2 E: the group memory of the home, local to the device.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { forgetGroupMemory, GROUP_KEY, parseGroupMemory, readGroupMemory, SAVED_RING_CSS, writeGroupMemory } from './group-memory';

function fake(init: Record<string, string> = {}): { store: Record<string, string>; attrs: Record<string, string | null> } {
  const store = { ...init };
  const attrs: Record<string, string | null> = {};
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } },
    dispatchEvent: () => true,
  });
  vi.stubGlobal('document', {
    documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v; }, removeAttribute: (k: string) => { attrs[k] = null; } },
    head: { appendChild: () => undefined },
    getElementById: () => null,
    createElement: () => ({}),
  });
  return { store, attrs };
}

describe('group memory', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads only a v1 key with a real slug and a name', () => {
    expect(parseGroupMemory('{"v":1,"slug":"illit","name":"ILLIT","at":"2026-12-14T09:12:00Z"}')?.slug).toBe('illit');
    expect(parseGroupMemory('{"v":2,"slug":"illit","name":"ILLIT"}')).toBeNull();
    expect(parseGroupMemory('{"v":1,"slug":"a b\\"><x","name":"x"}')).toBeNull();
    expect(parseGroupMemory('not json')).toBeNull();
    expect(parseGroupMemory(null)).toBeNull();
  });

  it('the first tap writes the key and the attribute; forget clears both', () => {
    const { store, attrs } = fake();
    writeGroupMemory('bts', 'BTS', new Date('2026-12-14T10:00:00Z'));
    expect(JSON.parse(store[GROUP_KEY]!)).toEqual({ v: 1, slug: 'bts', name: 'BTS', at: '2026-12-14T10:00:00.000Z' });
    expect(attrs['data-kq-group']).toBe('bts');
    expect(readGroupMemory()?.name).toBe('BTS');
    forgetGroupMemory();
    expect(store[GROUP_KEY]).toBeUndefined();
    expect(attrs['data-kq-group']).toBeNull();
  });

  it('private mode: storage that throws reads as no group and writes nothing, without an error', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } }, dispatchEvent: () => true });
    expect(readGroupMemory()).toBeNull();
    expect(() => writeGroupMemory('bts', 'BTS')).not.toThrow();
  });

  it('a slug that is not a slug is never written (it would reach a CSS rule)', () => {
    const { store } = fake();
    writeGroupMemory('x"] a{', 'X');
    expect(store[GROUP_KEY]).toBeUndefined();
    expect(SAVED_RING_CSS).toContain('%s');
  });
});
