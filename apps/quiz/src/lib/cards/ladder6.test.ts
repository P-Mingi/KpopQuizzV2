// CARDS-LADDER-6 phase 1: the pure rules (invented rows only: no real person, no date of birth, no age).
import { describe, expect, it } from 'vitest';

import {
  cardWidth, checkPending, editionsInPacks, fileDay, identityOf, keyOf, orderSubjects, pickToView, planExisting, screenFile, sizeVerdict, subjectsOf, textDay, unusedLivePhotos,
  type Facts, type HarvestFile, type L6Card, type L6Entity, type L6Photo, type PendingFacts,
} from './ladder6';

const ent = (id: string, kind: 'idol' | 'group', over: Partial<L6Entity> = {}): L6Entity => ({
  id, kind, name: id, group_id: null, qid: null, active: true, age_lock: false, lock_reasons: {}, sort_key: id, ...over,
});
const card = (no: number, entity: string, rarity: L6Card['rarity'], in_packs: boolean, part = 0): L6Card => ({ card_no: no, num: `BV1-${no}`, entity_id: entity, rarity, part, in_packs, photo_id: in_packs ? no : null });
const photo = (id: number, entity: string, over: Partial<L6Photo> = {}): L6Photo => ({
  id, entity_id: entity, slot: 1, status: 'auto', sha1: `sha${id}`, source_page: `https://commons.wikimedia.org/wiki/File:P${id}.jpg`, source_width: 1200, source_height: 1800,
  parts: null, stage: false, quality: 4, event_date: '2025-01-01', event_name: null, review_note: null, focal_x: 50, focal_y: 30, ...over,
});

describe('the subjects and their order (D1)', () => {
  const entities = [
    ent('idol:a-big', 'idol', { group_id: 'group:big' }), ent('idol:b-big', 'idol', { group_id: 'group:big' }), ent('group:big', 'group'),
    ent('idol:c-small', 'idol', { group_id: 'group:small' }), ent('group:small', 'group'),
    ent('idol:d-solo', 'idol'), ent('idol:e-locked', 'idol', { age_lock: true }), ent('idol:f-full', 'idol', { group_id: 'group:big' }),
  ];
  const six = (e: string, from: number) => (['C', 'U', 'R', 'SR', 'UR', 'L'] as const).map((r, i) => card(from + i, e, r, true));
  const cards = [...six('idol:f-full', 1), card(10, 'idol:a-big', 'C', true), card(11, 'idol:a-big', 'U', true), card(12, 'idol:b-big', 'C', true), card(13, 'idol:c-small', 'C', false), card(14, 'group:big', 'UR', false, 1)];
  const order = { plays_by_group: { big: 500, small: 20, 'd-solo': 0 }, wishlist_by_card: { '12': 9, '13': 4 } };

  it('keeps the idols with fewer than six editions in the packs and the groups without a Gold, never age_lock', () => {
    const s = subjectsOf(entities, cards);
    expect(s.map((x) => x.entity).sort()).toEqual(['group:big', 'group:small', 'idol:a-big', 'idol:b-big', 'idol:c-small', 'idol:d-solo']);
    expect(s.find((x) => x.entity === 'idol:a-big')!.missing).toEqual(['R', 'SR', 'UR', 'L']);
    expect(s.find((x) => x.entity === 'group:big')!.missing).toEqual(['UR']);
    expect(s.find((x) => x.entity === 'group:big')!.numbered).toEqual(['UR']);
    expect(s.find((x) => x.entity === 'idol:c-small')!.numbered).toEqual(['C']);
    expect(editionsInPacks(cards, 'idol:f-full')).toHaveLength(6);
  });

  it('orders by the plays of the group, idols first by card count then wishers, the Gold last in its group', () => {
    const s = orderSubjects(subjectsOf(entities, cards), entities, cards, order);
    expect(s.map((x) => x.entity)).toEqual(['idol:a-big', 'idol:b-big', 'group:big', 'idol:c-small', 'group:small', 'idol:d-solo']);
    expect(s[0]!.plays).toBe(500);
    expect(s.find((x) => x.entity === 'idol:b-big')!.wishers).toBe(9);
  });
});

describe('the live photos nobody uses', () => {
  it('finds a live photo with no card and no panorama, never a pending or rejected one', () => {
    const exp = {
      photos: [photo(1, 'idol:x'), photo(2, 'idol:y'), photo(3, 'idol:z', { status: 'pending' }), photo(4, 'idol:w', { status: 'approved' })],
      catalog: [card(1, 'idol:x', 'C', true)], panoramas: [{ pano_no: 1, entity_id: 'group:g', rarity: 'C' as const, photo_id: 4, parts: 2 }],
    };
    expect(unusedLivePhotos(exp).map((p) => p.id)).toEqual([2]);
  });

  it('plans one photo on the lowest edition of an idol with no card, and on the Gold of a group', () => {
    const idol = planExisting('idol', [photo(5, 'idol:x')], ['C', 'U', 'R', 'SR', 'UR', 'L']);
    expect(idol.assign).toEqual({ C: 5 });
    expect(idol.dropped).toEqual(['U', 'R', 'SR', 'UR', 'L']);
    const grp = planExisting('group', [photo(6, 'group:g', { parts: 2, source_width: 1600, source_height: 800 })], ['UR']);
    expect(grp.assign).toEqual({ UR: 6 });
  });

  it('puts the best looking photo on the rarest edition kept', () => {
    const r = planExisting('idol', [photo(1, 'idol:x', { quality: 3 }), photo(2, 'idol:x', { quality: 5 })], ['C', 'U']);
    expect(r.assign.U).toBe(2);
    expect(r.assign.C).toBe(1);
  });
});

describe('the card window', () => {
  it('is the widest 5.5:8.5 window, a group photo its parts times that, at least 300 px with a 280 px floor', () => {
    expect(cardWidth('idol', 1000, 2000)).toBe(1000);
    expect(cardWidth('idol', 2000, 1000)).toBe(647);
    expect(cardWidth('group', 2000, 1000, 2)).toBe(647);
    expect(cardWidth('group', 1000, 1000, 2)).toBe(500);
    expect(cardWidth('group', 1000, 1000, 3)).toBe(333);
    expect(sizeVerdict(300)).toBe('ok');
    expect(sizeVerdict(299)).toBe('floor');
    expect(sizeVerdict(280)).toBe('floor');
    expect(sizeVerdict(279)).toBe('small');
  });
});

describe('the day of a file', () => {
  it('reads the days Commons titles carry, and refuses a text that names two', () => {
    expect(textDay('Name at event, 3 May 2024.jpg')).toBe('2024-05-03');
    expect(textDay('Name_at_event_on_20032025_(1).jpg')).toBe('2025-03-20');
    expect(textDay('2025-12-13 Tour 01.jpg')).toBe('2025-12-13');
    expect(textDay('230418 Someone.jpg')).toBe('2023-04-18');
    expect(textDay('May 3, 2024 and 4 May 2024')).toBeNull();
    expect(textDay('Someone in 2019.jpg')).toBeNull();
  });

  it('wants the file date and the title date to agree', () => {
    expect(fileDay({ title: 'File:A on 2024-05-03.jpg', dateOriginal: '2024-05-03 19:22', desc: '' })).toEqual({ date: '2024-05-03', disagree: false });
    expect(fileDay({ title: 'File:A on 2024-05-03.jpg', dateOriginal: '2024-06-01', desc: '' })).toEqual({ date: null, disagree: true });
    expect(fileDay({ title: 'File:A.jpg', dateOriginal: '2024-06', desc: '' }).date).toBeNull();
  });
});

const facts = (over: Partial<Facts> = {}): Facts => ({ knownPages: new Set(), knownSha1: new Set(), liveDays: [], leftOut: new Set(), refused: new Set(), ...over });
const file = (over: Partial<HarvestFile> = {}): HarvestFile => ({
  title: 'File:A at a photocall.jpg', page: 'File:A_at_a_photocall.jpg', url: 'https://upload.wikimedia.org/x.jpg', thumb: null, w: 1000, h: 1500, sha1: 'abc123abc123abc123', mime: 'image/jpeg',
  desc: 'A at a photocall', cats: ['Category:A'], via: 'Category:A', author: 'Someone', author_url: null, licence: 'CC BY 4.0', licence_url: null, share_alike: false, date: '2025-02-02',
  still: false, deletion: null, reviewOpen: false, personality: false, ...over,
});

describe('the automatic checks of a harvested file', () => {
  it('passes a free, signed, dated, large file and ranks a posed one higher', () => {
    const r = screenFile('idol', file(), facts());
    expect(r.ok).toBe(true);
    expect(r.posed).toBe(true);
    expect(r.score).toBeGreaterThan(screenFile('idol', file({ title: 'File:A.jpg', desc: '' }), facts()).score);
  });

  it('refuses each rule of REFILL', () => {
    const cases: Array<[Partial<HarvestFile>, Partial<Facts>, RegExp]> = [
      [{ licence: 'CC BY-NC 4.0' }, {}, /licence/], [{ author: null }, {}, /author/], [{ deletion: 'Category:Deletion requests' }, {}, /Commons/], [{ reviewOpen: true }, {}, /review/],
      [{ mime: 'image/svg+xml' }, {}, /file type/], [{ date: null }, {}, /day date/], [{ disagree: true }, {}, /disagree/], [{ title: 'File:KPop Demon Hunters still.jpg' }, {}, /Demon/],
      [{ title: 'File:A logo.png' }, {}, /logo/], [{ w: 300, h: 400 }, {}, /too small/],
      [{}, { knownPages: new Set(['File:A_at_a_photocall.jpg']) }, /already in the game/], [{}, { knownSha1: new Set(['abc123abc123abc123']) }, /already in the game/],
      [{}, { leftOut: new Set(['File:A_at_a_photocall.jpg']) }, /minors/], [{}, { refused: new Set(['File:A_at_a_photocall.jpg']) }, /November/],
      [{}, { liveDays: [{ day: '2025-02-02', event: null }] }, /same day/],
    ];
    for (const [f, fa, re] of cases) {
      const r = screenFile('idol', file(f), facts(fa));
      expect(r.ok, JSON.stringify(f)).toBe(false);
      expect(r.reasons.join(' ')).toMatch(re);
    }
  });

  it('sends a personality rights warning, a video still and a floor-size window to the doubts, not out', () => {
    const r = screenFile('idol', file({ personality: true, still: true, w: 460, h: 440 }), facts());
    expect(r.ok).toBe(true);
    expect(r.doubts).toHaveLength(3);
    expect(r.floor).toBe(true);
  });

  it('measures a group in the width of ONE part', () => {
    expect(screenFile('group', file({ w: 800, h: 800 }), facts(), 2).ok).toBe(true);
    expect(screenFile('group', file({ w: 800, h: 800 }), facts(), 3).ok).toBe(false);
  });
});

describe('the files to look at', () => {
  it('takes the best scores, never two on the same day', () => {
    const rows = [
      { date: '2025-01-01', title: 'a', score: 3 }, { date: '2025-01-01', title: 'b', score: 2.9 }, { date: '2025-01-02', title: 'c', score: 2 }, { date: '2025-01-03', title: 'd', score: 1 },
    ];
    expect(pickToView(rows, 3).map((r) => r.title)).toEqual(['a', 'c', 'd']);
    expect(pickToView(rows, 1).map((r) => r.title)).toEqual(['a']);
  });
  it('keys a candidate by its sha1', () => expect(keyOf('0123456789abcdef0123')).toBe('n-0123456789ab'));
});

describe('a pending photo', () => {
  const facts0 = (over: Partial<PendingFacts> = {}): PendingFacts => ({
    photo: photo(9, 'idol:x', { status: 'pending', source_width: 1200, source_height: 1800 }),
    commons: { found: true, licenceOk: true, authorNamed: true, deletion: null, imageFile: true, reviewOpen: false, sha1: 'sha9' }, agePass: true, duplicateOf: null, sameDayAs: null, novemberEyes: null, ...over,
  });
  it('passes when every check passes', () => expect(checkPending(facts0()).verdict).toBe('auto'));
  it('never passes the three rules that fail it', () => {
    expect(checkPending(facts0({ agePass: false })).verdict).toBe('fail');
    expect(checkPending(facts0({ agePass: null })).verdict).toBe('fail');
    expect(checkPending(facts0({ sameDayAs: 3 })).reasons.join(' ')).toMatch(/sameday/);
    expect(checkPending(facts0({ duplicateOf: 4 })).verdict).toBe('fail');
    expect(checkPending(facts0({ commons: { found: true, licenceOk: true, authorNamed: true, deletion: null, imageFile: true, reviewOpen: true, sha1: 'sha9' } })).verdict).toBe('fail');
    expect(checkPending(facts0({ novemberEyes: 'REPLACE: two people side by side' })).verdict).toBe('fail');
    expect(checkPending({ ...facts0(), photo: photo(9, 'idol:x', { status: 'pending', review_note: 'To review: a person in the frame is not identified' }) }).verdict).toBe('fail');
  });
  it('sends a floor-size window to the review sheet', () => {
    const r = checkPending({ ...facts0(), photo: photo(9, 'idol:x', { status: 'pending', source_width: 290, source_height: 900 }) });
    expect(r.verdict).toBe('review');
  });
});

describe('identity of a file (the harvest hole of 2026-12-11)', () => {
  const f = (title: string, desc = '', cats: string[] = []) => ({ title, desc, cats });
  const names = ['EJ', 'Nicholas', '니콜라스'];
  const others = ['K', 'Yuma', 'Jo', 'Fuma', 'EJ', 'Nicholas'];
  it('names the subject only, another member only, both, nobody', () => {
    expect(identityOf(f('File:Nicholas at an event.jpg'), names, others)).toBe('named');
    expect(identityOf(f('File:2023-11-25 &TEAM airport departure-12.jpg', 'Yuma of &Team at Incheon Airport', ['Category:&TEAM in 2023']), names, others)).toBe('others');
    expect(identityOf(f('File:EJ and Yuma.jpg'), names, others)).toBe('named-with-others');
    expect(identityOf(f('File:Airport.jpg', 'a group at an airport', ['Category:&TEAM']), names, others)).toBe('none');
    expect(identityOf(f('File:x.jpg', '', ['Category:니콜라스']), names, others)).toBe('named');
  });
  it('a one or two letter name needs its own case and a whole word', () => {
    expect(identityOf(f('File:K at an event.jpg'), ['K'], [])).toBe('named');
    expect(identityOf(f('File:kpop at an event.jpg'), ['K'], [])).toBe('none');
    expect(identityOf(f('File:Seoul k-pop concert.jpg'), ['K'], [])).toBe('none');
  });
  it('screenFile refuses a file of another member and a file that names nobody', () => {
    const base = { title: 'File:x airport.jpg', page: 'p', url: 'u', thumb: 't', w: 1700, h: 2200, sha1: 's', mime: 'image/jpeg', author: 'A', licence: 'CC BY 4.0', date: '2025-01-01', desc: 'Yuma at the airport', cats: [] as string[] } as never;
    const facts = { knownPages: new Set<string>(), knownSha1: new Set<string>(), liveDays: [], leftOut: new Set<string>(), refused: new Set<string>(), names, others };
    expect(screenFile('idol', base, facts).reasons.join()).toMatch(/not the subject/);
    expect(screenFile('idol', { ...(base as object), desc: 'at the airport' } as never, facts).reasons.join()).toMatch(/is not named/);
    expect(screenFile('idol', { ...(base as object), desc: 'Nicholas at the airport' } as never, facts).reasons.join()).not.toMatch(/named|subject/);
  });
});
