// KpopCards: the data of the Help page (how it works, questions, the rules in numbers). One source for the server route and the mock.
import { adsPerDay } from '../cards/flags';
import { CRAFT_COST, RARITY_LABEL } from '../cards/rules';
import { upgradeFlags } from '../cards/upgrade-flags';

import { KC } from './contract';
import { dupBiasExempt, dupBiasRule } from './dup-text';
import { COPY_SHARDS, FULL_ART_GUARANTEE_PACKS, INVITE, MY_GROUP, WAIT_GAME, WELCOME_GIFTS } from './upgrade-contract';

import type { HelpData } from './contract';
import type { UpgradeFlags } from './upgrade-contract';

const RARITY_ORDER = ['C', 'U', 'R', 'SR', 'UR', 'L'] as const;

/** "Standard 100, Stage 150, ..." for every rarity that has a craft price (the constants of lib/cards/rules.ts, which follow 133-craft-prices.sql). */
export const craftPriceLine = (): string => RARITY_ORDER.filter((r) => CRAFT_COST[r] !== undefined).map((r) => `${RARITY_LABEL[r]} ${CRAFT_COST[r]}`).join(', ');

/** True once the Full Art card can be crafted (133 moved CRAFT_COST; before it, a Full Art only comes from packs). */
export const fullArtCraftable = (): boolean => CRAFT_COST.L !== undefined;

/** "Standard 1, Stage 2, ..." what one copy of each edition gives (COPY_SHARDS, the SHARDS of lib/cards/rules.ts). */
export const copyShardsLine = (): string => RARITY_ORDER.map((r) => `${RARITY_LABEL[r]} ${COPY_SHARDS[r]}`).join(', ');

/** The Full Art guarantee (owner decision 4; 132-open-upgrade.sql). It follows the SQL, not a flag. */
export const fullArtGuaranteeText = (): string =>
  `Every ${FULL_ART_GUARANTEE_PACKS}th pack since your last pack with a ${RARITY_LABEL.L} card has a ${RARITY_LABEL.L} card as its fifth card. It is a ${RARITY_LABEL.L} card you wished for and do not own, if there is one, else one you are missing, else any. Crafting a card does not move the count.`;

/** What a craft costs: free shards only, so shards from ads never craft. */
export const craftText = (): string =>
  `A card you are missing can be crafted with free shards: ${craftPriceLine()}.${fullArtCraftable() ? '' : ` ${RARITY_LABEL.L} only comes from packs.`} Shards from ads never craft.`;

const sum = (k: 'packs' | 'shards'): number => WELCOME_GIFTS.reduce((a, g) => a + g[k], 0);

/** NET_CARDS_RHYTHM: My group, the group pack and the starter set. Days are local days (the zone of your browser). */
export const myGroupText = (): string =>
  `Choose a group with at least ${MY_GROUP.minCardsInPacks} cards in packs (no soloists). Once a local day you get one free pack of that group, with two of its five cards from the group. It does not use a pack from your stack. You can change group once every ${MY_GROUP.changeEveryDays} days, and the first choice is free. The starter set is a Standard card of each member and of the group itself: finish it for ${MY_GROUP.starterRewardPacks} packs, once per group.`;

/** NET_CARDS_RHYTHM: the welcome week. */
export const welcomeText = (): string =>
  `Seven one-time gifts, one for each local day you play: ${sum('packs')} packs and ${sum('shards')} free shards in all. The days do not have to follow each other, and the week never starts again.`;

/** NET_CARDS_RHYTHM: Play while you wait. */
export const waitText = (): string =>
  `When your stack is empty you can guess the idol of one of your own cards: a blurred photo, ${WAIT_GAME.options} names and ${WAIT_GAME.seconds} seconds. You get ${WAIT_GAME.roundsPerLocalDay} rounds a local day, a started round counts, and a right answer in time gives ${WAIT_GAME.rewardShards} free shards.`;

/** NET_CARDS_INVITES: the invite link. */
export const inviteText = (): string =>
  `Your invite link makes friends in both directions and replaces the one-time code. You have one link at a time, up to ${INVITE.linkUseCap} friends per link (${KC.FRIENDS_MAX} friends in all), and you can turn it off and make a new one, up to ${INVITE.newLinksPerDay} new links a day. The page of the link shows your nickname and up to 3 of your cards. When a new player (account at most ${INVITE.newPlayerHours} hours old) opens a pack, you both get ${INVITE.rewardPacks} pack, up to ${INVITE.rewardCap} times for you. There is no chat.`;

/** NET_CARDS_AUTO_SHARDS: duplicates become shards when a pack is opened, and the one-time conversion (UX-1 GLOSS2: one noun, "duplicate"). */
export const copiesText = (): string =>
  `Duplicates become shards when you open them: ${copyShardsLine()}. A duplicate from a pack you opened with shards from ads gives shards from ads, any other duplicate gives free shards. A locked card keeps its duplicates. The duplicates you hold today can be converted once, after you review the list and pick the cards: the ones you leave out stay, and you can still recycle them.`;

export function helpData(flags: UpgradeFlags = upgradeFlags()): HelpData {
  const ads = adsPerDay();
  return {
    how: [
      { title: 'Open a pack', text: `Every ${KC.PERIOD_MIN} minutes a free pack of 5 cards lands in your stack, which holds ${KC.STACK_CAP}. Tap the pack to rip it open. If you choose, a rewarded ad gives ${KC.AD_SHARDS} shards, up to ${ads} a day.` },
      { title: 'Choose your pack', text: 'Pick All idols, Girl groups, Boy groups or Soloists. The pack of the day is one group, free once a day.' },
      { title: 'Golden packs and the Gold guarantee', text: `Every ${KC.GOLDEN_EVERY}th pack is golden and its fifth card is Holo or better. A Gold card is sure by the ${KC.GOLD_BY_PACK}th pack.` },
      { title: `${RARITY_LABEL.L} guarantee`, text: fullArtGuaranteeText() },
      { title: 'Shards', text: `${flags.autoShards ? 'Duplicates turn into shards when you open them.' : 'Duplicates recycle into shards.'} ${KC.SHARD_PACK} shards open a pack. ${craftText()} Shards from ads open packs only, and the cards in those packs stay with you.` },
      { title: 'Collect and compare', text: 'Finish groups and sets for reward packs, climb the level every 10 cards, and compare completion with friends. Nobody can buy a pack for money.' },
    ],
    faq: [
      { q: 'Is it free?', a: 'Yes. Packs come from the timer, the pack of the day, sets and the weekly list. No pack is sold for money.' },
      { q: 'Why does an idol have fewer editions than another?', a: 'Each edition uses its own free photo, taken on a different day. When another free photo is approved, the next edition is issued.' },
      { q: 'How often do I get a card I already own?', a: `${dupBiasRule()} ${dupBiasExempt()}` },
      { q: 'What happens to my duplicates?', a: flags.autoShards ? copiesText() : 'You can recycle them into shards. One copy of every card stays, locked cards are never recycled, and Gold and Full Art duplicates are never recycled in bulk.' },
      { q: 'What does the lock do?', a: 'A locked card can never be recycled by mistake.' },
      { q: 'Who can see my collection?', a: flags.invites
        ? 'Your nickname, level, completion, three showcase cards and badges are public in the ranking. Anyone who has your invite link sees your nickname and up to three of your cards on the page of that link: your starred cards first, then your rarest. Your wishlist is visible to your friends only. There is no chat.'
        : 'Your nickname, level, completion, three starred cards and badges are public in the ranking. Your wishlist is visible to your friends only. There is no chat.' },
      { q: 'How do I add a friend?', a: flags.invites ? inviteText() : 'Make a one-time code in the Ranking tab and send it to your friend. The code works once and expires after 24 hours.' },
      { q: 'What is "Still there?"', a: 'If you have done nothing for two hours, the timer waits until you tap back in. It never takes a pack from you.' },
      ...(flags.rhythm ? [
        { q: 'What is My group?', a: myGroupText() },
        { q: 'What is the welcome week?', a: welcomeText() },
        { q: 'What is Play while you wait?', a: waitText() },
      ] : []),
    ],
    rules: { stackCap: KC.STACK_CAP, periodMinutes: KC.PERIOD_MIN, timerPerDay: KC.TIMER_PER_DAY, goldByPack: KC.GOLD_BY_PACK, goldenEvery: KC.GOLDEN_EVERY, shardPack: KC.SHARD_PACK, adsPerDay: ads },
    reportRoles: [{ id: 'person', label: 'I am in the photo' }, { id: 'photographer', label: 'I took the photo' }, { id: 'agency', label: 'I represent the person or the agency' }, { id: 'other', label: 'Something else' }],
    creditsNote: 'Every card photo is free-licensed and credited on the back of the card and in Credits.',
  };
}
