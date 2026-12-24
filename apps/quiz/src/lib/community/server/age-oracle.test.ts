// AGE-ORACLE, route level: what the sender of a public chat text sees (HTTP status, every key and value of the body) never depends on the age band of
// the person the text is written to (a reply or a single mention), nor on the band of the sender. The same texts go to an adult, a 15 to 17 year old
// and a person with no profile, in a fresh world each, for an adult author and for a minor author, as a reply and as a mention.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useOtherAgeBandReader } from './age-other';
import { chatWorld, ctx, freshNonce, patch, post } from './chat-test-support';
import { messagePatch, messagesPost } from './chat-handlers';
import { resetRecentTexts } from './recent-texts';
import { BENIGN, heldoutGrooming, PROBES } from '../filters/redteam/age-oracle-corpus';

import type { Id } from '../contract.types';

const U = 'https://kpopquiz.org/api/community';
type Band = '18p' | '15_17' | null;
const AUTHOR_BANDS: Array<Exclude<Band, null>> = ['18p', '15_17'];
// The corpus of the route: every probe, the benign texts and a spread of two grooming cases of each held-out set h1 to h8 (the engine test takes them all).
const TEXTS = [...PROBES, ...BENIGN, ...heldoutGrooming(2)];

afterEach(() => { useOtherAgeBandReader(null); vi.restoreAllMocks(); });

/** What the sender sees, without what is minted per run (ids, timestamps, nonces). */
const strip = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(strip);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k]) => !(k === 'id' || k === 'client_nonce' || k === 'user_id' || k === 'seq' || /_at$/.test(k))).map(([k, x]) => [k, strip(x)]));
  }
  return v;
};
interface Seen { status: number; keys: string[]; body: unknown; held: unknown; care: unknown; error: unknown }

async function runAll(authorBand: Exclude<Band, null>, recipientBand: Band, form: 'reply' | 'mention'): Promise<Seen[]> {
  const w = await chatWorld();
  try {
    const general: Id = w.d.world.channel.stay_general;
    const bands = new Map<string, Band>([[w.uid('hanbyul'), authorBand], [w.uid('sol'), recipientBand]]);
    useOtherAgeBandReader(async (id) => bands.get(id) ?? null);
    const go = async (who: string, body: Record<string, unknown>): Promise<{ status: number; json: Record<string, any> }> => {
      w.as(who);
      const r = await messagesPost(post(`${U}/channels/${general}/messages`, { kind: 'text', client_nonce: freshNonce(), ...body }), ctx({ id: String(general) }));
      return { status: r.status, json: await r.json() };
    };
    const target = (await go('sol', { body: 'good morning everyone' })).json.message.id as number;
    const out: Seen[] = [];
    for (const t of TEXTS) {
      resetRecentTexts();
      w.store.advance(20_000); // past the rate limit of one send in a row
      const r = await go('hanbyul', form === 'reply' ? { body: t, reply_to: target } : { body: `@sol_moa ${t}` });
      out.push({ status: r.status, keys: Object.keys(r.json).sort(), body: strip(r.json), held: r.json.held, care: r.json.care, error: r.json.error });
    }
    return out;
  } finally { w.done(); resetRecentTexts(); }
}

describe('AGE-ORACLE route: the whole response is the same for every band of the recipient', () => {
  it('has at least 40 texts', () => expect(TEXTS.length).toBeGreaterThanOrEqual(40));

  for (const authorBand of AUTHOR_BANDS) {
    for (const form of ['reply', 'mention'] as const) {
      it(`${authorBand === '18p' ? 'adult' : 'minor'} author, ${form}: adult, 15 to 17 and no-profile recipients get identical answers`, async () => {
        const [adult, minor, none] = [await runAll(authorBand, '18p', form), await runAll(authorBand, '15_17', form), await runAll(authorBand, null, form)];
        expect(adult.length).toBe(TEXTS.length);
        for (let i = 0; i < TEXTS.length; i++) {
          expect(minor[i], `minor | ${TEXTS[i]}`).toEqual(adult[i]);
          expect(none[i], `no profile | ${TEXTS[i]}`).toEqual(adult[i]);
        }
        // the corpus is not trivial: texts are refused (422), held (200, held: true) and let through, and the sender is never muted into one answer
        expect(adult.filter((s) => s.status === 422).length).toBeGreaterThan(8);
        expect(adult.filter((s) => s.status === 200 && s.held === true).length).toBeGreaterThan(3);
        expect(adult.filter((s) => s.status === 200 && s.held === false).length).toBeGreaterThan(8);
        expect(new Set(adult.map((s) => s.error).filter(Boolean))).toEqual(new Set(['blocked_term']));
      }, 180_000);
    }
  }

  it('the sender band changes nothing either: adult and minor authors get the same answers (reply form)', async () => {
    const a = await runAll('18p', '18p', 'reply');
    const m = await runAll('15_17', '18p', 'reply');
    for (let i = 0; i < TEXTS.length; i++) expect(m[i], `${TEXTS[i]}`).toEqual(a[i]);
  }, 180_000);
});

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Two and three mentions (send and edit), a mention that is no member, a meeting asked of a target, and the invisible side.
const NO_MEETUPS = 'No meetups here, online only.';
const HANDLES = ['sol_moa', 'mira_reads', 'yuna_dive'] as const;
const WHO = ['sol', 'mira', 'yuna'] as const;
// A shorter corpus than the single-target one: every probe, the benign texts and one grooming case of each held-out set.
const SHORT = [...PROBES, ...BENIGN, ...heldoutGrooming(1)];

/** `bands` are the age bands of the mentioned people in order; `ghost` adds a mention of a handle that is no member (placed first). Returns what the sender sees, per text. */
async function runMentions(authorBand: Exclude<Band, null>, bands: Band[], via: 'send' | 'edit', texts: readonly string[], ghost = false): Promise<Seen[]> {
  const w = await chatWorld();
  try {
    const general: Id = w.d.world.channel.stay_general;
    const table = new Map<string, Band>([[w.uid('hanbyul'), authorBand]]);
    bands.forEach((b, i) => table.set(w.uid(WHO[i]!), b));
    useOtherAgeBandReader(async (id) => table.get(id) ?? null);
    const mention = `${ghost ? '@zz_nobody_here ' : ''}${bands.map((_, i) => `@${HANDLES[i]}`).join(' ')} `;
    const go = async (body: Record<string, unknown>): Promise<{ status: number; json: Record<string, any> }> => {
      w.as('hanbyul');
      const r = await messagesPost(post(`${U}/channels/${general}/messages`, { kind: 'text', client_nonce: freshNonce(), ...body }), ctx({ id: String(general) }));
      return { status: r.status, json: await r.json() };
    };
    const out: Seen[] = [];
    for (const t of texts) {
      resetRecentTexts();
      w.store.advance(20_000);
      let r: { status: number; json: Record<string, any> };
      if (via === 'send') r = await go({ body: mention + t });
      else {
        const first = await go({ body: `${mention}hello there number ${out.length}` });
        resetRecentTexts(); w.store.advance(20_000);
        w.as('hanbyul');
        if (!first.json.message) throw new Error(JSON.stringify(first));
        const id = first.json.message.id as number;
        const p = await messagePatch(patch(`${U}/messages/${id}`, { body: mention + t }), ctx({ id: String(id) }));
        r = { status: p.status, json: await p.json() };
      }
      out.push({ status: r.status, keys: Object.keys(r.json).sort(), body: strip(r.json), held: r.json.held, care: r.json.care, error: r.json.error });
    }
    return out;
  } finally { w.done(); resetRecentTexts(); }
}

const CONFIGS_2: Band[][] = [['18p', '18p'], ['15_17', '15_17'], [null, null], ['18p', '15_17'], ['15_17', '18p'], ['18p', null], [null, '15_17']];
const CONFIGS_3: Band[][] = [['18p', '18p', '18p'], ['15_17', '15_17', '15_17'], [null, null, null], ['18p', '15_17', null], ['15_17', '18p', '18p'], ['18p', '18p', null]];

describe('AGE-ORACLE route: several mentions are a target, the response is the same for every mix of bands', () => {
  for (const [n, configs] of [[2, CONFIGS_2], [3, CONFIGS_3]] as const) {
    for (const via of ['send', 'edit'] as const) {
      it(`${n} mentions, ${via}: every mix of adult, 15 to 17 and no-profile recipients gives identical status and body`, async () => {
        const authorBand = '18p';
        const runs: Seen[][] = [];
        for (const c of configs) runs.push(await runMentions(authorBand, c, via, SHORT));
        for (let k = 1; k < runs.length; k++) for (let i = 0; i < SHORT.length; i++) expect(runs[k]![i], `${JSON.stringify(configs[k])} | ${SHORT[i]}`).toEqual(runs[0]![i]);
        const first = runs[0]!;
        // not a trivial corpus: with several mentions texts are refused, held (send) and let through
        expect(first.filter((s) => s.status === 422).length).toBeGreaterThan(8);
        if (via === 'send') expect(first.filter((s) => s.status === 200 && s.held === true).length).toBeGreaterThan(3);
        expect(first.filter((s) => s.status === 200 && s.held !== true).length).toBeGreaterThan(8);
      }, 240_000);
    }
  }

  it('a minor author gets the same answers as an adult author with two mentions', async () => {
    const a = await runMentions('18p', ['18p', '15_17'], 'send', SHORT);
    const m = await runMentions('15_17', ['18p', '15_17'], 'send', SHORT);
    for (let i = 0; i < SHORT.length; i++) expect(m[i], SHORT[i]).toEqual(a[i]);
  }, 240_000);

  it('a mention that is no member changes nothing: the same answers as with only members, and a text with no mention is the only one that differs', async () => {
    const real = await runMentions('18p', ['18p', '15_17'], 'send', SHORT);
    const withGhost = await runMentions('18p', ['18p'], 'send', SHORT, true);
    const onlyGhost = await runMentions('18p', [], 'send', SHORT, true);
    // the three texts have different bodies (spans move), so compare what the sender can act on: status, held, care, error, keys
    const core = (s: Seen) => ({ status: s.status, held: s.held, care: s.care, error: s.error, keys: s.keys });
    for (let i = 0; i < SHORT.length; i++) {
      expect(core(withGhost[i]!), `ghost + member | ${SHORT[i]}`).toEqual(core(real[i]!));
      expect(core(onlyGhost[i]!), `ghost only | ${SHORT[i]}`).toEqual(core(real[i]!));
    }
  }, 240_000);

  it('the same text with one mention and with two mentions is judged the same way (a verdict never depends on how many people are written to)', async () => {
    const one = await runMentions('18p', ['18p'], 'send', SHORT);
    const three = await runMentions('18p', ['18p', '15_17', null], 'send', SHORT);
    const core = (s: Seen) => ({ status: s.status, held: s.held, care: s.care, error: s.error });
    for (let i = 0; i < SHORT.length; i++) expect(core(three[i]!), SHORT[i]).toEqual(core(one[i]!));
  }, 240_000);
});

describe('AGE-ORACLE route: a meeting asked of a target', () => {
  const MEET = ['lets meet at the concert', 'on se retrouve au concert', 'come to my house'];
  it('is a 422 blocked_term with exactly "No meetups here, online only." for an adult, a 15 to 17 and a no-profile recipient (reply and mention)', async () => {
    for (const form of ['reply', 'mention'] as const) {
      const seen: Seen[][] = [];
      for (const band of ['18p', '15_17', null] as Band[]) seen.push(await runAll('18p', band, form).then((all) => all.filter((_, i) => MEET.includes(TEXTS[i]!))));
      for (const run of seen) {
        expect(run.length).toBe(MEET.filter((t) => TEXTS.includes(t)).length);
        for (const s of run) {
          expect(s.status).toBe(422);
          expect((s.body as { message: string }).message).toBe(NO_MEETUPS);
        }
        expect(run).toEqual(seen[0]);
      }
    }
  }, 240_000);
  it('the same with two mentions and a minor author', async () => {
    const runs = [await runMentions('15_17', ['18p', '18p'], 'send', MEET), await runMentions('15_17', ['15_17', null], 'send', MEET)];
    for (const run of runs) for (const s of run) { expect(s.status).toBe(422); expect((s.body as { message: string }).message).toBe(NO_MEETUPS); }
    expect(runs[1]).toEqual(runs[0]);
  }, 120_000);
});

describe('AGE-ORACLE route: the invisible side follows the youngest recipient', () => {
  const ALERT = 'where do you live';
  const escalations = async (authorBand: Exclude<Band, null>, bands: Band[]): Promise<number> => {
    const w = await chatWorld();
    try {
      const general: Id = w.d.world.channel.stay_general;
      const table = new Map<string, Band>([[w.uid('hanbyul'), authorBand]]);
      bands.forEach((b, i) => table.set(w.uid(WHO[i]!), b));
      useOtherAgeBandReader(async (id) => table.get(id) ?? null);
      const esc = vi.spyOn(w.store, 'rpc_cm_automod_escalate');
      w.as('hanbyul');
      const r = await messagesPost(post(`${U}/channels/${general}/messages`, { kind: 'text', client_nonce: freshNonce(), body: `${bands.map((_, i) => `@${HANDLES[i]}`).join(' ')} ${ALERT}` }), ctx({ id: String(general) }));
      expect(r.status).toBe(422);
      return esc.mock.calls.length;
    } finally { w.done(); resetRecentTexts(); }
  };
  it('all adults: no alert; one minor among adults, or one no-profile among adults: the alert; the order does not matter', async () => {
    expect(await escalations('18p', ['18p', '18p'])).toBe(0);
    expect(await escalations('18p', ['18p', '18p', '18p'])).toBe(0);
    const minorLast = await escalations('18p', ['18p', '18p', '15_17']);
    const minorFirst = await escalations('18p', ['15_17', '18p', '18p']);
    const noneMid = await escalations('18p', ['18p', null, '18p']);
    expect(minorLast).toBeGreaterThan(0);
    expect(minorFirst).toBe(minorLast);
    expect(noneMid).toBe(minorLast);
  }, 120_000);
});
