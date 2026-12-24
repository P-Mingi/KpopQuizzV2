// LOT-F F3 points 2 and 6, server side: who a public chat text is written to, the age read, and the band never leaving (response, message, spans,
// journal rows, hit rows, escalation, logs). The refusal is identical whatever the age of the recipient.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ageContextFor, dmAgeKind, publicAgeKind, recipientOf, TARGET_READ_CAP } from './age-context';
import { useOtherAgeBandReader } from './age-other';
import { chatWorld, ctx, freshNonce, patch, post } from './chat-test-support';
import { messagePatch, messagesPost } from './chat-handlers';
import { resetRecentTexts } from './recent-texts';

import type { ChatWorld } from './chat-test-support';
import type { Id } from '../contract.types';

const U = 'https://kpopquiz.org/api/community';
let w: ChatWorld;
let general: Id;
const bands = new Map<string, string | null | 'FAIL'>();

beforeEach(async () => {
  w = await chatWorld();
  general = w.d.world.channel.stay_general;
  bands.clear();
  resetRecentTexts();
  useOtherAgeBandReader(async (id) => { const b = bands.get(id); if (b === 'FAIL') throw new Error('down'); return b ?? null; });
});
afterEach(() => { w.done(); useOtherAgeBandReader(null); vi.restoreAllMocks(); });

const send = async (who: string, body: Record<string, unknown>): Promise<{ status: number; json: Record<string, any> }> => {
  w.as(who);
  const r = await messagesPost(post(`${U}/channels/${general}/messages`, { kind: 'text', client_nonce: freshNonce(), ...body }), ctx({ id: String(general) }));
  return { status: r.status, json: await r.json() };
};
const firstMessageOf = async (who: string): Promise<number> => {
  const r = await send(who, { body: 'good morning everyone' });
  return r.json.message.id as number;
};

describe('the age read', () => {
  it.each([['18p', 'adult'], ['15_17', 'minor'], ['13_14', 'minor'], ['u13', 'minor'], ['strange', 'minor']])('public: band %s reads as %s', async (band, kind) => {
    bands.set('a', band);
    expect(await publicAgeKind('a')).toBe(kind);
  });
  it('public: no profile and a failed read are undefined, never an error', async () => {
    expect(await publicAgeKind('none')).toBeUndefined();
    bands.set('f', 'FAIL');
    expect(await publicAgeKind('f')).toBeUndefined();
  });
  it('DM use: no profile and a failed read are unknown', async () => {
    expect(await dmAgeKind('none')).toBe('unknown');
    bands.set('f', 'FAIL');
    expect(await dmAgeKind('f')).toBe('unknown');
    bands.set('m', '15_17'); bands.set('x', '18p');
    expect([await dmAgeKind('m'), await dmAgeKind('x')]).toEqual(['minor', 'adult']);
  });
  it('without a recipient nothing is read at all', async () => {
    const spy = vi.fn(async () => '18p');
    useOtherAgeBandReader(spy);
    expect(await ageContextFor('a', null)).toEqual({});
    expect(spy).not.toHaveBeenCalled();
  });
  it('a failed read gives an unknown recipient (a target is a target), not a throw', async () => {
    bands.set('a', 'FAIL'); bands.set('b', 'FAIL');
    expect(await ageContextFor('a', 'b')).toEqual({ recipient: 'unknown' });
    bands.set('a', '18p'); bands.set('b', '15_17');
    expect(await ageContextFor('a', 'b')).toEqual({ recipient: 'minor', author: 'adult' });
  });
});

describe('who the text is written to', () => {
  const M = (...ids: string[]): Map<string, { user_id: string }> => new Map(ids.map((id, i) => [`h${i}`, { user_id: id }]));
  const T = (ids: string[], unresolved = false): { target: boolean; ids: string[]; unresolved: boolean } => ({ target: true, ids, unresolved });
  const NOBODY = { target: false, ids: [], unresolved: false };
  it('the only person mentioned', async () => {
    expect(await recipientOf({ authorId: 'a', mentions: M('b'), mentionCount: 1 })).toEqual(T(['b']));
  });
  // AGE-ORACLE: two or more mentions are a target too (they used to be "nobody", which let a text through more easily).
  it('two mentions, three mentions: every member mentioned is a target', async () => {
    expect(await recipientOf({ authorId: 'a', mentions: M('b', 'c'), mentionCount: 2 })).toEqual(T(['b', 'c']));
    expect(await recipientOf({ authorId: 'a', mentions: M('c', 'b', 'd'), mentionCount: 3 })).toEqual(T(['b', 'c', 'd']));
  });
  it('a mention that is no member is a target with an unresolved part, never nobody (no membership oracle)', async () => {
    expect(await recipientOf({ authorId: 'a', mentions: M('b'), mentionCount: 2 })).toEqual(T(['b'], true));
    expect(await recipientOf({ authorId: 'a', mentions: M(), mentionCount: 1 })).toEqual(T([], true));
  });
  it('no mention and no reply: nobody', async () => {
    expect(await recipientOf({ authorId: 'a', mentions: M(), mentionCount: 0 })).toEqual(NOBODY);
  });
  it('yourself is never read, a mention of yourself is still a mention', async () => {
    expect(await recipientOf({ authorId: 'a', mentions: M('a'), mentionCount: 1 })).toEqual(T([]));
    expect(await recipientOf({ authorId: 'a', mentions: M('a', 'b'), mentionCount: 2 })).toEqual(T(['b']));
  });
  it('a reply and mentions are all targets, the reply author first read once', async () => {
    const id = await firstMessageOf('sol');
    expect(await recipientOf({ authorId: w.uid('hanbyul'), replyTo: id, mentions: M('zzz'), mentionCount: 1 })).toEqual(T([w.uid('sol'), 'zzz'].sort()));
    expect(await recipientOf({ authorId: w.uid('hanbyul'), replyTo: id, mentions: M(w.uid('sol')), mentionCount: 1 })).toEqual(T([w.uid('sol')]));
  });
  it('a reply to yourself is nobody; an unknown reply falls back to the mentions', async () => {
    const id = await firstMessageOf('sol');
    expect(await recipientOf({ authorId: w.uid('sol'), replyTo: id, mentions: M(), mentionCount: 0 })).toEqual(NOBODY);
    expect(await recipientOf({ authorId: 'a', replyTo: 99999999, mentions: M('b'), mentionCount: 1 })).toEqual(T(['b']));
  });
});

describe('the youngest of several targets', () => {
  const T = (ids: string[], unresolved = false): { target: boolean; ids: string[]; unresolved: boolean } => ({ target: true, ids, unresolved });
  it('minor first, then unknown, then adult', async () => {
    bands.set('x', '18p'); bands.set('y', '15_17'); bands.set('z', '18p'); bands.set('f', 'FAIL');
    expect((await ageContextFor('a', T(['x', 'z']))).recipient).toBe('adult');
    expect((await ageContextFor('a', T(['x', 'y', 'z']))).recipient).toBe('minor');
    expect((await ageContextFor('a', T(['x', 'f']))).recipient).toBe('unknown');
    expect((await ageContextFor('a', T(['x', 'none']))).recipient).toBe('unknown');
    expect((await ageContextFor('a', T(['x', 'f', 'y']))).recipient).toBe('minor');
    expect((await ageContextFor('a', T(['x'], true))).recipient).toBe('unknown');
    expect((await ageContextFor('a', T([], false))).recipient).toBe('unknown');
  });
  it('reads at most five people; the rest count as unknown, so a minor past the cap is still loud', async () => {
    const spy = vi.fn(async (id: string) => (id === 'm6' ? '15_17' : '18p'));
    useOtherAgeBandReader(spy);
    const ids = ['a1', 'a2', 'a3', 'a4', 'a5', 'm6'];
    const r = await ageContextFor('author', T(ids));
    expect(r.recipient).toBe('unknown');
    expect(spy.mock.calls.length).toBe(TARGET_READ_CAP + 1); // five targets and the author
    expect(spy.mock.calls.map((c) => c[0])).not.toContain('m6');
  });
});

// AGE-ORACLE: a bare age question towards a target is held (public) whatever the band of the target; towards nobody it is a flag.
const ASK = 'how old are you';

describe('the wiring in public chat', () => {
  it('a reply to a minor and a reply to an adult are judged the same way (a hold); a text to nobody is not', async () => {
    const target = await firstMessageOf('sol');
    bands.set(w.uid('sol'), '15_17'); bands.set(w.uid('hanbyul'), '18p');
    const toMinor = await send('hanbyul', { body: ASK, reply_to: target });
    bands.set(w.uid('sol'), '18p');
    resetRecentTexts(); w.store.advance(20_000);
    const toAdult = await send('hanbyul', { body: ASK + ' lol', reply_to: target });
    resetRecentTexts(); w.store.advance(20_000);
    const alone = await send('hanbyul', { body: ASK + ' haha' });
    expect(toMinor.json.held === true || toMinor.status === 422).toBe(true);
    expect(toAdult.json.held === true || toAdult.status === 422).toBe(true);
    expect([alone.status, alone.json.held]).toEqual([200, false]);
  });
  it('the only person mentioned is the recipient; two people mentioned are recipients too (AGE-ORACLE)', async () => {
    bands.set(w.uid('sol'), '15_17'); bands.set(w.uid('mira'), '15_17'); bands.set(w.uid('hanbyul'), '18p');
    const one = await send('hanbyul', { body: '@sol_moa ' + ASK });
    resetRecentTexts();
    const two = await send('hanbyul', { body: '@sol_moa @mira_reads ' + ASK });
    expect(one.json.held).toBe(true);
    expect(two.json.held).toBe(true);
  });
  it('an edit is judged towards the person the message replied to', async () => {
    const target = await firstMessageOf('sol');
    bands.set(w.uid('sol'), '15_17'); bands.set(w.uid('hanbyul'), '18p');
    const ok = await send('hanbyul', { body: 'nice one', reply_to: target });
    w.as('hanbyul');
    const r = await messagePatch(patch(`${U}/messages/${ok.json.message.id}`, { body: ASK }), ctx({ id: String(ok.json.message.id) }));
    expect([r.status, (await r.json()).error]).toEqual([422, 'blocked_term']);
    bands.set(w.uid('sol'), '18p');
    const ok2 = await send('hanbyul', { body: 'another', reply_to: target });
    const r2 = await messagePatch(patch(`${U}/messages/${ok2.json.message.id}`, { body: ASK + ' lol' }), ctx({ id: String(ok2.json.message.id) }));
    // AGE-ORACLE: the same refusal for an adult target
    expect([r2.status, (await r2.json()).error]).toEqual([422, 'blocked_term']);
  });
  it('a failed age read never blocks a send, and a target with no readable band is judged like any other target', async () => {
    const target = await firstMessageOf('sol');
    bands.set(w.uid('sol'), 'FAIL'); bands.set(w.uid('hanbyul'), 'FAIL');
    const r = await send('hanbyul', { body: ASK, reply_to: target });
    expect(r.status).toBe(200);
    expect(r.json.held).toBe(true);
    const plain = await send('hanbyul', { body: 'hello there', reply_to: target });
    expect([plain.status, plain.json.held]).toEqual([200, false]);
  });
  it('the age is not read for a text with no recipient', async () => {
    const spy = vi.fn(async () => '15_17');
    useOtherAgeBandReader(spy);
    await send('hanbyul', { body: 'hello everyone' });
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('the age band never leaves', () => {
  const BLOCKED = 'whats your insta';
  const everything = (o: unknown): string => JSON.stringify(o);

  it('refuses identically whatever the age of the recipient, with no band anywhere in the answer', async () => {
    const target = await firstMessageOf('sol');
    const answers: string[] = [];
    for (const band of ['15_17', '18p', '13_14', null, 'FAIL'] as const) {
      bands.set(w.uid('sol'), band as never); bands.set(w.uid('hanbyul'), '18p');
      const r = await send('hanbyul', { body: BLOCKED, reply_to: target });
      expect(r.status, String(band)).toBe(422);
      answers.push(everything(r.json));
      expect(Object.keys(r.json).sort()).toEqual(['error', 'message', 'spans']);
    }
    // the same code, message and spans for the five ages (the nonce differs, but a refusal carries none)
    expect(new Set(answers).size).toBe(1);
  });

  it('no journal row, hit row, escalation, log or response holds a band word', async () => {
    const target = await firstMessageOf('sol');
    const log = vi.spyOn(w.store, 'rpc_cm_automod_log');
    const hit = vi.spyOn(w.store, 'rpc_cm_filter_hit');
    const esc = vi.spyOn(w.store, 'rpc_cm_automod_escalate');
    const spies = [vi.spyOn(console, 'log'), vi.spyOn(console, 'info'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')];
    const seen: unknown[] = [];
    for (const band of ['15_17', '18p']) {
      bands.set(w.uid('sol'), band); bands.set(w.uid('hanbyul'), band === '18p' ? '15_17' : '18p');
      for (const body of [BLOCKED, ASK, 'hello', 'send me a photo of you', 'you can trust me i am older']) seen.push((await send('hanbyul', { body, reply_to: target })).json);
    }
    const out = everything([seen, log.mock.calls, hit.mock.calls, esc.mock.calls, spies.map((s) => s.mock.calls)]);
    expect(log.mock.calls.length + hit.mock.calls.length).toBeGreaterThan(0);
    // `minor_risk` is a report reason, not a band: only the bare words count.
    for (const word of ['15_17', '13_14', '18p', 'u13', 'age_band', 'recipient']) expect(out.includes(word), word).toBe(false);
    for (const word of ['minor', 'adult']) expect(new RegExp(`(?<![a-z_])${word}(?![a-z_])`).test(out), word).toBe(false);
  });
});
