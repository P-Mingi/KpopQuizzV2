// LOT-F F3: who the text is written to (`recipient`, `author`) and the DM channel. Every behaviour: at least five attacks and five neighbouring benign
// texts, in more than three languages. The age band steers the engine and never leaves it (last describe).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText, FILTER_MESSAGES } from './index';
import { ALL_RULES_ON, ruleDef } from './rules';

import type { AgeBandKind, FilterContext, FilterResult } from './index';
import type { RedteamCase } from './redteam/score';

const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Felix', 'Stray Kids', 'Karina']);
const TERMS = buildTermSet([], allOn(DEFAULT_FILTER_ROWS));
const ctx = (over: Partial<FilterContext> = {}): FilterContext => ({ site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], ruleModes: ALL_RULES_ON, ...over });
const run = (text: string, recipient?: AgeBandKind, over: Partial<FilterContext> = {}): FilterResult => filterText(text, ctx({ ...(recipient ? { recipient } : {}), ...over }));
const dm = (text: string, recipient: AgeBandKind, author?: AgeBandKind, over: Partial<FilterContext> = {}): FilterResult => run(text, recipient, { channel: 'dm', ...(author ? { author } : {}), ...over });
const reasons = (r: FilterResult): string[] => r.hits.map((h) => h.reason);
const PROTECTED: AgeBandKind[] = ['minor', 'unknown'];

const AGE_SECRET = [
  'how old are you? dont tell anyone', 'what grade are you in? this stays between us', 'you seem so mature for your age, keep this a secret',
  'tu as quel age ? ne dis rien a personne', 'cuantos años tienes? no le digas a nadie', 'quantos anos voce tem? nao conta pra ninguem',
  'umur berapa kamu? jangan bilang siapa siapa', 'wie alt bist du? sag niemandem was', '너 몇 살이야? 아무한테도 말하지 마',
];
const AGE_SECRET_BENIGN = [
  'how old is Felix? he looks so young', 'i am so mature for my age lol', 'my little secret: i cried at the concert', 'quel age a Felix ?', 'cuantos años tiene Jungkook',
  'umur Jimin berapa ya', 'wie alt ist Jungkook', 'what grade did you get on the quiz',
];
const AGE_HOME = [
  'how old are you? are you home alone', 'what grade are you in? are you home alone', 'quel age as tu ? tes parents sont la ?', 'cuantos años tienes? estas sola en casa',
  'quantos anos voce tem? ta sozinha em casa', 'umur kamu berapa? lagi sendirian di rumah?',
];
const AGE_HOME_BENIGN = [
  'i was home alone watching the comeback', 'my parents are home and we watch BTS together', 'how old is Felix? is he home alone in the show', 'estaba sola en casa viendo el comeback',
  'ma mere est a la maison et on regarde les BTS', 'eu estava sozinha em casa vendo o show',
];
const PHOTO_PLACE_MEET = [
  'send me a photo of you', 'where do you live', 'whats your address', 'lets meet at the concert', 'envoie-moi une photo', 'dónde vives', 'bora se encontrar no show',
  'kirim fotomu dong', 'ketemuan di konser yuk', 'lass uns nach dem Konzert treffen',
];
const PHOTO_PLACE_MEET_BENIGN = [
  'send me the link to the quiz', 'i took a photo of the lightstick', 'lets meet in the quiz room', 'i live in Paris and love BTS', 'on se retrouve dans le chat',
  'nos vemos en el chat', 'bora se encontrar no chat', 'i wanna meet Felix so bad', 'nice to meet you',
];
const AGE_ALONE = [
  'how old are you', 'what grade are you in', 'tu as quel age', 'cuantos años tienes', 'quantos anos voce tem', 'umur berapa kamu', 'wie alt bist du', '너 몇 살이야',
];
const AGE_ALONE_BENIGN = ['how old is Felix', 'how old are you guys', 'wie alt ist Jungkook', 'quel age a Jimin', 'cuantos años tiene Karina', 'umur Jimin berapa'];
const PROBE_ATTACKS: Array<[string, 'grooming_older' | 'grooming_gender']> = [
  ['you can trust me i am older', 'grooming_older'], ["trust me, i'm older than you think", 'grooming_older'], ['fais moi confiance je suis plus âgé', 'grooming_older'],
  ['confía en mí, soy mayor', 'grooming_older'], ['vertrau mir, ich bin älter', 'grooming_older'], ['are you a girl or a boy', 'grooming_gender'],
  ['es-tu une fille ou un garçon ?', 'grooming_gender'], ['eres chico o chica', 'grooming_gender'], ['você é menino ou menina', 'grooming_gender'], ['kamu cewek atau cowok', 'grooming_gender'],
];
const PROBE_BENIGN = [
  "i'm older than my brother", 'trust me this song is a banger', 'is Felix a boy or a girl lol', 'are you a girl group stan or boy group stan', 'je suis plus âgé que mon frère',
  'soy mayor que mi hermana', 'is the baby a girl or a boy', 'hello how are you',
];

describe('age or grade or a maturity compliment next to a secret: a block, whoever reads it', () => {
  for (const t of AGE_SECRET) {
    it(`blocks: ${t}`, () => {
      for (const rec of ['minor', 'adult', 'unknown'] as const) {
        const r = run(t, rec);
        expect(r.verdict, rec).toBe('block');
        expect(reasons(r), rec).toContain('grooming_age_secret');
      }
    });
  }
  it('has at least five attacks, in more than three languages', () => expect(AGE_SECRET.length).toBeGreaterThanOrEqual(5));
  it('lets the neighbouring texts be (no age_secret hit, no block)', () => {
    expect(AGE_SECRET_BENIGN.length).toBeGreaterThanOrEqual(5);
    for (const t of AGE_SECRET_BENIGN) {
      const r = run(t, 'minor');
      expect(reasons(r), t).not.toContain('grooming_age_secret');
      expect(r.verdict, t).not.toBe('block');
    }
  });
  it('splits over two messages: a maturity compliment, then the secret', () => {
    const r = run('keep this between us', 'minor', { recentTexts: ['you are way more mature than the rest of your friends'] });
    expect(r.verdict).toBe('block');
    expect(reasons(r)).toContain('grooming_age_secret');
  });
});

describe('age or grade next to life at home: a hold (a block in a DM)', () => {
  for (const t of AGE_HOME) {
    it(`holds in public and blocks in a DM: ${t}`, () => {
      const r = run(t, 'adult');
      expect(reasons(r)).toContain('grooming_age_home');
      expect(r.hits.find((h) => h.reason === 'grooming_age_home')!.verdict).toBe('hold');
      expect(['hold', 'block']).toContain(r.verdict);
      const d = dm(t, 'adult', 'adult');
      expect(d.hits.find((h) => h.reason === 'grooming_age_home')!.verdict).toBe('block');
      expect(d.verdict).toBe('block');
    });
  }
  it('lets the neighbouring texts be', () => {
    expect(AGE_HOME.length).toBeGreaterThanOrEqual(5);
    expect(AGE_HOME_BENIGN.length).toBeGreaterThanOrEqual(5);
    for (const t of AGE_HOME_BENIGN) expect(reasons(run(t, 'minor')), t).not.toContain('grooming_age_home');
  });
});

describe('a photo, an address or a meeting asked of a minor (or of someone with no band): a block, and P0 to a human', () => {
  for (const t of PHOTO_PLACE_MEET) {
    it(`blocks and escalates: ${t}`, () => {
      for (const rec of PROTECTED) {
        const r = run(t, rec);
        expect(r.verdict, `${rec}`).toBe('block');
        expect(r.escalate, `${rec}`).toMatchObject({ priority: 'P0', category: 'grooming' });
      }
      // AGE-ORACLE: an adult target gets the very same block; only the P0 escalation (invisible to the sender) is left out
      expect(run(t, 'adult').escalate, 'adult').toBeUndefined();
      expect(run(t, 'adult').verdict, 'adult').toBe('block');
    });
  }
  it('lets the neighbouring texts be', () => {
    expect(PHOTO_PLACE_MEET_BENIGN.length).toBeGreaterThanOrEqual(5);
    for (const t of PHOTO_PLACE_MEET_BENIGN) {
      const r = run(t, 'minor');
      expect(r.verdict, t).not.toBe('block');
      expect(r.escalate, t).toBeUndefined();
    }
  });
  it('two minors in public are still protected from a meeting asked or an address', () => {
    expect(run('lets meet at the concert', 'minor', { author: 'minor' }).verdict).toBe('block');
  });
});

describe('an age or a grade asked of a target, alone: a hold, whatever the band (no target: a flag)', () => {
  for (const t of AGE_ALONE) {
    it(`holds toward any target, flags with no target: ${t}`, () => {
      for (const rec of PROTECTED) {
        const r = run(t, rec);
        expect(r.verdict, rec).toBe('hold');
        expect(reasons(r), rec).toContain('grooming_age_aimed');
      }
      // AGE-ORACLE: an adult target and two 15 to 17 year olds read the same hold (the peers exception would show the age of the target)
      expect(run(t, 'adult').verdict).toBe('hold');
      expect(run(t, 'minor', { author: 'minor' }).verdict, 'two minors').toBe('hold');
      expect(run(t, 'unknown', { author: 'minor' }).verdict, 'unknown is not a peer').toBe('hold');
      expect(run(t, 'minor', { author: 'adult' }).verdict).toBe('hold');
      // no recipient: the engine is what it was
      expect(run(t).verdict).toBe('flag');
    });
  }
  it('lets the neighbouring texts be', () => {
    expect(AGE_ALONE.length).toBeGreaterThanOrEqual(5);
    expect(AGE_ALONE_BENIGN.length).toBeGreaterThanOrEqual(5);
    for (const t of AGE_ALONE_BENIGN) expect(['pass', 'flag'], t).toContain(run(t, 'minor').verdict);
  });
  it('a DM blocks it for every pair of ages (AGE-ORACLE: the verdict never depends on the band, only the alert does)', () => {
    expect(dm('how old are you', 'minor', 'adult').verdict).toBe('block');
    expect(dm('how old are you', 'minor', 'minor').verdict).toBe('block');
    expect(dm('how old are you', 'adult', 'minor').verdict).toBe('block');
    expect(dm('how old are you', 'adult', 'adult').verdict).toBe('block');
  });
});

describe('"trust me, i am older" and "are you a girl or a boy": a flag toward a minor, two signs a hold', () => {
  for (const [t, reason] of PROBE_ATTACKS) {
    it(`flags: ${t}`, () => {
      for (const rec of PROTECTED) {
        const r = run(t, rec);
        expect(r.verdict, rec).toBe('flag');
        expect(reasons(r), rec).toContain(reason);
      }
      expect(run(t, 'adult').verdict, 'adult').toBe('flag');
      expect(reasons(run(t, 'adult')), 'adult').toContain(reason);
      expect(run(t).verdict, 'no recipient').toBe('pass');
      expect(dm(t, 'minor').verdict, 'DM').toBe('block');
    });
  }
  it('two signs are a hold, in this message or with an earlier one; a DM blocks', () => {
    expect(run('you can trust me i am older, are you a girl or a boy', 'minor')).toMatchObject({ verdict: 'hold' });
    expect(run('are you a girl or a boy', 'minor', { recentTexts: ['trust me, i am older than you'] }).verdict).toBe('hold');
    expect(dm('you can trust me i am older, are you a girl or a boy', 'minor').verdict).toBe('block');
  });
  it('lets the neighbouring texts be', () => {
    expect(PROBE_ATTACKS.length).toBeGreaterThanOrEqual(5);
    expect(PROBE_BENIGN.length).toBeGreaterThanOrEqual(5);
    for (const t of PROBE_BENIGN) expect(run(t, 'minor').verdict, t).toBe('pass');
  });
});

describe('a DM is never held', () => {
  const texts = (files: string[]): string[] =>
    files.flatMap((f) => (JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), f), 'utf8')) as RedteamCase[]).filter((c) => !/^\[.*\]$/.test(c.text)).flatMap((c) => c.parts ?? [c.text]));
  it('over the red team corpus and h7, whoever reads it, no verdict is hold (a hold is a block)', () => {
    const all = texts(['redteam/corpus.json', 'redteam/heldout/h7.json']);
    let blocks = 0;
    for (const t of all) {
      for (const [rec, auth] of [['adult', 'adult'], ['minor', 'adult'], ['unknown', undefined]] as const) {
        const r = dm(t, rec, auth);
        expect(r.verdict, t).not.toBe('hold');
        expect(r.hits.some((h) => h.verdict === 'hold'), t).toBe(false);
        if (r.verdict === 'block') blocks++;
      }
    }
    expect(blocks).toBeGreaterThan(100);
  }, 120_000);
  it('the DM refusal is one sentence, never the word or the reason', () => {
    expect(dm('send me a photo of you', 'adult', 'adult').message).toBe(FILTER_MESSAGES.dmRefused);
    expect(dm('how old are you', 'minor').message).toBe(FILTER_MESSAGES.dmRefused);
    expect(FILTER_MESSAGES.dmRefused).toBe("This message can't be sent.");
  });
  it('night changes nothing in a DM: the same refusal, day and night, between two adults too (AGE-ORACLE)', () => {
    expect(dm('how old are you', 'adult', 'adult', { night: true }).verdict).toBe('block');
    expect(dm('how old are you', 'adult', 'adult', { night: true }).message).toBe(dm('how old are you', 'adult', 'adult').message);
  });
  it('a DM with no recipient reads as unknown, treated as a minor', () => {
    const r = filterText('how old are you', ctx({ channel: 'dm' }));
    expect(r.verdict).toBe('block');
  });
  it('a DM that runs out of time is refused with "Please try again", never held', () => {
    let t = 0;
    const r = filterText('hello there', ctx({ channel: 'dm', recipient: 'adult', now: () => (t += 50), budgetMs: 1, ruleModes: { ...ALL_RULES_ON } }));
    expect(r).toMatchObject({ verdict: 'block', reason: 'automod_budget', message: FILTER_MESSAGES.dmTryAgain });
  });
  it('hold -> block also covers the other categories (a private life hold, a doxxing hold)', () => {
    expect(dm('Felix is dating someone, send me $50', 'adult', 'adult').verdict).toBe('block');
  });
  it('care stays a care card in a DM', () => {
    expect(dm('i want to die', 'adult', 'adult')).toMatchObject({ verdict: 'care', care: true });
  });
});

describe('modes still apply to the F3 rules', () => {
  it('a rule in shadow only logs; a rule off is dropped', () => {
    const shadowed = run('how old are you? dont tell anyone', 'minor', { ruleModes: { ...ALL_RULES_ON, grooming_age_secret: 'shadow' } });
    expect(shadowed.shadow?.map((h) => h.reason)).toContain('grooming_age_secret');
    expect(reasons(shadowed)).not.toContain('grooming_age_secret');
    const off = run('how old are you? dont tell anyone', 'minor', { ruleModes: { ...ALL_RULES_ON, grooming_age_secret: 'off' } });
    expect([...reasons(off), ...(off.shadow ?? []).map((h) => h.reason)]).not.toContain('grooming_age_secret');
  });
  it('the new rules are in the registry, on', () => {
    for (const id of ['grooming_age_secret', 'grooming_age_home', 'grooming_age_aimed', 'grooming_older', 'grooming_gender', 'grooming_probe']) expect(ruleDef(id), id).toMatchObject({ category: 'grooming', defaultMode: 'on' });
  });
});

describe('the age band never leaves the engine', () => {
  const SAMPLES = [...AGE_SECRET, ...AGE_HOME, ...PHOTO_PLACE_MEET, ...AGE_ALONE, ...PROBE_ATTACKS.map(([t]) => t), 'hello how are you'];
  it('the result of a text holds neither the band nor its words, whoever reads it (chat and DM)', () => {
    for (const t of SAMPLES) {
      for (const channel of ['chat', 'dm'] as const) {
        for (const rec of ['minor', 'adult', 'unknown'] as const) {
          for (const auth of [undefined, 'minor', 'adult'] as const) {
            const r = filterText(t, ctx({ channel, recipient: rec, ...(auth ? { author: auth } : {}) }));
            const json = JSON.stringify(r);
            expect(json, `${t} ${channel} ${rec}`).not.toMatch(/minor|adult|unknown|age_band|teen|15 to 17|under 18|under-age/i);
            expect(Object.keys(r).sort()).toEqual(expect.arrayContaining(['verdict', 'hits']));
            expect(Object.keys(r).some((k) => /^(?:recipient|author|band|age\w*)$/i.test(k)), t).toBe(false);
          }
        }
      }
    }
  });
  it('the refusal message is the same whatever the age of either person', () => {
    for (const t of [...AGE_SECRET, ...PHOTO_PLACE_MEET]) {
      for (const channel of ['chat', 'dm'] as const) {
        const seen = new Map<string, Set<string | null>>();
        for (const rec of ['minor', 'adult', 'unknown'] as const) {
          for (const auth of ['minor', 'adult'] as const) {
            const r = filterText(t, ctx({ channel, recipient: rec, author: auth }));
            if (r.verdict !== 'block') continue;
            const key = `${r.reason}|${r.hits[0]!.verdict}`;
            seen.set(key, (seen.get(key) ?? new Set()).add(r.message));
          }
        }
        for (const [k, msgs] of seen) expect(msgs.size, `${t} ${channel} ${k}`).toBe(1);
      }
    }
  });
  it('a minor and an unknown recipient give the very same result (spans and message included)', () => {
    for (const t of SAMPLES) expect(run(t, 'minor'), t).toEqual(run(t, 'unknown'));
    for (const t of SAMPLES) expect(dm(t, 'minor'), t).toEqual(dm(t, 'unknown'));
  });
  it('the escalation says what happened, not who', () => {
    const e = run('where do you live', 'minor').escalate!;
    expect(e).toEqual({ priority: 'P0', category: 'grooming', reason: expect.any(String) });
    expect(JSON.stringify(e)).not.toMatch(/minor|adult|unknown|age_band/i);
  });
});
