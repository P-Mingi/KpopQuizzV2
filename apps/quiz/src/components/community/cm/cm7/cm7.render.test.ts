// CM-7: the four screens rendered on the server with fixtures. News loads nothing until the tap, an announcement shows only what the post holds, Today's board says what it cannot show,
// the request form has the prototype's fields, and no sentence of the lot names an age, uses a dash or promises something that is not built.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

let viewer: { status: string } = { status: 'in' };
vi.mock('../viewer', () => ({ useCmViewer: () => ({ ...viewer, me: { spaces: [], prefs: {} }, gifsOn: false, chatOn: true }), useCmRefresh: () => () => {}, useMembership: () => ({ member: true, role: null, tier: null, notif: null }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {}, replace() {} }), usePathname: () => '/community/news', useSearchParams: () => new URLSearchParams() }));

import { AnnouncementsScreen } from './announcements-screen';
import { BoardScreen, untilReset } from './board-screen';
import { NewsScreen } from './news-screen';
import { RequestSpaceForm } from './request-form';
import { STATUS_LABEL, canSend, declineWhy, sendError, sentOn } from './request-model';

const card = (id: number, o: Record<string, unknown> = {}) => ({ id, slug: `p${id}`, title: `Title ${id}`, status: 'visible', author_kind: 'system', excerpt: `Excerpt ${id}`, pinned: false, locked: false, heart_count: 3, comment_count: 4, hearted: false, created_at: '2026-12-23T08:30:00Z', ...o });
const NEWS = { post: { id: 9, slug: 'today', space_slug: 'news', title: 'T', created_at: '2026-12-23T08:30:00Z', heart_count: 5, comment_count: 2, locked: false, hearted: false }, stories: [{ title: 'Story A', text: 'Text A.', source: { href: 'https://a.example/x', label: 'Agency' } }, { title: 'Story B', text: '', source: null }] };

afterEach(() => { viewer = { status: 'in' }; vi.unstubAllGlobals(); });

describe('News', () => {
  it('before the tap: the frame and the ask, no story, no count, and no request was made', () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const out = renderToStaticMarkup(h(NewsScreen, { spaceId: 2 }));
    expect(out).toContain("Show today&#x27;s news");
    expect(out).not.toContain('AI-assisted'); // owner 27/12: player text never mentions AI
    expect(out).not.toContain('reviewed by the team'); expect(out).not.toContain('One post a day');
    expect(out).toContain('Official sources only, no rumours');
    expect(out).not.toContain('news-stories');
    expect(out).not.toMatch(/comments|Love/);
    expect(f).not.toHaveBeenCalled();
  });
  it('after the load: the stories, the source links open in a new tab with nofollow, the real counts', () => {
    const out = renderToStaticMarkup(h(NewsScreen, { spaceId: 2, initial: NEWS as never }));
    expect(out).toContain('Story A'); expect(out).toContain('Story B');
    expect(out).toContain('href="https://a.example/x" target="_blank" rel="noopener noreferrer nofollow"');
    expect(out).toContain('Source: Agency');
    expect(out).toContain('Wrong information?');
    expect(out).toContain('Wed 23 Dec');
    expect(out).toContain('2 comments');
    expect(out).not.toContain('Comments closed');
  });
  it('no post yet says so; a locked post says its comments are closed; no invented quiz, team view or slow mode', () => {
    expect(renderToStaticMarkup(h(NewsScreen, { spaceId: 2, initial: { post: null, stories: [] } }))).toContain('No news yet today.');
    expect(renderToStaticMarkup(h(NewsScreen, { spaceId: 2, initial: { ...NEWS, post: { ...NEWS.post, locked: true } } as never }))).toContain('Comments closed');
    const out = renderToStaticMarkup(h(NewsScreen, { spaceId: 2, initial: NEWS as never }));
    for (const bad of ['news quiz', 'Team view', 'Slow mode', 'Review and publish']) expect(out).not.toContain(bad);
  });
});

describe('Announcements', () => {
  it('pinned first, real counts, "Comments closed" only on a locked post, a hidden post never shown', () => {
    const out = renderToStaticMarkup(h(AnnouncementsScreen, { slug: 'announcements', posts: [card(1), card(2, { pinned: true, comment_count: 14 }), card(3, { locked: true }), card(4, { status: 'hidden' })] as never }));
    expect(out.indexOf('Title 2')).toBeLessThan(out.indexOf('Title 1'));
    expect(out).toContain('Pinned'); expect(out).toContain('14 comments');
    expect(out.match(/Comments closed/g)?.length).toBe(1);
    expect(out).not.toContain('Title 4');
    expect(out).toContain('Only the team can post.');
    expect(out).not.toMatch(/48 hours|closes in/);
  });
  it('no post and a failed read each say so', () => {
    expect(renderToStaticMarkup(h(AnnouncementsScreen, { slug: 'announcements', posts: [] }))).toContain('No announcements yet.');
    expect(renderToStaticMarkup(h(AnnouncementsScreen, { slug: 'announcements', posts: null }))).toContain('We could not load the announcements.');
  });
});

describe("Today's board", () => {
  const now = Date.parse('2026-12-23T18:48:00Z');
  const base = { channelId: 9, chatPath: '/community/today/chat/general', nowMs: now };
  it('the time to the reset is real', () => { expect(untilReset(now)).toBe('05:12'); expect(untilReset(Date.parse('2026-12-24T00:00:00Z'))).toBe('24:00'); });
  it('shared results show; nothing else of the prototype is drawn (no totals, charts or leaderboard)', () => {
    const out = renderToStaticMarkup(h(BoardScreen, { ...base, initial: { s: 'ok', items: [{ id: 1, handle: 'mint_stay', embed: { kind: 'result', site: 'kpop', play_id: 'p', quiz_id: 'q', score: 9, total: 10 } }] } }));
    expect(out).toContain('Wed 23 Dec'); expect(out).toContain('New in 05:12'); expect(out).toContain('9/10'); expect(out).toContain('Share my result');
    for (const bad of ['fans played', 'Guesses to find', 'Quiz of the day', 'Blind test of the day', 'Open challenges']) expect(out).not.toContain(bad);
  });
  it('an empty day, a wall, a failure and a room that is off each say it', () => {
    expect(renderToStaticMarkup(h(BoardScreen, { ...base, initial: { s: 'ok', items: [] } }))).toContain('Nobody has shared a result yet today.');
    expect(renderToStaticMarkup(h(BoardScreen, { ...base, initial: { s: 'wall' } }))).toContain('Sign in to see what fans shared.');
    expect(renderToStaticMarkup(h(BoardScreen, { ...base, initial: { s: 'error' } }))).toContain('We could not load');
    const off = renderToStaticMarkup(h(BoardScreen, { channelId: null, chatPath: null, nowMs: now }));
    expect(off).toContain('Sharing opens with the room.'); expect(off).not.toContain('Share my result');
  });
});

describe('Request a space', () => {
  const MINE = [{ id: 3, name: 'ILLIT', status: 'pending', decline_code: null, created_at: '2026-12-21T10:00:00Z' }, { id: 1, name: 'Ticket swap', status: 'declined', decline_code: 'not_allowed', created_at: '2026-11-28T10:00:00Z' }];
  it('the form has the prototype fields and the list the real statuses with the short reason', () => {
    const out = renderToStaticMarkup(h(RequestSpaceForm, { initialMine: MINE as never }));
    for (const t of ['Space name', 'Why should it exist?', '3 rules for this space', 'Send to the team', '0/140 characters', 'Your requests', 'In review', 'Not opened', 'this kind of space is not allowed here', 'Sent 21 Dec']) expect(out).toContain(t);
    expect(out).toContain('disabled');
  });
  it('no request yet, a failed list, a guest', () => {
    expect(renderToStaticMarkup(h(RequestSpaceForm, { initialMine: [] }))).toContain('You have not asked for a space yet.');
    expect(renderToStaticMarkup(h(RequestSpaceForm, { initialMine: null as never }))).toContain('We could not load your requests.');
    viewer = { status: 'guest' };
    const g = renderToStaticMarkup(h(RequestSpaceForm, {}));
    expect(g).toContain('Sign in to ask for a space.'); expect(g).not.toContain('Send to the team');
  });
  it('the model: what can be sent, the refusal lines (the same for every kind of account), the reasons', () => {
    expect(canSend('Ab', 'at least ten chars', ['', 'x', ''])).toBe(true);
    expect(canSend('A', 'at least ten chars', ['x'])).toBe(false);
    expect(canSend('Ab', 'short', ['x'])).toBe(false);
    expect(canSend('Ab', 'at least ten chars', ['', '', ''])).toBe(false);
    expect(sendError(403, 'not_eligible')).toBe(sendError(403, 'forbidden'));
    expect(sendError(503, 'not_live')).toContain('not open yet');
    expect(sendError(500, 'internal')).toContain('Nothing was lost');
    expect(declineWhy('meetups')).toBe('no meetups here, online only'); expect(declineWhy('other')).toBeNull(); expect(declineWhy(null)).toBeNull();
    expect(STATUS_LABEL.pending).toBe('In review'); expect(sentOn('2026-12-02T10:00:00Z')).toBe('Sent 2 Dec');
  });
});

describe('the files of the lot', () => {
  const dir = __dirname;
  const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f)).map((f) => [f, readFileSync(join(dir, f), 'utf8')] as const);
  const extra = [['cm7.css', readFileSync(join(dir, '../../../../styles/community/cm7.css'), 'utf8')] as const, ['news-doc.ts', readFileSync(join(dir, '../../../../lib/community/news-doc.ts'), 'utf8')] as const];
  it('no long or medium dash, no ellipsis character', () => { for (const [f, s] of [...files, ...extra]) expect(s, f).not.toMatch(/[\u2013\u2014\u2026]/); });
  it('no player-facing sentence names an age or a band', () => {
    for (const [f, s] of files) {
      const strings = [...s.matchAll(/(?:'([^'\n]{3,})'|"([^"\n]{3,})"|>([^<>{}\n]{3,})<)/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
      for (const t of strings) expect(t, `${f}: ${t}`).not.toMatch(/\b(adults?|minors?|under 18|18\+|teens?|15[ -]17|age band)\b/i);
    }
  });
  it('no inner HTML anywhere', () => { for (const [f, s] of files) expect(s, f).not.toMatch(/dangerouslySetInnerHTML|innerHTML/); });
});
