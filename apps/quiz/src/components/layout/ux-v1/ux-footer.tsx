'use client';

import { discordInviteWithUtm } from '@kpopquiz/shared/social-links';
import { UxBrand } from '@/components/ux-v1/brand';
import { Icon } from '@/components/ux-v1/icon';
import { IntentLink } from '@/components/ux-v1/intent-link';
import { NetFooterLine } from '@/components/network/net-footer-line';
import { SITE, SITE_ID, flagOn } from '@/lib/site/registry';
import { isKnownRouteFor } from '@/lib/site/routing';

import { UxCreditsLink } from './ux-credits-link';
import { UxFooterTheme } from './ux-footer-controls';

import type { FooterCol } from '@/lib/ux-v1/a0/nav';

// Prototype footer (16.7: surface band, brand + Play / Explore / Community /
// Support + Top groups row, 2 columns on phones). The columns keep EVERY link the
// live footer has today (WIRING-MAP "Footer links", SEO: internal links are part
// of the served HTML) and add the prototype's; all are existing routes. Client
// component inside the lazily loaded shell; server-only facts arrive as props.
//
// Run O1: the footer follows the registry of the site of this build. On kpop every link below is
// shown, as today (the features are all on there and the route map is the kpop allowlist). On anime
// and hub a link is shown only when its feature is on AND the site's route map knows its path, and
// the K-pop-only parts (top groups, Discord, Reddit, the language switch, the brand and genre words)
// are left out.
type FooterLink = FooterCol['links'][number];
const F = SITE.features;
const KPOP = SITE_ID === 'kpop';
// The Korean course (kpopquiz.org only): read as a literal so that, with the switch off, the build folds every use below away.
const COURSE = (process.env.NEXT_PUBLIC_KOREAN_COURSE === '1' || process.env.NEXT_PUBLIC_KOREAN_COURSE === 'true') && KPOP;
// A fifth column, styled here and not in a0.css: the stylesheet of every page keeps its bytes while the course is off.
const LEARN_GRID = '@media (min-width: 901px) { .ux-fgrid.ux-fgrid-learn { grid-template-columns: 1.4fr repeat(5, minmax(0, 1fr)); } }';
const FLAGS = { v1: true, v12: true } as const;
// Run O1 (B6): the one anonymous cross-site link (link-allowlist.json "footer"), off unless the flag is on.
const NET_FOOTER = flagOn(process.env.NEXT_PUBLIC_NET_FOOTER);

/** One internal link: shown when its feature is on and the site's route map has its path. */
function link(label: string, href: string, feature: boolean = true): FooterLink[] {
  return feature && (KPOP || isKnownRouteFor(SITE_ID, href, FLAGS)) ? [{ label, href }] : [];
}

/** One external link of the kpop community (the Discord server, r/Kpop_Verse): kpop only. */
function community(label: string, href: string): FooterLink[] {
  return KPOP ? [{ label, href, external: true }] : [];
}

const capitalize = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1);

function columns(showFandoms: boolean): FooterCol[] {
  return [
    { title: 'Play', links: [
      // main (SEO Mission 2 A): /kpop-games, the page of every game of kpopquiz.org.
      ...link('K-pop games', '/kpop-games', KPOP),
      // UX-1 T7 (prototype C): /daily is the page "Today" on kpopquiz.org; the other builds keep their word.
      ...link(KPOP ? 'Today' : 'Daily quiz', '/daily', F.dailyQuiz),
      // UX-1 glossary (prototype C): "Blind test", two words, wherever the text shows (the URL keeps its slug).
      ...link('Blind test', '/blindtest', F.blindTest),
      ...link('Ranked', '/blindtest/ranked', F.ranked),
      ...link('All quizzes', '/quizzes', F.quizzes),
      ...link('Popular quizzes', '/quizzes/popular-this-week', F.quizzes),
      ...link('Trivia', '/trivia', F.trivia),
    ] },
    // The Korean course, only with its switch on; one address, its parts are anchors of the page.
    ...(COURSE ? [{ title: 'Learn', links: [
      { label: 'Hangul', href: '/learn-hangul' },
      { label: 'First words', href: '/learn-hangul#lesson-w0' },
      { label: 'Numbers', href: '/learn-hangul#lesson-n0' },
      { label: 'Articles', href: '/learn-hangul#kc-read' },
    ] }] : []),
    { title: 'Explore', links: [
      ...link(capitalize(SITE.vocabulary.topicPlural), KPOP ? '/groups' : '/series', F.topicHubs),
      ...link('Trending', '/trending', F.quizzes),
      ...link('New quizzes', '/new', F.quizzes),
      ...link('Knowledge Report', '/data/knowledge-report-2026', F.dataPages),
      ...link('Pulse', '/data/pulse', F.mvPulse),
      ...link('Stats', '/stats', F.dataPages),
      ...link('Articles', '/articles', F.articles),
      ...link('News', '/news', F.news),
    ] },
    { title: 'Community', links: [
      ...link('Feed', '/community', F.community),
      ...link('Leaderboard', '/leaderboard', F.leaderboards),
      ...(showFandoms ? link('Fandoms', '/verse', F.verse) : []),
      ...link('Create a quiz', '/create', F.create),
      ...community('Discord', discordInviteWithUtm('footer')),
      ...community('Reddit', 'https://reddit.com/r/Kpop_Verse'),
    ] },
    { title: 'Support', links: [
      ...link('Help', '/faq'),
      ...link('About', '/about'),
      ...link('Editorial policy', '/editorial-policy'),
      ...link('Contact', '/contact'),
      // Main's two links, written as main writes them (lib/legal-notice.test.ts reads this pair); every site shows both.
      ...(KPOP ? [{ label: 'Privacy', href: '/privacy' }, { label: 'Legal notice', href: '/legal' }] : [...link('Privacy', '/privacy'), ...link('Legal notice', '/legal')]),
      ...link('Terms', '/terms'),
      ...link('DMCA', '/dmca'),
      // CR-021: the photo credits link is not here: it exists only while an image needs a credit, and UxCreditsLink (below) asks after load.
    ] },
  ].filter((c) => c.links.length > 0);
}

// Top groups row: the group hubs (real /{slug}-quiz pages). SEO-2 A7-07: ordered by 90 day impressions (ILLIT and CORTIS first, ATEEZ linked).
const TOP_GROUPS: { name: string; slug: string }[] = [
  { name: 'ILLIT', slug: 'illit' },
  { name: 'CORTIS', slug: 'cortis' },
  { name: 'Stray Kids', slug: 'stray-kids' },
  { name: 'BTS', slug: 'bts' },
  { name: 'BABYMONSTER', slug: 'babymonster' },
  { name: 'SEVENTEEN', slug: 'seventeen' },
  { name: 'ATEEZ', slug: 'ateez' },
  { name: 'NewJeans', slug: 'newjeans' },
];

// The two lines that carry the brand. Each is ONE string (one text node in the served HTML, as the literal it
// replaces on kpop): the registry brand name on anime and hub, today's lines on kpop.
// ADSENSE-2: on the anime site the quizzes come from the OtakuQuiz Team and from players (/about), so no line says they are all made by fans.
const ANIME = SITE.id === 'anime';
const TAGLINE = KPOP
  ? 'Free K-pop quizzes and blind tests, made by fans for fans.'
  : ANIME ? 'Free quizzes written by the OtakuQuiz Team. Players can create their own.' : `Free ${F.blindTest ? 'quizzes and blind tests' : 'quizzes'}, made by fans for fans.`;
const COPYRIGHT_TAIL = KPOP ? ' KpopQuiz. Group photos belong to their owners.' : ` ${SITE.brand.name}.`;

/** Site footer of the v11 shell. `showFandoms` = the Verse is public
 *  (lib/verse/visibility, server env); `year` from the server render. */
export function UxFooter({ showFandoms, year }: { showFandoms: boolean; year: number }): React.ReactElement {
  return (
    <footer className="ux-foot ux-chrome">
      <div className="ux-wrap">
        <div className={COURSE ? 'ux-fgrid ux-fgrid-learn' : 'ux-fgrid'}>
          <div className="ux-fbrand">
            <UxBrand />
            <p>{TAGLINE}</p>
            {ANIME ? <p>Each quiz shows who wrote it.</p> : <p>Made by fans <Icon name="heart" label="with love" /></p>}
          </div>
          {columns(showFandoms).map((c) => (
            <div key={c.title} className="ux-fcol">
              <p className="ux-fcol-h">{c.title}</p>
              {c.links.map((l) => l.external
                ? <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a>
                : COURSE && l.href.includes('#')
                  // A plain link: on the page it points to, the browser's hashchange opens the lesson.
                  ? <a key={l.label} href={l.href}>{l.label}</a>
                  : <IntentLink key={l.label} href={l.href}>{l.label}</IntentLink>)}
              {/* CR-021: drawn by the browser only, when the site has an image that needs a credit (nothing on the server). */}
              {c.title === 'Support' ? <UxCreditsLink /> : COURSE && c.title === 'Learn' ? <style>{LEARN_GRID}</style> : null}
            </div>
          ))}
        </div>
        {KPOP ? (
          <div className="ux-ftop">
            <b>Top groups</b>
            {TOP_GROUPS.map((g) => <IntentLink key={g.slug} href={`/${g.slug}-quiz`}>{g.name}</IntentLink>)}
            <IntentLink href="/groups">All groups</IntentLink>
          </div>
        ) : null}
        {NET_FOOTER ? <NetFooterLine /> : null}
        <div className="ux-fbot">
          <span>{'\u00A9 '}{year}{COPYRIGHT_TAIL}</span>
          <span className="ux-fbot-r"><UxFooterTheme /></span>
        </div>
      </div>
    </footer>
  );
}
