// INSTA-1 lane D: the built-in checks of the publisher, the wiring module and the source gates of the lane. Invented data.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { tokenAge, tokenAlertCode } from '../alerts/alerts';
import { checkCaps } from './caps';
import { allOf, builtInProblem, builtInRightsGate, captionProblem, finalCaption, jpegProblem, slideCountProblem } from './guard';
import { BIRTHDAY, DEBATE } from '../compose/fixtures';
import { birthdayGate, laneBGate, mediaHost, rightsGate, slideRenderer, storedAssetGate } from './wire';
import { DEFAULT_SETTINGS, fakeJpeg, makeClock, seedPost, testDb } from './testkit';

import type { InstaPostRow } from '../rows';

const post = (over: Partial<InstaPostRow> = {}): InstaPostRow => seedPost(testDb(), over);
const credit = { assetId: 4, kind: 'commons', author: 'Invented Author', licence: 'cc_by', sourceUrl: 'https://commons.invalid/x', creditLine: 'Photo: Invented Author, CC BY' };

describe('finalCaption and captionProblem', () => {
  it('adds the hashtags that are not already in the caption, on their own paragraph; a Story has no caption', () => {
    expect(finalCaption({ caption: 'Hi #kpop', hashtags: ['kpop', '#quiz'], format: 'single' })).toBe('Hi #kpop\n\n#quiz');
    expect(finalCaption({ caption: 'Hi', hashtags: [], format: 'single' })).toBe('Hi');
    expect(finalCaption({ caption: 'Hi', hashtags: ['x'], format: 'story' })).toBe('');
  });
  it('refuses an empty feed caption, 2,201 characters, dashes, ellipsis, emoji, a mention and a sixth hashtag', () => {
    const f = (caption: string, hashtags: string[] = []) => captionProblem({ caption, hashtags, format: 'single' });
    expect(f('')).toBe('caption_empty');
    expect(f('a'.repeat(2200))).toBeNull();
    expect(f('a'.repeat(2201))).toBe('caption_too_long');
    expect(f('a \u2014 b')).toBe('caption_dash_or_ellipsis');
    expect(f('a \u2013 b')).toBe('caption_dash_or_ellipsis');
    expect(f('wait\u2026')).toBe('caption_dash_or_ellipsis');
    expect(f('wait...')).toBe('caption_dash_or_ellipsis');
    expect(f('fun \u{1F389}')).toBe('caption_emoji');
    expect(f('hey @someone')).toBe('caption_mention');
    expect(f('x #a #b #c #d #e')).toBeNull();
    expect(f('x #a #b #c #d #e', ['f'])).toBe('caption_hashtags');
  });
});

describe('built-in rights checks over the stored row', () => {
  it('passes a plain quiz', () => { expect(builtInProblem(post())).toBeNull(); });
  it('refuses a payload that is not the post type', () => { expect(builtInProblem(post({ payload: { type: 'debate' } as never }))).toBe('payload_type'); });
  it('refuses a birthday payload that holds a year', () => {
    const p = { type: 'birthday', idolId: 1, idolName: 'X', groupSlug: 'g', groupName: 'G', month: 3, day: 9, photo: null, hubPath: 'p', placement: 'story', birthYear: 1999 };
    expect(builtInProblem(post({ post_type: 'birthday', payload: p as never }))).toBe('birthday_not_clean');
    expect(builtInProblem(post({ post_type: 'birthday', payload: (() => { const { birthYear: _y, ...rest } = p; return rest; })() as never }))).toBeNull();
  });
  it('refuses any image URL hidden in a payload (a cover, a logo, a still)', () => {
    expect(builtInProblem(post({ payload: { type: 'quiz', cover: 'https://cdn.invalid/creator/cover.jpg' } as never }))).toBe('payload_image_url');
    expect(builtInProblem(post({ payload: { type: 'quiz', deep: { a: ['https://x.invalid/logo.PNG?v=2'] } } as never }))).toBe('payload_image_url');
  });
  it('image credits: kind, licence, author, and the credit line in the caption for BY and BY-SA', () => {
    const art = (c: Record<string, unknown>, caption = 'Story Photo: Invented Author, CC BY') => builtInProblem(post({ post_type: 'article', caption, payload: { type: 'article', image: { ...credit, ...c } } as never }));
    expect(art({})).toBeNull();
    expect(art({ kind: 'logo' })).toBe('image_source_not_allowed');
    expect(art({ licence: 'cc_by_nc' })).toBe('image_licence');
    expect(art({ kind: 'owner_upload', licence: 'cc_by' })).toBe('image_licence');
    expect(art({ author: ' ' })).toBe('image_author');
    expect(art({}, 'Story without the credit')).toBe('image_credit_not_in_caption');
    expect(art({ kind: 'owner_upload', licence: 'owner', creditLine: '' }, 'Story')).toBeNull();
  });
  it('allOf stops at the first refusal', async () => {
    const no = { check: async () => ({ ok: false as const, reason: 'b' }) };
    const yes = { check: async () => ({ ok: true as const }) };
    expect(await allOf(builtInRightsGate, yes, no).check(post())).toEqual({ ok: false, reason: 'b' });
    expect(await allOf(builtInRightsGate, yes).check(post())).toEqual({ ok: true });
  });
});

describe('slides', () => {
  it('a JPEG has its magic number and at most 8 MB', () => {
    expect(jpegProblem(fakeJpeg())).toBeNull();
    expect(jpegProblem(Buffer.alloc(500, 1))).toBe('jpeg_not_jpeg');
    expect(jpegProblem(Buffer.alloc(10))).toBe('jpeg_too_small');
  });
  it('a carousel takes 2 to 10 slides, any other format exactly one', () => {
    expect(slideCountProblem('carousel', 1)).toBe('carousel_size');
    expect(slideCountProblem('carousel', 2)).toBeNull();
    expect(slideCountProblem('carousel', 10)).toBeNull();
    expect(slideCountProblem('carousel', 11)).toBe('carousel_size');
    expect(slideCountProblem('single', 1)).toBeNull();
    expect(slideCountProblem('story', 2)).toBe('slide_count');
  });
});

describe('caps over the database', () => {
  it('counts only API posts of the lane in the UTC day', async () => {
    const db = testDb({}, makeClock('2026-12-14T20:00:00.000Z'));
    seedPost(db, { status: 'published', published_via: 'hand' as never, published_at: '2026-12-14T08:00:00.000Z' });
    seedPost(db, { status: 'published', published_via: 'api', published_at: '2026-12-13T23:00:00.000Z' });
    seedPost(db, { status: 'published', published_via: 'api', published_at: '2026-12-14T08:00:00.000Z' });
    expect(await checkCaps(db.client, 'feed', DEFAULT_SETTINGS.caps, db.clock.now())).toMatchObject({ ok: true, publishedToday: 1 });
    seedPost(db, { status: 'published', published_via: 'api', published_at: '2026-12-14T12:00:00.000Z' });
    expect(await checkCaps(db.client, 'feed', DEFAULT_SETTINGS.caps, db.clock.now())).toMatchObject({ ok: false, reason: 'day_cap' });
  });
});

describe('token age and alerts', () => {
  const day = (s: string) => new Date(`${s}T12:00:00Z`);
  it('J+N over 60, an alert from day 45, red from 52, expired at 60', () => {
    expect(tokenAge('2026-12-01', day('2026-12-15')).level).toBe('ok');
    expect(tokenAge('2026-12-01', day('2027-01-14'))).toMatchObject({ days: 44, level: 'ok' });
    expect(tokenAge('2026-12-01', day('2027-01-15'))).toMatchObject({ days: 45, daysLeft: 15, level: 'warn' });
    expect(tokenAge('2026-12-01', day('2027-01-22')).level).toBe('red');
    expect(tokenAge('2026-12-01', day('2027-01-30')).level).toBe('expired');
    expect(tokenAge(null, day('2027-01-30')).level).toBe('unknown');
    expect(tokenAge('not a date', day('2027-01-30')).level).toBe('unknown');
  });
  it('the alert codes, and a failed account read is an alert at any age', () => {
    expect(tokenAlertCode(tokenAge('2026-12-01', day('2026-12-05')), true)).toBeNull();
    expect(tokenAlertCode(tokenAge('2026-12-01', day('2027-01-15')), true)).toBe('token_age_45');
    expect(tokenAlertCode(tokenAge('2026-12-01', day('2027-01-23')), true)).toBe('token_age_52');
    expect(tokenAlertCode(tokenAge('2026-12-01', day('2027-02-10')), true)).toBe('token_expired');
    expect(tokenAlertCode(tokenAge('2026-12-01', day('2026-12-05')), false)).toBe('token_check_failed');
    expect(tokenAlertCode(tokenAge(null, day('2026-12-05')), true)).toBe('token_date_missing');
  });
});

describe('wire.ts', () => {
  it('the renderer is wired to lane C compose and lane B templates: a real 1080x1920 JPEG for a debate Story, no placeholder', async () => {
    const [jpeg] = await slideRenderer(testDb().client).jpegs(post({ post_type: 'debate', format: 'story', payload: DEBATE as never }));
    expect(jpegProblem(jpeg as Buffer)).toBeNull();
    expect(await sharp(jpeg).metadata()).toMatchObject({ format: 'jpeg', width: 1080, height: 1920 });
  }, 60000);

  it('a birthday card posted as a Story is framed on 1080x1920 (the validated 1080x1350 card is never redrawn); as a feed post it stays 1080x1350', async () => {
    const r = slideRenderer(testDb().client);
    const story = await r.jpegs(post({ post_type: 'birthday', format: 'story', payload: BIRTHDAY as never }));
    expect(await sharp(story[0]).metadata()).toMatchObject({ width: 1080, height: 1920 });
    const feed = await r.jpegs(post({ post_type: 'birthday', format: 'single', payload: { ...BIRTHDAY, placement: 'feed' } as never }));
    expect(await sharp(feed[0]).metadata()).toMatchObject({ width: 1080, height: 1350 });
  }, 60000);

  it('the renderer refuses what lane B refuses: a Kpopdle day of a minor or of an unknown age draws nothing', async () => {
    const dle = { type: 'kpopdle', gameNo: 1, hints: { generation: '4th gen', debutYear: 2022, agency: 'A', position: 'B', groupSize: 5 }, story: null, playUrl: 'bunnyverse.org/kpopdle' };
    const r = slideRenderer(testDb().client);
    await expect(r.jpegs(post({ post_type: 'kpopdle', format: 'single', payload: { ...dle, idolIsMinor: true } as never }))).rejects.toThrow();
    await expect(r.jpegs(post({ post_type: 'kpopdle', format: 'single', payload: { ...dle, idolIsMinor: null } as never }))).rejects.toThrow();
    await expect(r.jpegs(post({ post_type: 'kpopdle', format: 'single', payload: dle as never }))).rejects.toThrow();
  });

  it('lane B guard chained in the gate: a forbidden field in the payload, or an asset lane B refuses, stops the post', async () => {
    const art = (extra: Record<string, unknown> = {}) => post({ post_type: 'article', payload: { type: 'article', image: credit, ...extra } as never });
    const asset = { id: 4, kind: 'commons', verified: true, subject_adult: true, author: 'Invented Author', licence: 'cc_by', source_url: 'https://commons.invalid/x', commons_title: 'File:Invented.jpg', file_path: 'a/4.jpg' };
    const gate = (a: Record<string, unknown> | null, p = art()) => laneBGate(testDb({ insta_assets: a ? [a] : [] }).client).check(p);
    expect(await gate(asset)).toEqual({ ok: true });
    expect(await gate(asset, art({ birthYear: 1999 }))).toEqual({ ok: false, reason: 'forbidden_field' });
    expect(await gate({ ...asset, licence: 'owner' })).toMatchObject({ ok: false });
    expect(await gate({ ...asset, commons_title: 'public/idols/x.jpg' })).toMatchObject({ ok: false });
    expect(await gate(null)).toEqual({ ok: false, reason: 'asset_not_verified' });
    expect(await gate(asset, post())).toEqual({ ok: true });
    // and the complete chain keeps it: rightsGate() carries lane B's guard, so the same refusal comes out of it.
    const chain = rightsGate(testDb({ insta_assets: [asset] }).client);
    expect(await chain.check(art({ born: '1999' }))).toMatchObject({ ok: false });
  });

  it('the media host stores in the private bucket and signs a 2 hour URL', async () => {
    const calls: unknown[] = [];
    const db = { storage: { from: (b: string) => ({
      upload: async (p: string, _buf: Buffer, o: unknown) => { calls.push(['upload', b, p, o]); return { error: null }; },
      createSignedUrl: async (p: string, s: number) => { calls.push(['sign', b, p, s]); return { data: { signedUrl: `https://s.invalid/${p}` }, error: null }; },
    }) } } as never;
    const h = mediaHost(db);
    await h.put('m/1/1.jpg', fakeJpeg());
    expect(await h.signedUrl('m/1/1.jpg')).toBe('https://s.invalid/m/1/1.jpg');
    expect(calls[0]).toEqual(['upload', 'insta-media', 'm/1/1.jpg', { contentType: 'image/jpeg', upsert: true }]);
    expect(calls[1]).toEqual(['sign', 'insta-media', 'm/1/1.jpg', 7200]);
  });

  it('the stored asset gate: the asset must be verified, an adult for Commons, and match the credit', async () => {
    const asset = { id: 4, kind: 'commons', verified: true, subject_adult: true, author: 'Invented Author', licence: 'cc_by' };
    const art = post({ post_type: 'article', payload: { type: 'article', image: credit } as never });
    const gate = (a: Record<string, unknown> | null) => storedAssetGate(testDb({ insta_assets: a ? [a] : [] }).client).check(art);
    expect(await gate(asset)).toEqual({ ok: true });
    expect(await gate({ ...asset, verified: false })).toEqual({ ok: false, reason: 'asset_not_verified' });
    expect(await gate({ ...asset, subject_adult: false })).toEqual({ ok: false, reason: 'asset_subject_not_adult' });
    expect(await gate({ ...asset, author: 'Someone Else' })).toEqual({ ok: false, reason: 'asset_mismatch' });
    expect(await gate(null)).toEqual({ ok: false, reason: 'asset_not_verified' });
    expect(await storedAssetGate(testDb().client).check(post())).toEqual({ ok: true });
  });

  it('the birthday gate re-checks the usable list on the day, and fails closed', async () => {
    const b = post({ post_type: 'birthday', payload: { type: 'birthday', idolId: 7, month: 12, day: 14 } as never });
    const clock = makeClock('2026-12-14T08:00:00.000Z');
    const withRpc = (rows: unknown[] | null) => { const db = testDb({}, clock); db.rpcResult.idol_birthdays_upcoming = () => rows; return birthdayGate(db.client, clock.now).check(b); };
    expect(await withRpc([{ idol_id: 7, month: 12, day: 14, on_date: '2026-12-14' }])).toEqual({ ok: true });
    expect(await withRpc([])).toEqual({ ok: false, reason: 'birthday_not_usable' });
    expect(await withRpc([{ idol_id: 8, month: 12, day: 14 }])).toEqual({ ok: false, reason: 'birthday_not_usable' });
    expect(await birthdayGate(testDb().client, clock.now).check(post())).toEqual({ ok: true });
  });
});

// ---------- source gates (the greps of I3 8.2, as tests) ----------

const SRC = fileURLToPath(new URL('../../../', import.meta.url));
function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e)) out.push(p);
  }
  return out;
}
const laneD = [
  ...walk(join(SRC, 'lib/insta/meta')), ...walk(join(SRC, 'lib/insta/publish')), ...walk(join(SRC, 'lib/insta/schedule')), ...walk(join(SRC, 'lib/insta/insights')),
  ...walk(join(SRC, 'lib/insta/alerts')), join(SRC, 'lib/insta/env.ts'),
  ...['insta-publish', 'insta-schedule', 'insta-insights'].flatMap((d) => walk(join(SRC, 'app/api/cron', d))),
];

describe('source gates of lane D', () => {
  it('only lib/insta/env.ts names the token or the account id variable (tests may stub it)', () => {
    const all = walk(SRC).filter((f) => !f.endsWith('lib/insta/env.ts') && !f.endsWith('.test.ts') && !f.endsWith('testkit.ts'));
    const hits = all.filter((f) => /INSTA_ACCESS_TOKEN|INSTA_IG_USER_ID/.test(readFileSync(f, 'utf8')));
    expect(hits.map((f) => f.replace(SRC, ''))).toEqual([]);
  });
  it('no call to comments, replies, messages, conversations, private replies, likes or follows', () => {
    const bad = /\/(comments|replies|messages|conversations)\b|private_replies|\/likes\b|\/follows\b/;
    const hits = laneD.filter((f) => !f.endsWith('.test.ts') && bad.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
  it('no access_token pair in a URL, a log or a store write', () => {
    const hits = laneD.filter((f) => /access_token=|access_token:/.test(readFileSync(f, 'utf8')) && !f.endsWith('.test.ts'));
    expect(hits).toEqual([]);
  });
  it('no em dash, en dash, ellipsis or emoji in the lane D sources', () => {
    const bad = /[\u2014\u2013\u2026\u{1F300}-\u{1FAFF}\u2705\u274C]/u;
    // the guard and its tests spell the characters with escapes; the sources hold none
    expect(laneD.filter((f) => bad.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
  it('the cover or logo of a card is never read by the publisher side', () => {
    expect(laneD.filter((f) => !f.endsWith('.test.ts') && /cover_image_url|public\/idols|\blogo\b/i.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
