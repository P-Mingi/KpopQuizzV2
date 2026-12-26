// AD-1: the journal writer keeps ids only, never fails a write, and records nothing for a refused or failed one.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const insert = vi.fn();
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({ from: () => ({ insert }) }) }));

import { actionCode, journaled, logAdminAction, targetIdFor, TARGET_FORMATS } from './journal';

const ADMIN = '11111111-1111-4111-8111-111111111111';
const PLAYER = '22222222-2222-4222-8222-222222222222';

beforeEach(() => {
  insert.mockReset();
  insert.mockResolvedValue({ error: null });
});

describe('targetIdFor', () => {
  it('keeps a uuid for a uuid type and a number for a numeric one, and drops anything else', () => {
    expect(targetIdFor('user', PLAYER)).toBe(PLAYER);
    expect(targetIdFor('group', 12)).toBe('12');
    expect(targetIdFor('group', '12')).toBe('12');
    for (const bad of ['mina_94', 'a@b.co', 'bts-quiz', '', ' 12', '12a', null, undefined, {}]) {
      for (const type of Object.keys(TARGET_FORMATS) as (keyof typeof TARGET_FORMATS)[]) expect(targetIdFor(type, bad), `${type} ${String(bad)}`).toBeNull();
    }
    expect(targetIdFor('user', '12')).toBeNull();
    expect(targetIdFor('group', PLAYER)).toBeNull();
  });
});

describe('logAdminAction', () => {
  it('writes who, what, target and site', async () => {
    await logAdminAction(ADMIN, { action: 'quiz.remove', type: 'quiz', id: PLAYER, site: 'kpop' });
    expect(insert).toHaveBeenCalledWith({ admin_id: ADMIN, action: 'quiz.remove', target_type: 'quiz', target_id: PLAYER, site_id: 'kpop' });
  });

  it('never writes a username as a target', async () => {
    await logAdminAction(ADMIN, { action: 'user.ban', type: 'user', id: 'mina_94' });
    expect(insert.mock.calls[0]![0]).toMatchObject({ target_type: 'user', target_id: null, site_id: null });
  });

  it('turns any text into a short code', () => {
    expect(actionCode('Community.Cover-Refuse a@b')).toBe('community.cover_refuse_a_b');
    expect(actionCode('x'.repeat(100))).toHaveLength(64);
  });

  it('never throws: missing table, refused insert or thrown client', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    insert.mockResolvedValueOnce({ error: { code: '42P01' } });
    await logAdminAction(ADMIN, { action: 'a' });
    expect(spy).not.toHaveBeenCalled();
    insert.mockRejectedValueOnce(new Error('down'));
    await expect(logAdminAction(ADMIN, { action: 'a' })).resolves.toBeUndefined();
    spy.mockRestore();
  });
});

describe('journaled', () => {
  it('records a success and hands the answer back', async () => {
    const res = new Response('{}', { status: 200 });
    expect(await journaled(res, ADMIN, { action: 'a' })).toBe(res);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it('records nothing for an error answer, or with no admin (a cron run)', async () => {
    await journaled(new Response('', { status: 400 }), ADMIN, { action: 'a' });
    await journaled(new Response('', { status: 500 }), ADMIN, { action: 'a' });
    await journaled(new Response('', { status: 200 }), null, { action: 'a' });
    expect(insert).not.toHaveBeenCalled();
  });
});
