// COMMUNITY-1, lane C (CMC): security review F6. The address is read before the global sign-out clears the session that holds it.
import { describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ order: [] as string[], mailed: [] as string[] }));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({ rpc: async () => ({ data: '2026-12-01T00:00:00.000Z', error: null }) }),
  createServerClient: async () => ({ auth: { getUser: async () => { calls.order.push('getUser'); return { data: { user: { email: 'fan@example.org' } } }; } } }),
}));
vi.mock('@/lib/passport/signout', () => ({ signOut: async () => { calls.order.push('signOut'); } }));
vi.mock('@/lib/passport/email/notice', () => ({ sendDeletionNotice: async (email: string) => { calls.mailed.push(email); } }));
vi.mock('@/lib/passport/api-util', () => ({ defer: (fn: () => Promise<unknown>) => { void fn(); } }));

import { startUnder13Deletion } from './deletion';

describe('startUnder13Deletion', () => {
  it('reads the email first, signs out second, and sends the notice to the address it read', async () => {
    const r = await startUnder13Deletion('00000000-0000-4000-8000-000000000001', 'kpop');
    expect(r?.runAfter).toBe('2026-12-01T00:00:00.000Z');
    expect(calls.order).toEqual(['getUser', 'signOut']);
    expect(calls.mailed).toEqual(['fan@example.org']);
  });
});
