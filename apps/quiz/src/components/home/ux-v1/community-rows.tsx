import { Fragment } from 'react';
import Image from 'next/image';
import { IntentLink } from '@/components/ux-v1/intent-link';

import { discordInviteWithUtm } from '@kpopquiz/shared/social-links';

import { UxRow } from '@/components/ux-v1/panel';
import { TeamTag } from '@/components/ux-v1/team';
import { IS_KPOP } from '@/lib/site/genre';
import { homeArt } from '@/lib/ux-v1/a0/home-art';

import type { CommunityRow, HomeVerse } from '@/lib/ux-v1/p1/home-data';

/** From the community (16.7: 3 rows). Real rows only: today's debate and, while the
 *  Verse is public, the latest thread and featured essay of the published spaces that
 *  opted into the feed. Under them, compact lines that keep the live home's community
 *  strips: the Verse strip while the Verse is public (its sentence, the published
 *  spaces, Explore Verse) and the two Discord links. */
export function CommunityRows({ rows, verse = null, kpopList = false }: { rows: CommunityRow[]; verse?: HomeVerse | null; kpopList?: boolean }): React.ReactElement {
  return (
    <>
      {kpopList ? (
        // UX-2 G (kpopquiz.org): one list of P1 rows, the debate with its "Vote" button, then the Discord row (one link, the home-strip campaign).
        <div className="ux-rows kqh-list">
          {rows.map((r) => (
            <UxRow
              key={`${r.kind}-${r.href}`}
              href={r.href}
              lead={r.kind === 'debate' ? (
                // eslint-disable-next-line @next/next/no-img-element -- our own SVG
                <img src={homeArt('debate')} alt="" aria-hidden="true" width={56} height={56} loading="lazy" className="kqh-art-ic" />
              ) : (
                <span className={`ux-gav p1-cav${r.avatar.photo ? '' : ' is-ini'}`} aria-hidden="true">
                  {r.avatar.photo ? <Image src={r.avatar.photo} alt="" fill sizes="44px" className="p1-img" /> : r.avatar.initials}
                </span>
              )}
              title={r.title}
              sub={r.teamAuthor ? <TeamSub sub={r.sub} author={r.teamAuthor} /> : r.kind === 'debate' ? <><span className="kqh-tagd">Debate of the day</span>Pick a side</> : r.sub}
              end={r.kind === 'debate' ? <span className="kqh-vote">Vote</span> : undefined}
            />
          ))}
          <a className="ux-row" href={discordInviteWithUtm('home-strip')} target="_blank" rel="noopener noreferrer">
            {/* Two people, our drawing: never Discord's own logo. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- our own SVG */}
            <img src={homeArt('community')} alt="" aria-hidden="true" width={56} height={56} loading="lazy" className="kqh-art-ic" />
            <span className="ux-row-grow"><span className="ux-rt">Kpop Quiz on Discord</span><span className="ux-rs">Today&apos;s quiz is in the Discord too</span></span>
            <span className="ux-row-end kqh-ext" aria-hidden="true">{'\u2197'}</span>
          </a>
        </div>
      ) : null}
      {!kpopList && rows.length > 0 ? (
        <div className="ux-rows">
          {rows.map((r) => (
            <UxRow
              key={`${r.kind}-${r.href}`}
              href={r.href}
              lead={(
                <span className={`ux-gav p1-cav${r.avatar.photo ? '' : ' is-ini'}`} aria-hidden="true">
                  {r.avatar.photo ? <Image src={r.avatar.photo} alt="" fill sizes="40px" className="p1-img" /> : r.avatar.initials}
                </span>
              )}
              title={r.title}
              sub={r.teamAuthor ? <TeamSub sub={r.sub} author={r.teamAuthor} /> : r.sub}
            />
          ))}
        </div>
      ) : null}
      {verse ? (
        <p className="p1-spaces">
          <span>Fandom spaces on Verse:</span>{' '}
          <span className="p1-vs">Each fandom&apos;s home: members, discography, timeline and community, built on open data and run by fans.</span>{' '}
          {verse.spaces.map((s) => (
            <Fragment key={s.slug}>
              <IntentLink href={`/verse/${s.slug}`} className="ux-lnk" aria-label={`${s.label}, the ${s.name} space`}>{s.label}</IntentLink>
              <i aria-hidden="true">·</i>
            </Fragment>
          ))}
          <IntentLink href="/verse" className="ux-lnk">Explore Verse</IntentLink>
        </p>
      ) : null}
      {/* The live home's two Discord links (the community strip and the daily
          quiz line), same invite and utm campaigns, in one compact line. The Discord server is the
          kpop one: no other site shows it (twins row 1: no Discord off kpop). */}
      {IS_KPOP && !kpopList ? (
        <p className="p1-spaces">
          <span>On Discord:</span>{' '}
          <a href={discordInviteWithUtm('home-strip')} className="ux-lnk" target="_blank" rel="noopener noreferrer">Kpop Quiz on Discord</a>
          <i aria-hidden="true">·</i>
          <a href={discordInviteWithUtm('daily')} className="ux-lnk" target="_blank" rel="noopener noreferrer">Today&apos;s quiz is in the Discord too</a>
        </p>
      ) : null}
    </>
  );
}

/** V12 F5b: "Thread · Mina from KpopQuiz [Team] · 4 replies" for an editorial author
 *  (the sub's second part is the author: home-data builds it that way). */
function TeamSub({ sub, author }: { sub: string; author: string }): React.ReactElement {
  const [head, name, ...rest] = sub.split(' · ');
  if (name !== author) return <>{sub}</>;
  return <>{head} · {name} <TeamTag />{rest.length ? ` · ${rest.join(' · ')}` : ''}</>;
}
