// COMMUNITY-1: the typed caller maps `cm:<code>` to the contract's errors and answers, and runs against the fake store.

import { afterEach, describe, expect, it } from 'vitest';

import { fakeDriver, seedWorld } from '../contract-cases';
import { CM_ERRORS, CmError } from '../types';

import { cmRpc, codeOfBody, errorAnswer, mapCmError, parseDetail, useFakeCommunity } from './rpc';

afterEach(() => useFakeCommunity(null));

describe('mapCmError', () => {
  it('reads the code of the message and the extra fields of the detail', () => {
    const e = mapCmError({ message: 'cm:slow_mode', details: '{"retry_after":12,"junk":1}', code: 'P0001' });
    expect(e).toBeInstanceOf(CmError);
    expect([e.code, e.fields]).toEqual(['slow_mode', { retry_after: 12 }]);
  });
  it('knows the grant error, the missing SQL and the rest', () => {
    expect(mapCmError({ message: 'permission denied for function cm_send', code: '42501' }).code).toBe('permission_denied');
    for (const code of ['42883', '42P01', 'PGRST202', 'PGRST205']) expect(mapCmError({ message: 'x', code }).code).toBe('not_live');
    expect(mapCmError({ message: 'boom', code: 'XX000' }).code).toBe('internal');
    expect(mapCmError({ message: 'cm:not_a_code' }).code).toBe('internal');
    expect(mapCmError(null).code).toBe('internal');
  });
  it('ignores a detail that is not a JSON object', () => {
    expect(parseDetail('nope')).toEqual({});
    expect(parseDetail('[1]')).toEqual({});
    expect(parseDetail(null)).toEqual({});
  });
});

describe('errorAnswer', () => {
  it('gives the status of the table and only the fields the code allows', () => {
    expect(errorAnswer(new CmError('slow_mode', { retry_after: 18, until: 'x' }))).toEqual({ status: 429, body: { error: 'slow_mode', retry_after: 18 } });
    expect(errorAnswer(new CmError('muted', { until: '2026-11-25T00:00:00.000Z', rule: 'R5', notice: 7 }))).toEqual({ status: 403, body: { error: 'muted', until: '2026-11-25T00:00:00.000Z', rule: 'R5', notice: 7 } });
    expect(errorAnswer(new CmError('term_blocked', { care: true }))).toEqual({ status: 422, body: { error: 'term_blocked', care: true } });
  });
  it('turns an unknown error into a bare 500 and reads a body back', () => {
    expect(errorAnswer(new Error('secret detail'))).toEqual({ status: 500, body: { error: 'internal' } });
    expect(codeOfBody({ error: 'slow_mode' })).toBe('slow_mode');
    expect(codeOfBody({ error: 'nope' })).toBeNull();
    for (const [code, spec] of Object.entries(CM_ERRORS)) expect(errorAnswer(new CmError(code as never)).status, code).toBe(spec.status);
  });
});

describe('cmRpc over the fake store', () => {
  it('runs a typed call as each identity and enforces the grants', async () => {
    const d = fakeDriver();
    await seedWorld(d);
    useFakeCommunity(d.store);
    const u = d.world.user;
    const svc = cmRpc({ kind: 'service' });
    const sent = await svc.call('cm_send', { p_actor: u.hanbyul!, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: 'typed call', p_nonce: '00000000-0000-4000-8000-0000000000aa' });
    expect(sent.message.body).toBe('typed call');
    const hist = await cmRpc({ kind: 'user', id: u.hanbyul! }).call('cm_history', { p_channel: d.world.channel.stay_general });
    expect(hist.items.length).toBeGreaterThan(0);
    await expect(cmRpc({ kind: 'anon' }).call('cm_history', { p_channel: d.world.channel.stay_general })).rejects.toMatchObject({ code: 'permission_denied' });
    await expect(cmRpc({ kind: 'user', id: u.hanbyul! }).call('cm_send', { p_actor: u.hanbyul!, p_channel: 1, p_kind: 'text', p_nonce: '00000000-0000-4000-8000-0000000000ab' })).rejects.toMatchObject({ code: 'permission_denied' });
  });
});
