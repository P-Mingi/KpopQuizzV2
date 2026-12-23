// AGE-ORACLE, route level: what the sender of a public chat text sees (HTTP status, every key and value of the body) never depends on the age band of
// the person the text is written to (a reply or a single mention), nor on the band of the sender. The same texts go to an adult, a 15 to 17 year old
// and a person with no profile, in a fresh world each, for an adult author and for a minor author, as a reply and as a mention.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useOtherAgeBandReader } from './age-other';
import { chatWorld, ctx, freshNonce, post } from './chat-test-support';
import { messagesPost } from './chat-handlers';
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
