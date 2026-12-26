// CARDS-UPGRADE-1 lane H: the Help texts of the lot. With every flag off the Help page is today's (eleven questions); the questions and lines of a flagged
// feature show only with their flag; the Full Art guarantee, the prices and the craft line follow the SQL (contract 6.4) and are always there. Every number
// comes from the constants (rules.ts, upgrade-contract.ts), never typed in the text.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { CRAFT_COST, RARITY_LABEL } from '@/lib/cards/rules';
import { helpData } from '@/lib/kpopcards/help-data';
import { COPY_SHARDS, FULL_ART_GUARANTEE_PACKS, INVITE, MY_GROUP, UPGRADE_FLAGS_OFF, WAIT_GAME, WELCOME_GIFTS } from '@/lib/kpopcards/upgrade-contract';

import { CardsFaq, FAQ, faqFor } from './cards-faq';

import type { UpgradeFlags } from '@/lib/kpopcards/upgrade-contract';

const ON: UpgradeFlags = { v7Opening: true, rhythm: true, autoShards: true, invites: true, collector: true, newTypes: true };
const DASH = /[\u2014\u2013\u2026]/;
const text = (html: string): string => html.replace(/<[^>]+>/g, '').replace(/&#x27;|&#39;/g, "'");
const html = (flags: UpgradeFlags): string => text(renderToStaticMarkup(createElement(CardsFaq, { flags })));

describe('every flag off: today\'s Help questions', () => {
  it('the eleven questions, and nothing of a flagged feature', () => {
    expect(FAQ).toHaveLength(11);
    expect(faqFor(UPGRADE_FLAGS_OFF).map((f) => f.q)).toEqual(FAQ.map((f) => f.q));
    const t = html(UPGRADE_FLAGS_OFF);
    expect(t).not.toMatch(/My group|welcome week|Play while you wait|invite link/);
    // UX-1 GLOSS (prototype B, W6): one noun, duplicates
    expect(t).toContain('Duplicates become shards when you recycle them');
    expect(t).not.toMatch(/[Ee]xtra cop|Bunnyverse account|demo pack/);
    expect(t).toContain("Not to try it: anyone can open one free pack. To keep cards and get a pack every 10 minutes, sign in. It's the same free account on KpopQuiz and KpopCards: Google, Discord or an email link.");
    expect(t).not.toContain('aged 15');
    expect(helpData(UPGRADE_FLAGS_OFF).faq).toHaveLength(8);
    expect(JSON.stringify(helpData(UPGRADE_FLAGS_OFF))).not.toMatch(/My group|welcome week|Play while you wait|invite link/);
  });
});

describe('what follows the SQL, always there', () => {
  const t = html(UPGRADE_FLAGS_OFF);
  it('the Full Art guarantee, with its number from the constant', () => {
    expect(t).toContain(`${RARITY_LABEL.L} guarantee. Every`);
    expect(t).toContain(`Every ${FULL_ART_GUARANTEE_PACKS}th pack since your last pack with a ${RARITY_LABEL.L} card`);
    expect(t).toContain('Crafting a card does not move the count');
    expect(JSON.stringify(helpData(UPGRADE_FLAGS_OFF).how)).toContain(`Every ${FULL_ART_GUARANTEE_PACKS}th pack`);
  });
  it('the craft prices come from CRAFT_COST, free shards only, and Full Art craftable only when it has a price', () => {
    const line = (['C', 'U', 'R', 'SR', 'UR', 'L'] as const).filter((r) => CRAFT_COST[r] !== undefined).map((r) => `${RARITY_LABEL[r]} ${CRAFT_COST[r]}`).join(', ');
    expect(t).toContain(`crafted with free shards: ${line}.`);
    expect(t).toContain('Shards from ads never craft');
    expect(t.includes(`${RARITY_LABEL.L} only comes from packs`)).toBe(CRAFT_COST.L === undefined);
  });
});

describe('a flag adds its lines, and only its own', () => {
  it('rhythm: My group, the welcome week and Play while you wait, from the constants', () => {
    const t = html({ ...UPGRADE_FLAGS_OFF, rhythm: true });
    expect(t).toContain('What is My group?');
    expect(t).toContain(`at least ${MY_GROUP.minCardsInPacks} cards in packs`);
    expect(t).toContain(`once every ${MY_GROUP.changeEveryDays} days`);
    expect(t).toContain(`finish it for ${MY_GROUP.starterRewardPacks} packs`);
    expect(t).toContain(`${WELCOME_GIFTS.reduce((a, g) => a + g.packs, 0)} packs and ${WELCOME_GIFTS.reduce((a, g) => a + g.shards, 0)} free shards`);
    expect(t).toContain(`${WAIT_GAME.options} names and ${WAIT_GAME.seconds} seconds`);
    expect(t).toContain(`${WAIT_GAME.roundsPerLocalDay} rounds a local day`);
    expect(t).toContain(`gives ${WAIT_GAME.rewardShards} free shards`);
    expect(t).not.toMatch(/invite link/);
    expect(faqFor({ ...UPGRADE_FLAGS_OFF, rhythm: true })).toHaveLength(14);
    expect(helpData({ ...UPGRADE_FLAGS_OFF, rhythm: true }).faq.map((f) => f.q)).toEqual(expect.arrayContaining(['What is My group?', 'What is the welcome week?', 'What is Play while you wait?']));
  });
  it('autoShards: duplicates turn into shards at once, and the one-time conversion is told (UX-1 GLOSS2: one noun)', () => {
    const t = html({ ...UPGRADE_FLAGS_OFF, v7Opening: true, autoShards: true });
    expect(t).toContain('Duplicates become shards when you open them');
    expect(t).not.toContain('Duplicates become shards when you recycle them');
    expect(t).toContain('What happens to my duplicates?');
    expect(t).toContain(`Standard ${COPY_SHARDS.C}, Stage ${COPY_SHARDS.U}, Holo ${COPY_SHARDS.R}, Era ${COPY_SHARDS.SR}, Gold ${COPY_SHARDS.UR}, Full Art ${COPY_SHARDS.L}`);
    expect(t).toContain('can be converted once');
    expect(t).toContain('A locked card keeps its duplicates');
    expect(helpData({ ...UPGRADE_FLAGS_OFF, autoShards: true }).faq.find((f) => f.q === 'What happens to my duplicates?')?.a).toContain('converted once');
  });
  it('invites: the link replaces the one-time code in the Help data, with its numbers from INVITE', () => {
    const t = html({ ...UPGRADE_FLAGS_OFF, invites: true });
    expect(t).toContain('How do I invite a friend?');
    expect(t).toContain(`up to ${INVITE.linkUseCap} friends per link`);
    expect(t).toContain(`up to ${INVITE.newLinksPerDay} new links a day`);
    expect(t).toContain(`at most ${INVITE.newPlayerHours} hours old`);
    expect(t).toContain(`up to ${INVITE.rewardCap} times`);
    expect(t).toContain('There is no chat');
    const q = helpData({ ...UPGRADE_FLAGS_OFF, invites: true }).faq.find((f) => f.q === 'How do I add a friend?');
    expect(q?.a).toContain('invite link');
    expect(q?.a).not.toContain('expires after 24 hours');
  });
  it('no dash, no ellipsis, no retired word, in any flag state', () => {
    for (const f of [UPGRADE_FLAGS_OFF, ON]) {
      expect(html(f)).not.toMatch(DASH);
      expect(JSON.stringify(helpData(f))).not.toMatch(DASH);
      expect(html(f)).not.toMatch(/Something shines/);
    }
  });
  // Spec change (24/12 night): no screen names an age; the terms of the hub carry it.
  it('no age line on the FAQ', () => {
    expect(html(ON)).not.toMatch(/aged 15|15 and up/);
  });
});
