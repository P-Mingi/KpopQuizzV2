// F12: the chat filter never runs without the abuse list. A failed read of verse_banned_terms is `not_live` (503), nothing is cached.
import { describe, expect, it } from 'vitest';

import { BASE_LINK_ALLOW } from '../filters/links';
import { loadFilterBase } from './chat-kit';
import { errorAnswer } from './rpc';
import { CmError } from '../types';

type Res = { data: unknown[] | null; error: unknown };
function db(tables: Record<string, Res>) {
  return { from: (t: string) => ({ select: () => ({ range: () => Promise.resolve(tables[t] ?? { data: [], error: null }) }) }) };
}

describe('loadFilterBase', () => {
  it('reads the abuse list, the term rows and the link allowlist', async () => {
    const base = await loadFilterBase(db({ verse_banned_terms: { data: [{ term: 'idiotface', action: 'block' }], error: null } }));
    expect(base.terms).toBeTruthy();
  });
  it('fails closed with not_live (503) when the abuse list cannot be read', async () => {
    const err = await loadFilterBase(db({ verse_banned_terms: { data: null, error: { message: 'down' } } })).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CmError);
    expect((err as CmError).code).toBe('not_live');
    expect(errorAnswer(err).status).toBe(503);
  });
  it('fails closed when the answer has no data at all', async () => {
    await expect(loadFilterBase(db({ verse_banned_terms: { data: null, error: null } }))).rejects.toBeInstanceOf(CmError);
  });
  it('fails closed when the starter terms (cm_filter_terms) cannot be read', async () => {
    const err = await loadFilterBase(db({ verse_banned_terms: { data: [], error: null }, cm_filter_terms: { data: null, error: { message: 'down' } } })).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CmError);
    expect(errorAnswer(err).status).toBe(503);
  });
  it('falls back to the strict base allowlist when cm_link_allow fails or is empty, never to an empty list', async () => {
    for (const links of [{ data: null, error: { message: 'down' } }, { data: [], error: null }] as Res[]) {
      const base = await loadFilterBase(db({ verse_banned_terms: { data: [], error: null }, cm_filter_terms: { data: [], error: null }, cm_link_allow: links }));
      expect(base.linkAllow?.map((l) => (typeof l === 'string' ? l : l.domain))).toEqual([...BASE_LINK_ALLOW]);
    }
  });
});
