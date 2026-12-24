// CM-8: the drafts say what the direct message and cover photo code does, and no more. Each sentence below is tied to a source: the DM handlers and SQL (CM-DM01, CM-DM02: retention in cm_dm_purge,
// the report snapshot of 20 messages, the export of own messages only, ids-only Realtime signals) and the cover routes and SQL (AM05: private bucket, 72 hours, the hourly sweep, no end date for the record rows).
// A text that explains how a rule could be got around, or that names a mechanism that depends on an age, is a failure here.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { COMMUNITY_PRIVACY_SECTIONS } from './privacy';
import { COMMUNITY_TERMS_SECTIONS } from './terms';

const DOC = readFileSync(fileURLToPath(new URL('../../../../../../docs/community/LEGAL-DRAFTS.md', import.meta.url)), 'utf8');
const section = (h: string): string => COMMUNITY_PRIVACY_SECTIONS.find((s) => s.heading === h)!.paragraphs.join('\n');
const dm = section('The community: direct messages');
const photos = section('The community: photos on posts');
const live = section('The community: live updates');
const terms = COMMUNITY_TERMS_SECTIONS.flatMap((s) => s.paragraphs).join('\n');
const all = [dm, photos, live, terms].join('\n');

describe('direct messages in the privacy draft', () => {
  it('says what is kept, who can read, and that nobody else can browse', () => {
    expect(dm).toContain('For each direct message we keep its text, sticker or card, its date and its conversation.');
    expect(dm).toContain('Only the two people in a conversation can read it. Our staff cannot browse conversations.');
    expect(dm).toContain('We do not keep the signal that shows that someone is typing.');
  });
  it('says there are no photos or files, and that a request may never be seen', () => {
    expect(dm).toContain('You cannot send a photo or a file in a direct message.');
    expect(dm).toContain("A request may never be seen by the other person");
    expect(dm).toContain('You can send one text message until the other person accepts, with no sticker and no card.');
  });
  it('says the filter runs before the send, that a refusal is not saved but for the child risk evidence, and that a flagged message is sent and filed', () => {
    expect(dm).toContain('Before a direct message is sent, our filter checks the text automatically');
    expect(dm).toContain('A refused message is not sent and is not saved, except a refused text that may put a child at risk');
    expect(dm).toContain('A message that the filter only flags is sent, and a copy can also be filed as a report');
    expect(dm).toContain('The filter decides by automated means.');
  });
  it('says a report sends the message and up to 20 before it, hides nothing alone, and the serious ones are under a legal hold with no end date', () => {
    expect(dm).toContain('that message and up to 20 messages before it in the conversation');
    expect(dm).toContain('A report of a direct message hides nothing on its own: a moderator decides.');
    expect(dm).toContain('the messages are kept under a legal hold, and we have not set an end date for it');
  });
  it('gives the retention of cm_dm_purge: 90 days, 183 for a hidden text, 30 for an unsent text and an unanswered friend request', () => {
    expect(dm).toContain('A direct message is deleted 90 days after it was sent, unless it is under a legal hold or a moderator hid it.');
    expect(dm).toContain('its text is erased 183 days later');
    expect(dm).toContain('its text is erased 30 days later');
    expect(dm).toContain('A friend request that was not accepted is deleted 30 days after it was answered, or after it was sent if nobody answered.');
  });
  it('says what an account deletion and the export do', () => {
    expect(dm).toContain('the text, stickers and cards of your direct messages are erased and your reactions are deleted');
    expect(dm).toContain('It never includes the words of the other person.');
  });
  it('the 90 days appear in the direct messages section and nowhere else', () => {
    expect(dm.match(/\b90 days\b/g)?.length).toBe(1);
    expect([photos, live, terms].some((t) => /\b90 days\b/.test(t))).toBe(false);
    expect(COMMUNITY_PRIVACY_SECTIONS.filter((s) => s.heading !== 'The community: direct messages').flatMap((s) => s.paragraphs).some((p) => /\b90 days\b/.test(p))).toBe(false);
  });
});

describe('cover photos in the privacy draft', () => {
  it('says the check runs on our server, a refusal is not stored, and a photo waits in a private store for a moderator', () => {
    expect(photos).toContain('The check does not send your photo to any other service.');
    expect(photos).toContain('A photo that the tool refuses is not stored');
    expect(photos).toContain('it can wait in a private store, which only our server and our moderators can reach');
    expect(photos).toContain('It is shown only after a moderator approves it');
    expect(photos).toContain('If nobody answers within 72 hours, the photo is never shown.');
  });
  it('says the sweep is hourly and the record has no end date, with the fingerprint of a refused photo', () => {
    expect(photos).toContain('deleted from our storage by a sweep that runs every hour');
    expect(photos).toContain('We keep the fingerprint of a refused photo so that the same photo is not accepted again. We have not set an end date for these records.');
  });
});

describe('live updates', () => {
  it('a direct message signal carries numbers and never the text', () => {
    expect(live).toContain('only a signal made of numbers, the conversation and the message, never the text');
  });
});

describe('what the legal texts must not say', () => {
  it('no text explains a mechanism of the age rules or of the filter', () => {
    for (const w of [/ghost/i, /shadow/i, /15 to 17/, /\badults?\b/i, /\bminors?\b/i, /get around/i, /bypass/i, /evade/i]) expect(all, String(w)).not.toMatch(w);
  });
  it('no Discord text is shown: the code that sends alerts is not in this branch', () => {
    expect(all).not.toMatch(/discord/i);
    expect(DOC).toContain('NON AFFICHÉ');
  });
  it('the French doc lists the open points of the lot (10 to 18) and the DM and photo blocks it shows', () => {
    for (const n of [10, 11, 12, 13, 14, 15, 16, 17, 18]) expect(DOC).toMatch(new RegExp(`\\n${n}\\. `));
    expect(DOC).toContain('#### The community: direct messages');
    expect(DOC).toContain('#### The community: photos on posts');
    expect(DOC).toContain('#### The community: live updates');
  });
});
