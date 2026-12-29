import Image from 'next/image';
import Link from 'next/link';
import { IntentLink } from '@/components/ux-v1/intent-link';

import { Icon } from '@/components/ux-v1/icon';
import { levelOf } from '@/components/ux-v1/quiz-card';
import { isConfiguredImageHost } from '@/lib/image-hosts';
import { IS_KPOP } from '@/lib/site/genre';
import { GENERAL_KPOP_GROUP_SLUG } from '@/lib/ux-v1/a0/general-kpop-cover';
import { groupPhotoUrl, photoFocal } from '@/lib/ux-v1/a0/group-photos';
import { coverArt, homeArt } from '@/lib/ux-v1/a0/home-art';
import { withBasePath } from '@/lib/site/base-path';
import { QUIZ_TYPE_LABEL } from '@/lib/ux-v1/a0/icons';
import { recordedPhotoOrNull } from '@/lib/ux-v1/a0/unrecorded-photos';

import { GuestLine, TodayCount, TodayEffects } from './islands';

import type { KpopdleToday } from './kpopdle-home';
import type { HomeQotd } from '@/lib/ux-v1/p1/home-data';
import type { TodayGame } from './today-state';

const WAVE = [40, 85, 60, 100, 45, 70, 52, 90, 35];

/**
 * The photo on today's quiz, else null. kpopquiz.org (owner, 2026-12-26): the group's photo only, never the picture a player uploaded (that one stays on the
 * quiz page), and never a photo for General K-pop; with no photo the card draws the drawing of the quiz type. Elsewhere: the order of the quiz card (own
 * picture, group photo, typographic cover).
 */
export function qotdCover(qotd: Pick<HomeQotd, 'coverUrl' | 'groupSlug' | 'title'>): { src: string; position: string } | null {
  if (IS_KPOP && qotd.groupSlug === GENERAL_KPOP_GROUP_SLUG) return null;
  const own = IS_KPOP ? null : recordedPhotoOrNull(qotd.coverUrl);
  if (own && isConfiguredImageHost(own)) return { src: own, position: 'center 25%' };
  const group = groupPhotoUrl(qotd.groupSlug);
  return group ? { src: group, position: photoFocal(qotd.title) } : null;
}

/** The games the page offers, in page order (the hero is the first one not played). */
export function todayGames(opts: { qotd: unknown; song: boolean; kpopdle: unknown }): TodayGame[] {
  const out: TodayGame[] = [];
  if (opts.qotd) out.push('quiz');
  if (opts.song) out.push('song');
  if (opts.kpopdle) out.push('idol');
  return out;
}

const Clock = (): React.ReactElement => (
  <span className="kqh-chip kqh-cd ux-num"><Icon name="clock" /><span data-kq-cd="{t}">00:00 UTC</span></span>
);
const Label = ({ icon, children }: { icon: 'star' | 'music' | 'user'; children: React.ReactNode }): React.ReactElement => (
  <span className="kqh-chip kqh-lab"><Icon name={icon} />{children}</span>
);
const Tab = (): React.ReactElement => (
  <span className="kqh-tab" aria-hidden="true"><span className="kqh-tab-a">Start here</span><span className="kqh-tab-b">Up next</span></span>
);
const Done = ({ children }: { children: React.ReactNode }): React.ReactElement => (
  <div className="kqh-done" aria-hidden="true">
    <span className="kqh-ckb"><Icon name="check" /></span>
    <b>{children}</b>
  </div>
);

function QuizGame({ qotd }: { qotd: HomeQotd }): React.ReactElement {
  const level = levelOf(qotd.difficulty);
  const cover = qotdCover(qotd);
  const type = QUIZ_TYPE_LABEL[qotd.quizType] ?? 'Classic';
  const replay = !!qotd.featuredDate && qotd.featuredDate !== qotd.servedDate;
  return (
    <article className="kqh-g kqh-g-quiz" data-g="quiz">
      <Tab />
      <div className={`kqh-cv kqh-cv-quiz${cover ? ' is-photo' : IS_KPOP ? ' is-art' : ' is-typo'}`}>
        {cover ? (
          <Image src={cover.src} alt="" fill priority fetchPriority="high" sizes="(max-width: 760px) calc(100vw - 32px), 357px" className="kqh-img" style={{ objectPosition: cover.position }} />
        ) : IS_KPOP ? (
          // eslint-disable-next-line @next/next/no-img-element -- our own SVG, a few kB: nothing for the image optimiser to do
          <img src={coverArt(qotd.quizType)} alt="" aria-hidden="true" width={760} height={350} fetchPriority="high" className="kqh-art" />
        ) : (
          <span className="kqh-typo"><Image src={withBasePath('/mascot/mascot-default.png')} alt="" width={56} height={56} className="kqh-masc" /><b>{qotd.groupName ?? 'K-pop'}</b></span>
        )}
        <div className="kqh-tl"><Label icon="star">Today&apos;s quiz</Label><Clock /></div>
        <span className="kqh-ck" aria-hidden="true"><Icon name="check" /></span>
      </div>
      <Done>Played · <span data-kq-score="">done</span></Done>
      <div className="kqh-bd">
        <p className="kqh-kk">{replay ? "Today's quiz · replay" : "Today's quiz"}</p>
        <h3 className="kqh-t">{qotd.title}</h3>
        <p className="kqh-meta ux-num">
          <b>{qotd.questionCount} {qotd.questionCount === 1 ? 'question' : 'questions'}</b>
          {qotd.time ? <span>{qotd.time}</span> : null}
          <span>{type} · {level.label}</span>
          {qotd.averagePct != null ? <span>{qotd.averagePct}% average</span> : null}
        </p>
        <p className="kqh-hi ux-num">{[`${qotd.questionCount} ${qotd.questionCount === 1 ? 'question' : 'questions'}`, qotd.time, level.label].filter(Boolean).join(' · ')}</p>
        <div className="kqh-acts">
          <Link className="kqh-btn kqh-go" href={`/q/${qotd.slug}?daily=quiz&from=home`} prefetch={false}>
            <Icon name="play" /><span className="kqh-go-a">Play today&apos;s quiz</span><span className="kqh-go-b">See my result</span>
          </Link>
          <button type="button" className="kqh-share" data-kq-share={`/q/${qotd.slug}`} data-kq-share-title={qotd.title}>Share</button>
        </div>
        <p className="kqh-next ux-num" data-kq-cd="Next quiz in {t}">New games at 00:00 UTC</p>
      </div>
      <div className="kqh-rt">
        <b className="kqh-rt-a">{qotd.title}</b>
        <b className="kqh-rt-b">Today&apos;s quiz: <span data-kq-score="">played</span></b>
        <small className="kqh-rt-a ux-num">{qotd.groupName ? `${qotd.groupName} · ` : ''}{level.label}</small>
        <small className="kqh-rt-b ux-num" data-kq-cd="See my result · next quiz in {t}">See my result · next quiz at 00:00 UTC</small>
      </div>
      <Icon name="right" className="kqh-chev" />
    </article>
  );
}

function SongGame(): React.ReactElement {
  return (
    <article className="kqh-g kqh-g-song" data-g="song">
      <Tab />
      <div className="kqh-cv kqh-cv-song" aria-hidden="true">
        <span className="kqh-cdisc" />
        <span className="kqh-wave">{WAVE.map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</span>
        <div className="kqh-tl"><Label icon="music">Today&apos;s song test</Label><Clock /></div>
      </div>
      <span className="kqh-tile" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- our own SVG */}
        <img src={homeArt('song-test')} alt="" width={56} height={56} loading="lazy" className="kqh-art-ic" />
        <span className="kqh-ckv"><Icon name="check" /></span></span>
      <Done>Played</Done>
      <div className="kqh-bd">
        <p className="kqh-kk">Today&apos;s song test</p>
        <h3 className="kqh-t">Ten songs. Same for everyone. One shot.</h3>
        <p className="kqh-meta"><b>10 songs</b><span>10-second clips</span><span>Sound on</span></p>
        <p className="kqh-hi">10-second clips · sound on</p>
        <div className="kqh-acts">
          <Link className="kqh-btn kqh-go" href="/blindtest?daily=true" prefetch={false}>
            <Icon name="play" /><span className="kqh-go-a">Play the song test</span><span className="kqh-go-h">Play today&apos;s song test</span><span className="kqh-go-b">See my result</span>
          </Link>
          <IntentLink className="kqh-lnk kqh-lnk-cob kqh-side" href="/blindtest/ranked">Ranked mode</IntentLink>
          <button type="button" className="kqh-share" data-kq-share="/blindtest?daily=true" data-kq-share-title="Today's song test">Share</button>
        </div>
        <p className="kqh-next ux-num" data-kq-cd="Next test in {t}">New games at 00:00 UTC</p>
      </div>
      <div className="kqh-rt">
        <b>Today&apos;s song test</b>
        <small className="kqh-rt-a">Ten songs, one shot · sound on</small>
        <small className="kqh-rt-b ux-num" data-kq-cd="Played · next test in {t}">Played · next test at 00:00 UTC</small>
      </div>
      <Icon name="right" className="kqh-chev" />
    </article>
  );
}

function IdolGame({ idol }: { idol: KpopdleToday }): React.ReactElement {
  return (
    <article className="kqh-g kqh-g-idol" data-g="idol">
      <Tab />
      <div className="kqh-cv kqh-cv-idol" aria-hidden="true">
        <span className="kqh-pcard"><b>?</b><small>IDOL NO. {idol.gameNo}</small></span>
        <Image src={withBasePath('/mascot/mascot-think.png')} alt="" width={64} height={64} className="kqh-think" />
        <div className="kqh-tl"><Label icon="user">Today&apos;s idol</Label><Clock /></div>
      </div>
      <span className="kqh-tile" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- our own SVG */}
        <img src={homeArt('todays-idol')} alt="" width={56} height={56} loading="lazy" className="kqh-art-ic" />
        <span className="kqh-ckv"><Icon name="check" /></span></span>
      <Done>Played</Done>
      <div className="kqh-bd">
        <p className="kqh-kk">Today&apos;s idol · Kpopdle</p>
        <h3 className="kqh-t">Guess today&apos;s K-pop idol</h3>
        <p className="kqh-meta ux-num"><b>Kpopdle no. {idol.gameNo}</b><span>{idol.clues} clues per guess</span><span>unlimited tries</span></p>
        <p className="kqh-hi ux-num">Kpopdle no. {idol.gameNo} · on Bunnyverse</p>
        <div className="kqh-acts">
          <a className="kqh-btn kqh-go" href={idol.playHref} data-kq-idol="">
            <span className="kqh-go-a">Play Kpopdle</span><span className="kqh-go-a kqh-ext" aria-hidden="true">↗</span><span className="kqh-go-b">Open Kpopdle</span>
          </a>
          <span className="kqh-lnk kqh-lnk-mut kqh-side">on Bunnyverse</span>
        </div>
      </div>
      <div className="kqh-rt">
        <b>Today&apos;s idol</b>
        <small className="ux-num">Kpopdle no. {idol.gameNo} · on Bunnyverse</small>
      </div>
      <span className="kqh-chev kqh-ext" aria-hidden="true">↗</span>
    </article>
  );
}

/**
 * Today (UX-2 section B, mockup 4.4 B and 4.5): the day's three games, one element each. The server renders the first-visit state, which is also what a crawler
 * reads. What this device has played is not known on the server (the page is ISR): the head script (today-head-script.ts) sets html[data-kq-played]
 * and html[data-kq-hero] before the first paint and the CSS (styles/kpop/home-ux2.css) lays each game out as a hero card, a row or a played row (phone and
 * tablet) or as one of three cards (desktop), so nothing moves when the page hydrates. Each game has ONE link (a stretched anchor), so the page keeps the
 * links it had. Fail-soft: no quiz of the day, the song test takes the hero; no Kpopdle, the idol game and its count disappear.
 */
export function TodayBlock({ qotd, song, kpopdle, games, below }: { qotd: HomeQotd | null; song: boolean; kpopdle: KpopdleToday | null; games: TodayGame[]; below?: React.ReactNode }): React.ReactElement | null {
  if (games.length === 0) return null;
  const grid = (
    <div className="kqh-t-grid">
      {qotd ? <QuizGame qotd={qotd} /> : null}
      {song ? <SongGame /> : null}
      {kpopdle ? <IdolGame idol={kpopdle} /> : null}
    </div>
  );
  return (
    <section className="kqh-today" aria-labelledby="kqh-today-h" data-games={games.join(' ')}>
      <div className="kqh-t-head">
        <h2 id="kqh-today-h">Today</h2>
        <TodayCount total={games.length} games={games} />
      </div>
      {/* `below`: a line right under today's games. Absent: the tree as it was. */}
      {below ? <>{grid}{below}</> : grid}
      <div className="kqh-t-foot">
        <GuestLine />
        <p className="kqh-t-links">
          <IntentLink href="/daily">All daily games</IntentLink>
          <IntentLink href="/blindtest">Blind test modes</IntentLink>
          <IntentLink href="/blindtest/ranked">Ranked mode</IntentLink>
        </p>
      </div>
      <TodayEffects games={games} />
    </section>
  );
}
