// CM-3a: grouping, day separators, the "New messages" divider and the typing words. Dates are built in local time so the test holds in any zone.

import { describe, expect, it } from 'vitest';

import { GROUP_WITHIN_MINUTES, dayLabel, layoutRows, typingText } from './chat-layout';

import type { Row } from './chat-store';
import type { CmMessageView } from './contract.types';

const at = (d: number, h: number, mi = 0): number => new Date(2026, 11, d, h, mi).getTime();
const who = (id: string) => ({ id, handle: id, name: id, avatar: null, flair: null });
let n = 0;
function msg(author: string | null, when: number, over: Partial<CmMessageView> = {}): Row {
  n += 1;
  return { kind: 'message', key: `k${n}`, m: { id: n, channel_id: 1, seq: n, kind: 'text', author: author ? who(author) : null, body: 'x', entities: null, embed: null, gif: null, reply: null, status: 'visible', reaction_counts: {}, edited_at: null, at: new Date(when).toISOString(), mine_reactions: [], notice_id: null, rule: null, pinned: false, ...over } };
}
const NOW = at(23, 18);
const lay = (rows: Row[], unreadFromSeq: number | null = null) => layoutRows(rows, { me: 'me', unreadFromSeq, now: NOW, locale: 'en-GB' });

describe('grouping', () => {
  it('groups consecutive messages of one author, never the first, never across authors', () => {
    const rows = [msg('a', at(23, 10)), msg('a', at(23, 10, 1)), msg('b', at(23, 10, 2)), msg('a', at(23, 10, 3))];
    const l = lay(rows);
    expect(rows.map((r) => l.get(r.key)!.grouped)).toEqual([false, true, false, false]);
  });
  it('stops grouping after the window', () => {
    const rows = [msg('a', at(23, 10)), msg('a', at(23, 10, GROUP_WITHIN_MINUTES)), msg('a', at(23, 10, GROUP_WITHIN_MINUTES * 2 + 1))];
    const l = lay(rows);
    expect(rows.map((r) => l.get(r.key)!.grouped)).toEqual([false, true, false]);
  });
  it('a tombstone, a join line and a message without author stand alone and break the run', () => {
    const rows = [msg('a', at(23, 10)), msg('a', at(23, 10, 1), { status: 'deleted', body: null, author: null }), msg('a', at(23, 10, 2)), { kind: 'join', key: 'j', line: { kind: 'join_line', id: 'j', day: '2026-12-23', at: new Date(at(23, 10, 2)).toISOString(), after_seq: 0, handles: ['z'], more: 0, count: 1 } } as Row, msg('a', at(23, 10, 3)), msg(null, at(23, 10, 4)), msg(null, at(23, 10, 5))];
    const l = lay(rows);
    expect(rows.map((r) => l.get(r.key)!.grouped)).toEqual([false, false, false, false, false, false, false]);
  });
  it('a held message groups with the author, a hidden one does not', () => {
    const rows = [msg('a', at(23, 10)), msg('a', at(23, 10, 1), { status: 'held' }), msg('a', at(23, 10, 2), { status: 'hidden', body: null }), msg('a', at(23, 10, 3))];
    const l = lay(rows);
    expect(rows.map((r) => l.get(r.key)!.grouped)).toEqual([false, true, false, false]);
  });
  it('my pending message groups under my last message', () => {
    const rows: Row[] = [msg('me', at(23, 10)), { kind: 'pending', key: 'p', nonce: 'n', body: 'hi', gif: null, embed: null, reply_to: null, state: 'sending', at: new Date(at(23, 10, 1)).toISOString() }];
    expect(lay(rows).get('p')!.grouped).toBe(true);
  });
  it('a new day and the unread divider each break the group', () => {
    const rows = [msg('a', at(22, 23, 59)), msg('a', at(23, 0, 1)), msg('a', at(23, 0, 2)), msg('a', at(23, 0, 3))];
    const l = lay(rows, rows[3] && rows[3].kind === 'message' ? rows[3].m.seq : null);
    expect(rows.map((r) => l.get(r.key)!.grouped)).toEqual([false, false, true, false]);
  });
});

describe('day separators', () => {
  it('labels Today, Yesterday and a dated day, once per day', () => {
    const rows = [msg('a', at(20, 9)), msg('a', at(20, 10)), msg('a', at(22, 9)), msg('a', at(23, 9)), msg('a', at(23, 10))];
    const l = lay(rows);
    expect(rows.map((r) => l.get(r.key)!.day)).toEqual(['20 Dec', null, 'Yesterday', 'Today', null]);
  });
  it('dayLabel adds the year only for another year', () => {
    expect(dayLabel(new Date(2025, 5, 3, 12).getTime(), NOW, 'en-GB')).toBe('3 Jun 2025');
    expect(dayLabel(new Date(2026, 0, 3, 12).getTime(), NOW, 'en-GB')).toBe('3 Jan');
  });
});

describe('the New messages divider', () => {
  it('sits on the first unread message only, and on none when nothing is unread', () => {
    const rows = [msg('a', at(23, 9)), msg('b', at(23, 10)), msg('a', at(23, 11))];
    const seqs = rows.map((r) => (r.kind === 'message' ? r.m.seq : 0));
    const l = lay(rows, seqs[1]!);
    expect(rows.map((r) => l.get(r.key)!.divider)).toEqual([false, true, false]);
    expect(rows.every((r) => !lay(rows, null).get(r.key)!.divider)).toBe(true);
    expect(rows.every((r) => !lay(rows, 99_999).get(r.key)!.divider)).toBe(true);
  });
});

describe('typing words', () => {
  it('names the fans, and says nothing for nobody', () => {
    expect(typingText([])).toBeNull();
    expect(typingText([''])).toBeNull();
    expect(typingText(['Sol'])).toBe('Sol is typing');
    expect(typingText(['Sol', 'Kai'])).toBe('Sol and Kai are typing');
    expect(typingText(['Sol', 'Kai', 'Noor'])).toBe('Several people are typing');
  });
});
