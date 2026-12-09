// Tests of candidates-core.mts and of the lane F data files. Run from apps/quiz:
//   ../../node_modules/.bin/tsx --test scripts/cards/upgrade-1/candidates-core.test.mts
// (vitest only reads src/**; the .mts name keeps this file out of every *.test.ts glob.) No network.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import type { CommonsInfo } from '../../../src/lib/cards/photo-checks';
import { adultProofDay, classifyFile, heldOf, publicJson, readDate, rosterOf, settleMember, TARGET_GROUPS, type ClassifyCtx, type Member, type RepoData } from './candidates-core.mts';
import { OUT, loadRepoData } from './harvest-candidates.mts';

const info = (o: Partial<CommonsInfo> = {}): CommonsInfo => ({
  title: 'File:A.jpg', missing: false, url: 'https://upload.wikimedia.org/a.jpg', width: 2000, height: 3000, sha1: 'aa', mime: 'image/jpeg',
  artist: '<a href="//commons.wikimedia.org/wiki/User:X">Someone</a>', artistUrl: null, licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  dateOriginal: '2025-06-26 19:22:10', categories: [], templates: [], ...o,
});
const member = (o: Partial<Member> = {}): Member => ({ slug: 'x-g', name: 'X', group: 'twice', groupName: 'TWICE', qid: 'Q1', adult: true, proofDay: '2024-01-01', ...o });
const ctx = (o: Partial<ClassifyCtx> = {}): ClassifyCtx => ({ member: member(), today: '2026-12-09', held: { live: 1, pending: 0, pages: new Set(), sha1: new Set() }, listedUnder: new Map(), ...o });

describe('adultProofDay', () => {
  it('counts the member\'s own photos that passed the age rule, never a photo of the group (it proves the lineup of its day, not a later member)', () => {
    const photo = (date: string, ok = true, status = 'live') => ({ page: `File:${date}.jpg`, date, status, age: { ok } });
    const data = {
      subjects: [], lot8: [],
      lot3: [{ slug: 'g', kind: 'group', photos: [photo('2019-05-01')] }, { slug: 'm-g', kind: 'idol', photos: [photo('2023-03-01'), photo('2022-01-01', false)] }],
      lot6: [{ slug: 'm-g', kind: 'idol', photos: [photo('2022-06-01', true, 'pending'), photo('2023-01-15')] }],
    } as unknown as RepoData;
    assert.equal(adultProofDay(data, 'm-g'), '2023-01-15');
    assert.equal(adultProofDay(data, 'nobody'), null);
  });
});

describe('readDate', () => {
  it('reads ISO, day-month-year, month-day-year, month and year', () => {
    assert.deepEqual(readDate('2025-06-26 19:22:10'), { day: '2025-06-26', precision: 'day' });
    assert.deepEqual(readDate('26 June 2025'), { day: '2025-06-26', precision: 'day' });
    assert.deepEqual(readDate('June 6, 2025'), { day: '2025-06-06', precision: 'day' });
    assert.deepEqual(readDate('June 2025'), { day: '2025-06-01', precision: 'month' });
    assert.deepEqual(readDate('2025'), { day: '2025-01-01', precision: 'year' });
    assert.equal(readDate('31 February 2025'), null);
    assert.equal(readDate(null), null);
  });
});

describe('classifyFile', () => {
  it('keeps a clean photo of a proven adult as a candidate that needs the owner\'s look', () => {
    const r = classifyFile('File:A.jpg', info(), ctx());
    assert.equal(r.verdict, 'candidate');
    assert.ok(r.look.some((l) => /need a look/.test(l)));
    assert.equal(r.date, '2025-06-26');
  });
  it('sends a personality rights warning to the owner\'s decision', () => {
    const r = classifyFile('File:A.jpg', info({ templates: ['Template:Personality rights'] }), ctx());
    assert.equal(r.verdict, 'candidate_review');
    assert.ok(r.look.some((l) => /personality rights/.test(l)));
  });
  it('puts out a licence that is not free, no author, a deletion request, and a non-photo file type', () => {
    assert.ok(classifyFile('File:A.jpg', info({ licence: 'CC BY-NC 4.0' }), ctx()).reasons.some((x) => /licence not allowed/.test(x)));
    assert.ok(classifyFile('File:A.jpg', info({ artist: null }), ctx()).reasons.includes('no author named'));
    assert.equal(classifyFile('File:A.jpg', info({ categories: ['Category:Deletion requests'] }), ctx()).verdict, 'out');
    assert.equal(classifyFile('File:A.svg', info({ mime: 'image/svg+xml' }), ctx()).verdict, 'out');
    assert.equal(classifyFile('File:Twice logo.jpg', info(), ctx()).verdict, 'out');
  });
  it('puts out a member who is not adult, a photo with no proof of age on its date, an early date, no day, a future date', () => {
    assert.ok(classifyFile('File:A.jpg', info(), ctx({ member: member({ adult: false, proofDay: null }) })).reasons.includes('excluded by the age rule'));
    assert.ok(classifyFile('File:A.jpg', info(), ctx({ member: member({ proofDay: null }) })).reasons.some((x) => /not proven/.test(x)));
    assert.ok(classifyFile('File:A.jpg', info({ dateOriginal: '2023-05-01' }), ctx()).reasons.some((x) => /earlier than any photo/.test(x)));
    assert.ok(classifyFile('File:A.jpg', info({ dateOriginal: null }), ctx()).reasons.some((x) => /no readable photo date/.test(x)));
    assert.ok(classifyFile('File:A.jpg', info({ dateOriginal: '2027-01-01' }), ctx()).reasons.some((x) => /after today/.test(x)));
    assert.ok(classifyFile('File:A.jpg', info({ dateOriginal: '2025' }), ctx()).reasons.some((x) => /year only/.test(x)));
  });
  it('puts out a file listed under two members, a file already in the catalog, and a window too small', () => {
    assert.ok(classifyFile('File:A.jpg', info(), ctx({ listedUnder: new Map([['File:A.jpg', 2]]) })).reasons.some((x) => /not a solo photo/.test(x)));
    const held = { live: 0, pending: 0, pages: new Set(['https://commons.wikimedia.org/wiki/File:A.jpg']), sha1: new Set<string>() };
    const r = classifyFile('File:A.jpg', info(), ctx({ held }));
    assert.equal(r.in_catalog, true);
    assert.equal(r.verdict, 'out');
    assert.ok(classifyFile('File:A.jpg', info({ width: 300, height: 500 }), ctx()).reasons.some((x) => /too small/.test(x)));
  });
});

describe('settleMember', () => {
  it('keeps the largest file of an occasion, ranks the rest and counts the free slots', () => {
    const mk = (t: string, d: string, w: number) => classifyFile(t, info({ dateOriginal: d, width: w, height: w * 1.5, sha1: t }), ctx());
    const rows = [mk('File:S.jpg', '2025-06-26', 1000), mk('File:B.jpg', '2025-06-26', 3000), mk('File:C.jpg', '2025-08-01', 2000), mk('File:D.jpg', '2025-09-01', 1500)];
    settleMember(rows, { live: 4, pending: 0, pages: new Set(), sha1: new Set() });
    const by = Object.fromEntries(rows.map((r) => [r.file, r]));
    assert.equal(by['S.jpg']!.verdict, 'out');
    assert.equal(by['B.jpg']!.rank, 1);
    assert.equal(by['C.jpg']!.rank, 2);
    assert.equal(by['D.jpg']!.rank, 3);
    assert.deepEqual(rows.map((r) => r.fits_free_slots), [null, true, true, false]);
  });
});

describe('rosterOf on the repository data', () => {
  const data: RepoData = loadRepoData();
  const roster = rosterOf(data);
  it('covers the eight groups, with only idols of lot 6, and excludes a locked member', () => {
    assert.deepEqual([...new Set(roster.map((m) => m.group))].sort(), [...TARGET_GROUPS].sort());
    assert.equal(roster.find((m) => m.slug === 'chiquita-babymonster')?.adult, false);
    assert.ok(roster.filter((m) => m.adult).length > 40);
    assert.ok(!roster.some((m) => /cortis|illit/.test(m.group)));
  });
  it('holds counts per member that match lot 6', () => {
    const pages = new Set(
      [data.lot3, data.lot6, data.lot8].flatMap((f) => f.filter((s) => s.slug === 'dahyun-twice').flatMap((s) => s.photos.filter((p) => p.status !== 'out').map((p) => p.page))),
    );
    const h = heldOf(data, 'dahyun-twice');
    assert.equal(h.live + h.pending, pages.size);
  });
});

describe('publicJson', () => {
  it('writes the em dash, the en dash and the ellipsis as escapes', () => {
    const t = publicJson({ a: 'x\u2014y\u2013z\u2026' });
    assert.ok(!/[\u2013\u2014\u2026]/.test(t));
    assert.equal(JSON.parse(t).a, 'x\u2014y\u2013z\u2026');
  });
});

describe('the lane F data files', () => {
  const files = existsSync(OUT) ? readdirSync(OUT).map((f) => path.join(OUT, f)) : [];
  it('hold no birth or opening key, no date on a line that speaks of a birth, and no em dash, en dash or ellipsis', () => {
    const bad: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      if (/[\u2013\u2014\u2026]/.test(text)) bad.push(`${path.basename(f)}: a dash or an ellipsis`);
      if (f.endsWith('.json')) for (const m of text.matchAll(/"([A-Za-z0-9_]+)"\s*:/g)) if (/birth|born|open|eighteen|age_lock/i.test(m[1]!)) bad.push(`${path.basename(f)}: key ${m[1]}`);
      text.split('\n').forEach((l, i) => { if (/birth|born|18th|eighteenth|turns? 18/i.test(l) && /\b(19|20)\d{2}-\d{2}/.test(l)) bad.push(`${path.basename(f)}:${i + 1}`); });
    }
    assert.deepEqual(bad, []);
  });
  it('give every adult member a status of exactly "adult" or "excluded by the age rule", and no candidate a non-free licence', () => {
    for (const f of files.filter((x) => x.endsWith('.json'))) {
      const j = JSON.parse(readFileSync(f, 'utf8')) as { members: Array<{ status: string; candidates_list: Array<{ licence: string; verdict: string }> }> };
      for (const m of j.members) {
        assert.ok(m.status === 'adult' || m.status === 'excluded by the age rule');
        if (m.status !== 'adult') assert.equal(m.candidates_list.length, 0);
        for (const c of m.candidates_list) {
          assert.ok(/^(CC0|Public domain|PD|CC BY(-SA)? \d)/i.test(c.licence), c.licence);
          assert.ok(!/NC|ND/.test(c.licence));
          assert.ok(c.verdict === 'candidate' || c.verdict === 'candidate_review');
        }
      }
    }
  });
});
