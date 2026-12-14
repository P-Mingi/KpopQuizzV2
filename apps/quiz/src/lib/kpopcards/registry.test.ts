import { afterEach, describe, expect, it, vi } from 'vitest';

import { newKey } from './registry';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('the idempotency key of the card routes', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('is a UUID', () => { expect(newKey()).toMatch(UUID); });

  it('is still a UUID without crypto.randomUUID (Safari before 15.4, a page without HTTPS): the routes and the SQL refuse anything else', () => {
    const real = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array<ArrayBuffer>) => real.getRandomValues(a) });
    const keys = Array.from({ length: 200 }, () => newKey());
    for (const k of keys) expect(k).toMatch(UUID);
    expect(new Set(keys).size).toBe(200);
  });
});
