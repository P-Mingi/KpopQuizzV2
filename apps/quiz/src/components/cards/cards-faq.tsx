// KpopCards: the Help tab (/kpopcards/help): the v6 prototype's page: three steps, then eleven questions in plain English (a list of details), then the credits.
// A server component: the text is in the HTML the server sends, under real headings. Every answer states what the code does, with the numbers taken from
// lib/cards/rules.ts. No FAQPage JSON-LD (the pages are closed to search engines while the hub is private).
import Link from 'next/link';

import { adRewardMode } from '@/lib/cards/ad-reward';
import { SLOT_RE } from '@/lib/cards/ads';
import { adsPerDay, cardsAdsOn, cardsAdsPublicOn } from '@/lib/cards/flags';
import { kcPath } from '@/lib/cards/kc-paths';
import { ACCOUNT_LINE } from '@/lib/cards/glossary';
import { AD_SHARDS, RARITY_LABEL, SHARDS, SHARD_PACK_COST, TIMER_PACKS_PER_DAY } from '@/lib/cards/rules';
import { upgradeFlags } from '@/lib/cards/upgrade-flags';
import { KC } from '@/lib/kpopcards/contract';
import { editionCount } from '@/lib/kpopcards/seo';
import { dupBiasExempt, dupBiasRule } from '@/lib/kpopcards/dup-text';
import { copiesText, craftText, fullArtGuaranteeText, inviteText, myGroupText, waitText, welcomeText } from '@/lib/kpopcards/help-data';
import { UPGRADE_FLAGS_OFF } from '@/lib/kpopcards/upgrade-contract';

import type { UpgradeFlags } from '@/lib/kpopcards/upgrade-contract';

import { LocalReset } from './local-reset';
import { REMOVAL_PROMISE } from './report-form';

// The stack of KpopCards holds KC.STACK_CAP packs; CAP of lib/cards/rules.ts is the old Bunnyverse Cards stack of 5.
const CAP = KC.STACK_CAP;

/** The packs a day a rewarded ad can give (CARDS_AD_PACKS_PER_DAY, default 3), read when the page renders. */
function AdsAnswer(): React.ReactElement {
  return <>Only if you choose: a rewarded ad gives 1 pack, up to {adsPerDay()} a day. Packs and cards won this way cannot be traded or given. Ads never show in front of a pack.</>;
}

export interface FaqItem { id: string; q: string; a: React.ReactNode }

const shardLine = (['C', 'U', 'R', 'SR', 'UR', 'L'] as const).map((r) => `${RARITY_LABEL[r]} ${SHARDS[r]}`).join(', ');

/** ADS-READY-1: the answer to "Why are there ads?". By default a rewarded ad gives AD_SHARDS kept shards, up to the rewarded ads a day (CARDS_AD_REWARDS_PER_DAY,
 * else CARDS_AD_PACKS_PER_DAY, default 3), read when the page renders. With CARDS_AD_REWARD=pack (the emergency lever) an ad gives one pack, and the answer is
 * AdsAnswer above. AdsAnswer keeps its own lines so the kpopquiz.org patch can edit its sentence without touching this one (owner decision of 2026-12-08, point 2). */
function AdRewardAnswer(): React.ReactElement {
  return <><RewardAnswer />{binderBannerOn() ? ' The binder also shows one banner, marked Advertisement.' : null}</>;
}

/** True when the server shows the banner of the binder pages: the same three settings as adsContext (lib/cards/ads.ts). */
const binderBannerOn = (): boolean => cardsAdsOn() && cardsAdsPublicOn() && SLOT_RE.test(process.env.NEXT_PUBLIC_CARDS_BANNER_SLOT ?? '');

function RewardAnswer(): React.ReactElement {
  if (adRewardMode({ CARDS_AD_REWARD: process.env.CARDS_AD_REWARD }) === 'pack') return <AdsAnswer />;
  return <>Only if you choose: a rewarded ad gives {AD_SHARDS} shards, up to {adsPerDay()} a day. Shards from ads open packs only, and the cards in those packs can&apos;t be traded or sold. Ads never show in front of a pack.</>;
}

/** The questions of the Help page for the given flags (CARDS-UPGRADE-1). With every flag off these are the eleven questions of today; a question about a flagged
 * feature, and the lines that a flag makes untrue (extra copies, the friend code), show only when its flag is on. The Full Art guarantee, the prices and the bias
 * follow the SQL, not a flag (contract 6.4), so they are always here. */
export function faqFor(flags: UpgradeFlags): readonly FaqItem[] {
  return [
    { id: 'free', q: 'Is it free?', a: <>Yes. Packs are never sold, and cards can&apos;t be sold or turned into money. The game pays for itself with a few ads on bunnyverse.org.</> },
    { id: 'account', q: 'Do I need an account?', a: <>Not to try it: anyone can open one free pack. To keep cards and get a pack every {KC.PERIOD_MIN} minutes, sign in. {ACCOUNT_LINE.slice(0, -1)}: Google, Discord or an email link. KpopCards is for players aged 15 and up.</> },
    { id: 'crypto', q: 'Is there crypto, NFTs or a marketplace?', a: <>No. Cards have no money value, there is no market and no auction, and no card is ever numbered to look scarce.</> },
    {
      id: 'odds', q: 'How do the odds work?',
      a: <>Each card is drawn on its own with the <Link href={kcPath.odds}>odds</Link> of the lobby, the same for everyone. The fifth card is Stage or better. {dupBiasRule()} {dupBiasExempt()} <b><Link href={kcPath.odds}>{RARITY_LABEL.UR} guarantee</Link>:</b> if {KC.GOLD_BY_PACK - 1} packs in a row bring nothing {RARITY_LABEL.UR} or better, the fifth card of pack {KC.GOLD_BY_PACK} is {RARITY_LABEL.UR}. <b><Link href={kcPath.odds}>{RARITY_LABEL.L} guarantee.</Link></b> {fullArtGuaranteeText()}</>,
    },
    {
      id: 'shards', q: 'What are shards?',
      a: <>{flags.autoShards ? <>A copy of a card you already own turns into shards when you open it: {shardLine}.</> : <>Duplicates become shards when you recycle them: {shardLine}.</>} {SHARD_PACK_COST} shards open a pack. {craftText()} Shards from ads ({AD_SHARDS} an ad) only open packs, and the cards in those packs stay with you.</>,
    },
    {
      id: 'locked', q: 'Why is a card locked?',
      a: <>Each edition uses its own free photo, from a different day. An idol with 3 free photos has 3 editions, from Standard up. An idol joins packs with 2 photos, and a new edition opens as soon as another photo is approved.</>,
    },
    { id: 'half', q: 'What is a half card?', a: <>Group photos are split into two cards, 1/2 and 2/2, so the faces stay big. When you own one half, the same edition gives you the other half.</> },
    {
      id: 'photos', q: 'Where do the photos come from?',
      a: <>Only photos under a free licence, mostly from Wikimedia Commons, with everyone in them 18 or older on the day. The author and licence are on every card and on the credits page. <b>Report a photo</b> and it leaves the game within 48 hours. {REMOVAL_PROMISE}</>,
    },
    { id: 'ads', q: 'Why are there ads?', a: <AdRewardAnswer /> },
    {
      id: 'notify', q: 'Will it send me notifications?',
      a: <>Only if you turn them on: one when your stack of {CAP} is full, never between 22:00 and 08:00 in your time zone. The timer gives up to {TIMER_PACKS_PER_DAY} packs a day, so leaving a tab open all day brings nothing more.</>,
    },
    { id: 'home', q: 'Can I put it on my home screen?', a: <>Yes. On iPhone, tap Share and then Add to Home Screen. On Android, open the browser menu and tap Install app.</> },
    ...(flags.autoShards ? [{ id: 'copies', q: 'What happens to my duplicates?', a: <>{copiesText()}</> }] : []),
    ...(flags.rhythm ? [
      { id: 'group', q: 'What is My group?', a: <>{myGroupText()}</> },
      { id: 'welcome', q: 'What is the welcome week?', a: <>{welcomeText()}</> },
      { id: 'wait', q: 'What is Play while you wait?', a: <>{waitText()}</> },
    ] : []),
    ...(flags.invites ? [{ id: 'invite', q: 'How do I invite a friend?', a: <>{inviteText()}</> }] : []),
  ];
}

/** The questions with every flag off: today's eleven (pinned by cards-lot3-ui.test.ts). */
export const FAQ: readonly FaqItem[] = faqFor(UPGRADE_FLAGS_OFF);

const Chev = (): React.ReactElement => <svg className="ico chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>;

export function CardsFaq({ children, flags = upgradeFlags() }: { children?: React.ReactNode; flags?: UpgradeFlags }): React.ReactElement {
  return (
    <>
      <div className="steps" aria-labelledby="faq-how">
        <div className="stepc"><span className="n">1</span><b>Open</b><p>A free pack every {KC.PERIOD_MIN} minutes, up to {CAP} waiting. <LocalReset before="The stack fills up again at " after=", your time." fallback="The stack fills up again once a day." /></p></div>
        <div className="stepc"><span className="n">2</span><b>Collect</b><p>Every idol has up to {editionCount()} editions, from {RARITY_LABEL.C} to {RARITY_LABEL.L}, and each edition uses its own photo.</p></div>
        <div className="stepc"><span className="n">3</span><b>Complete</b><p>Sets and the weekly list give packs. Duplicates turn into shards, and shards craft the cards you miss.</p></div>
      </div>
      {children}
      <h2 id="faq-q">Questions</h2>
      <div className="faq" id="faq">
        {faqFor(flags).map((f, i) => (
          <details key={f.id} id={`faq-${f.id}`} {...(i === 0 ? { open: true } : {})}>
            <summary>{f.q}<Chev /></summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
    </>
  );
}
