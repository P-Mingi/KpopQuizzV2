// AD-4: the reason reaches the player only for the suspension that made the current ban.
import { describe, expect, it, vi } from 'vitest';

const answer = vi.fn();
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => {
    const q = { select: () => q, eq: () => q, is: () => q, maybeSingle: async () => answer() };
    return { from: () => q };
  },
}));

import { parseNotice, suspensionNotice } from './suspension-notice';

const row = { reason: 'forbidden images', starts_at: '2026-12-26T10:00:00+00:00', ends_at: '2027-01-02T10:00:00+00:00' };

describe('suspensionNotice', () => {
  it('gives the reason and the end of the suspension that set this ban', async () => {
    answer.mockReturnValue({ data: row, error: null });
    expect(parseNotice((await suspensionNotice('u', '2026-12-26T10:00:00.000Z'))!)).toEqual({ reason: row.reason, until: row.ends_at });
  });

  it('says nothing for an older ban, no line, or no table', async () => {
    answer.mockReturnValue({ data: row, error: null });
    expect(await suspensionNotice('u', '2025-01-01T00:00:00Z')).toBeNull();
    answer.mockReturnValue({ data: null, error: { code: '42P01' } });
    expect(await suspensionNotice('u', row.starts_at)).toBeNull();
    expect(parseNotice('{"reason":1}')).toBeNull();
    expect(parseNotice('not json')).toBeNull();
  });
});
