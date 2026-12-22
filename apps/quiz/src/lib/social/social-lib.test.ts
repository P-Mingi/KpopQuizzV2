// SOCIAL-1 S1a: the contract and the store of the social queue (no database: the insta fake client). The SQL itself is proven on a local Postgres
// outside git (docs/chantier/sql/SOCIAL-1.sql, applied by the owner).
import { describe, expect, it } from 'vitest';

import { fakeDb } from '../insta/fake-db';

import { approvedStatus, FINAL, FORMATS, FORMATS_OF, hasLongDash, MOVES, PLATFORMS, postedUrl, STATUSES } from './contract';
import { autopublish } from './flags';
import { approveAllGuarded, approvePost, existingKeys, insertPosts, listWindow, markPosted, unapprovePost, withdrawPost } from './store';

import type { NewSocialPost } from './rows';

const PASS = { verdict: 'PASS' as const, at: '2026-12-22' };
const draft = (key: string, over: Partial<NewSocialPost> = {}): NewSocialPost => ({
  idempotency_key: key, platform: 'instagram', account: 'kpopquiz', format: 'carousel', pillar: 'p1', autopilot_level: 1,
  scheduled_at: '2026-12-29T18:00:00.000Z', caption: 'Invented caption', title: null, media: [], link_url: null, guardian_verdict: PASS, ...over,
});

describe('contract', () => {
  it('every format of a platform is a known format, and Reddit and Pinterest stay narrow', () => {
    for (const p of PLATFORMS) for (const f of FORMATS_OF[p]) expect(FORMATS).toContain(f);
    expect(FORMATS_OF.pinterest).toEqual(['pin']);
    expect(FORMATS_OF.reddit).not.toContain('pin');
  });
  it('no move leaves a final status, and every move names known statuses', () => {
    for (const m of Object.values(MOVES)) for (const s of m.from) {
      expect(STATUSES).toContain(s);
      expect(FINAL).not.toContain(s);
    }
  });
  it('level 0 goes to the owner\'s hand, level 1 and 2 to approved', () => {
    expect(approvedStatus(0)).toBe('manual_pending');
    expect(approvedStatus(1)).toBe('approved');
    expect(approvedStatus(2)).toBe('approved');
  });
  it('finds the em dash and the en dash, and only them', () => {
    expect(hasLongDash(`a ${String.fromCharCode(0x2014)} b`)).toBe(true);
    expect(hasLongDash(`0${String.fromCharCode(0x2013)}5`)).toBe(true);
    expect(hasLongDash('a - b · c')).toBe(false);
    expect(hasLongDash(null)).toBe(false);
  });
  it('takes a posted URL only on the platform\'s host, in https', () => {
    expect(postedUrl('reddit', ' https://www.reddit.com/r/kpop_Verse/comments/abc/x/ ')).toBe('https://www.reddit.com/r/kpop_Verse/comments/abc/x/');
    expect(postedUrl('reddit', 'http://www.reddit.com/r/x')).toBeNull();
    expect(postedUrl('reddit', 'https://www.instagram.com/p/x')).toBeNull();
    expect(postedUrl('instagram', 'https://www.instagram.com/p/Cx1/')).toBe('https://www.instagram.com/p/Cx1/');
    expect(postedUrl('instagram', 'https://user:pw@www.instagram.com/p/x')).toBeNull();
    expect(postedUrl('instagram', 'not a url')).toBeNull();
  });
  it('SOCIAL_AUTOPUBLISH is read but forced off in SOCIAL-1', () => {
    expect(autopublish('1')).toEqual({ on: false, requested: true });
    expect(autopublish(undefined)).toEqual({ on: false, requested: false });
  });
});

describe('store', () => {
  it('inserts guarded, and a key imported twice is one row', async () => {
    const f = fakeDb({ social_posts: [] });
    expect(await insertPosts(f.client, [draft('key-0001'), draft('key-0002')])).toEqual(['key-0001', 'key-0002']);
    expect(await insertPosts(f.client, [draft('key-0001')])).toEqual([]);
    expect(f.tables.social_posts!.map((r) => r.status)).toEqual(['guarded', 'guarded']);
    expect([...(await existingKeys(f.client, ['key-0001', 'key-9999']))]).toEqual(['key-0001']);
  });
  it('moves only from the statuses a move allows', async () => {
    const at = new Date('2026-12-22T10:00:00Z');
    const f = fakeDb({ social_posts: [
      { id: 'a', status: 'guarded', autopilot_level: 0 }, { id: 'b', status: 'guarded', autopilot_level: 1 }, { id: 'c', status: 'published', autopilot_level: 1 },
    ] });
    expect((await approvePost(f.client, { id: 'a', autopilot_level: 0 }, 'admin-1', at))?.status).toBe('manual_pending');
    expect((await approvePost(f.client, { id: 'b', autopilot_level: 1 }, 'admin-1', at))?.status).toBe('approved');
    expect(await approvePost(f.client, { id: 'c', autopilot_level: 1 }, 'admin-1', at)).toBeNull();
    expect(await withdrawPost(f.client, 'b')).toBeNull();
    expect((await unapprovePost(f.client, 'b'))?.status).toBe('guarded');
    expect(f.tables.social_posts![1]!.approved_at).toBeNull();
    expect((await withdrawPost(f.client, 'b'))?.status).toBe('cancelled');
    expect((await markPosted(f.client, 'a', 'https://www.reddit.com/r/x/comments/1/', at))?.status).toBe('published');
    expect(f.tables.social_posts![0]!.published_at).toBe(at.toISOString());
    expect(await markPosted(f.client, 'a', 'https://www.reddit.com/r/x/comments/1/', at)).toBeNull();
  });
  it('approves every guarded post of the week, by level, and nothing else', async () => {
    const f = fakeDb({ social_posts: [
      { id: 'a', status: 'guarded', autopilot_level: 0 }, { id: 'b', status: 'guarded', autopilot_level: 1 }, { id: 'c', status: 'approved', autopilot_level: 1 },
      { id: 'd', status: 'guarded', autopilot_level: 1 },
    ] });
    expect(await approveAllGuarded(f.client, ['a', 'b', 'c'], 'admin-1')).toBe(2);
    expect(f.tables.social_posts!.map((r) => r.status)).toEqual(['manual_pending', 'approved', 'approved', 'guarded']);
  });
  it('lists the window without the cancelled posts', async () => {
    const f = fakeDb({ social_posts: [
      { id: 'a', status: 'guarded', scheduled_at: '2026-12-29T10:00:00.000Z' }, { id: 'b', status: 'cancelled', scheduled_at: '2026-12-29T11:00:00.000Z' },
      { id: 'c', status: 'guarded', scheduled_at: '2027-01-05T10:00:00.000Z' },
    ] });
    expect((await listWindow(f.client, '2026-12-28T00:00:00.000Z', '2027-01-04T00:00:00.000Z')).map((r) => r.id)).toEqual(['a']);
  });
});
