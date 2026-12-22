// Run O1, lot (d), lane H1: the body of bunnyverse.org/privacy, also served by the bunnyverse.org/anime build (canonical bunnyverse.org). It renders
// PRIVACY_SECTIONS (lib/site/hub/network-page.ts), every string a copy key privacy.* (copy/hub/h1.ts), the names from the registry.
// While the network is closed (INDEXING_OPEN false) it carries a visible "Draft" banner and no date; once it is open it has neither
// the banner nor a draft look, and prints the launch date (NET_LAUNCH_DATE). The "What your passport shares" block is the one of the
// network page.
import { Fragment } from 'react';

import { HubShares } from '@/components/hub/hub-shares';
import { UxPage } from '@/components/ux-v1/page';
import { limitedAdsOn } from '@/lib/cards/ads';
import { upgradeFlags } from '@/lib/cards/upgrade-flags';
import { legalDraftsOn } from '@/lib/community/flags';
import { fill, fillSections, legalNamesFor } from '@/lib/community/legal/names';
import { COMMUNITY_PRIVACY_SECTIONS, PRIVACY_ADS_AGE, PRIVACY_CHILDREN } from '@/lib/community/legal/privacy';
import { HUB_EMAIL, PRIVACY_REVISED_UPGRADE, ht } from '@/lib/site/hub/copy';
import { POLICY_CLASS, PRIVACY_PAGE, privacyAdsFor, privacySectionsFor, PRIVACY_SECTIONS, signInItems } from '@/lib/site/hub/network-page';
import { formatLaunchDate, INDEXING_OPEN } from '@/lib/site/indexing';
import { SITE } from '@/lib/site/registry';

import type { PrivacyBlock, PrivacyKey, PrivacySection, PrivacyUpKey } from '@/lib/site/hub/network-page';

// Bunnyverse: this build's base path, inlined by Next at build time ('' on kpop and hub, so the code is today's; '/anime' on the anime build).
const BASE_PATH = process.env.__NEXT_ROUTER_BASEPATH || '';

/** CM-1b MOD4 and MOD5: with NET_COMMUNITY on, the lines the community text replaces (a copy key and its new text). Empty with the flag off. */
type Swap = Readonly<Partial<Record<PrivacyKey | PrivacyUpKey, string>>>;

/** A copy line with the hub mailbox turned into a mailto link. */
function Text({ k, swap }: { k: PrivacyKey | PrivacyUpKey; swap?: Swap | undefined }): React.ReactElement {
  const parts = (swap?.[k] ?? ht(k)).split(HUB_EMAIL);
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 ? <a href={`mailto:${HUB_EMAIL}`}>{HUB_EMAIL}</a> : null}
        </span>
      ))}
    </>
  );
}

function Block({ block, swap }: { block: PrivacyBlock; swap?: Swap | undefined }): React.ReactElement {
  if (block.kind === 'shares') return <HubShares />;
  if (block.kind === 'legal') return <p className={`${POLICY_CLASS}-prose`}>{ht(block.key)} <a href={`${BASE_PATH}/legal`}>{ht(block.link)}</a></p>;
  if (block.kind === 'signins') return <ul className={`${POLICY_CLASS}-prose-list`}>{signInItems().map((item) => <li key={item.id}>{item.text}</li>)}</ul>;
  if (block.kind === 'list') return <ul className={`${POLICY_CLASS}-prose-list`}>{block.keys.map((k) => <li key={k}><Text k={k} swap={swap} /></li>)}</ul>;
  return <p className={`${POLICY_CLASS}-prose`}><Text k={block.key} swap={swap} /></p>;
}

function Section({ section, swap }: { section: PrivacySection; swap?: Swap | undefined }): React.ReactElement {
  return (
    <section className={`ux-sec ${POLICY_CLASS}-policy`}>
      <h2 className={`${POLICY_CLASS}-policy-h`}>{ht(section.title)}</h2>
      {section.blocks.map((b, i) => <Block key={i} block={b} swap={swap} />)}
    </section>
  );
}

/** The community sections: one section per heading, the same classes as the sections above. */
function CommunitySection({ heading, paragraphs }: { heading: string; paragraphs: readonly string[] }): React.ReactElement {
  return (
    <section className={`ux-sec ${POLICY_CLASS}-policy`}>
      <h2 className={`${POLICY_CLASS}-policy-h`}>{heading}</h2>
      {paragraphs.map((t, i) => <p key={i} className={`${POLICY_CLASS}-prose`}>{t}</p>)}
    </section>
  );
}

export function HubPrivacy(): React.ReactElement {
  // Closed: a draft, no date. Open: no banner, and the date line when NET_LAUNCH_DATE is a real date (the build fails without it,
  // see generateMetadata of the page).
  const draft = !INDEXING_OPEN;
  const date = INDEXING_OPEN ? formatLaunchDate(process.env.NET_LAUNCH_DATE) : null;
  // CARDS-UPGRADE-1 (review R3-1): the KpopCards lines follow the flags of the upgrade, and so does the revision day; all off, today's page.
  const sections = privacySectionsFor(upgradeFlags());
  const upgraded = sections !== PRIVACY_SECTIONS;
  // CM-1b MOD4 and MOD5: this page is the policy of the three sites, so {site} is the three brands. With NET_COMMUNITY on, two lines are replaced and four sections join the page.
  const community = legalDraftsOn();
  const base = legalNamesFor(SITE);
  const names = { ...base, site: base.sites };
  const swap: Swap | undefined = community
    ? { 'privacy.ads.p6': fill(PRIVACY_ADS_AGE, names), 'privacy.children.p1': fill(PRIVACY_CHILDREN, names) }
    : undefined;
  const added = community ? fillSections(COMMUNITY_PRIVACY_SECTIONS, names) : [];
  return (
    <UxPage width="text" className={`${POLICY_CLASS}-privacy`}>
      {draft ? (
        <div className={`${POLICY_CLASS}-draft`} role="note" data-hub-draft="">
          <strong>Draft</strong>
          <span>{ht(PRIVACY_PAGE.draftBanner)}</span>
        </div>
      ) : null}

      <div className="ux-ph">
        <h1>{ht(PRIVACY_PAGE.h1)}</h1>
        <p>{ht(PRIVACY_PAGE.lede)}</p>
        {date ? <p>{ht(PRIVACY_PAGE.updated)}</p> : null}
        <p>{upgraded ? ht(PRIVACY_PAGE.revised, { revised: formatLaunchDate(PRIVACY_REVISED_UPGRADE) ?? '' }) : ht(PRIVACY_PAGE.revised)}</p>
      </div>

      {privacyAdsFor(sections, limitedAdsOn(process.env.NET_QUIZ_SIDE_AD_CONSENT_REGIONS)).map((section) => (
        <Fragment key={section.title}>
          {community && section.title === 'privacy.rights.title' ? added.map((s) => <CommunitySection key={s.heading} heading={s.heading} paragraphs={s.paragraphs} />) : null}
          <Section section={section} swap={swap} />
        </Fragment>
      ))}
    </UxPage>
  );
}
