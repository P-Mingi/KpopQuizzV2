// CARDS-UPGRADE-1 (ORCH, review R3-2): what a stranger with an invite link sees is said where the player makes the link, in the Help answer "Who can see
// my collection?" and on the player page, and only while the flag of the feature is on; off, the texts are today's word for word.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { helpData } from '@/lib/kpopcards/help-data';
import { UPGRADE_FLAGS_OFF } from '@/lib/kpopcards/upgrade-contract';

import { INVITE_SEEN } from './rhythm-invite';

const read = (p: string): string => readFileSync(join(__dirname, p), 'utf8');
const who = (invites: boolean): string => helpData({ ...UPGRADE_FLAGS_OFF, invites }).faq.find((x) => x.q === 'Who can see my collection?')!.a;
const TODAY = 'Your nickname, level, completion, three starred cards and badges are public in the ranking. Your wishlist is visible to your friends only. There is no chat.';

describe('what the page of an invite link shows, said to the player', () => {
  it('the invite card says it under the link', () => {
    expect(INVITE_SEEN).toBe('Anyone with this link sees your nickname and up to three of your cards, and can add you as a friend.');
    expect(read('rhythm-invite.tsx')).toContain('<p className="why" id="kcu-invite-who">{INVITE_SEEN}</p>');
  });

  it('the Help answer says it with invites on, and is today\'s with invites off', () => {
    expect(who(false)).toBe(TODAY);
    expect(who(true)).toContain('Anyone who has your invite link sees your nickname and up to three of your cards on the page of that link');
    expect(who(true)).toContain('your starred cards first, then your rarest');
  });

  it('the order it names is the order of cards_invite_peek (137): starred first, then the rarest', () => {
    const sql = readFileSync(join(__dirname, '../../../../../docs/pending-migrations/cards/137-invites.sql'), 'utf8');
    expect(sql).toContain("order by o.favorite desc, array_position(array['C', 'U', 'R', 'SR', 'UR', 'L'], c.rarity) desc");
  });

  it('the player page names the showcase with collector on (toploaders may replace the starred cards), today\'s line off', () => {
    const src = read('ranking-view.tsx');
    expect(src).toContain('Only the nickname, the level, the three cards of the showcase and the badges are public.');
    expect(src).toContain('Only the nickname, the level, three starred cards and the badges are public.');
  });

  it('no dash, no ellipsis, no emoji in the new lines', () => {
    for (const t of [INVITE_SEEN, who(true)]) {
      expect(t).not.toMatch(/[\u2014\u2013\u2026]/);
      expect(t).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });
});
