import { describe, expect, it } from 'vitest';

import { showsPassportLink } from './profile-card';

import type { CmProfileCard } from '@/lib/community/contract.types';

const card = (o: Partial<CmProfileCard> & { adult?: boolean }): CmProfileCard & { adult?: boolean } => ({
  author: { id: 'u', handle: 'mira_reads', name: 'Mira', avatar: null, flair: null }, level: null, since: null, bias: null, badges: [], bio: null, ...o,
}) as CmProfileCard;

describe('showsPassportLink: the passport page shows a bio to everyone, so only a card that proves 18+ links to it', () => {
  it('no card yet, or a failed read: no link', () => expect(showsPassportLink(null)).toBe(false));
  it('a card without a bio (every fan aged 15 to 17 looks like this): no link', () => expect(showsPassportLink(card({}))).toBe(false));
  it('a card with a bio (returned only for an adult): link', () => expect(showsPassportLink(card({ bio: 'I stan too many groups.' }))).toBe(true));
  it('adult: true: link', () => expect(showsPassportLink(card({ adult: true }))).toBe(true));
});
