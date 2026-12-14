// KpopCards (lot SEO-LAUNCH-1, lane B): the server HTML of the three indexable pages: the H1 and the answer block at the top of /kpopcards, the question
// H2s under the lobby, the one-line disclaimer, the odds answer block and the JSON-LD. Server components, no state: Googlebot reads the same words a guest does
// (the lobby below is client-rendered from /api/cards, which robots.txt closes). Texts and numbers come from lib/kpopcards/seo.ts.
import Link from 'next/link';

import { kcPath } from '@/lib/cards/kc-paths';
import { KC } from '@/lib/kpopcards/contract';
import { jsonLdString } from '@/lib/seo/json-ld';
import {
  CARDS_H1, CARDS_ODDS_CHANGED, CARDS_PHRASE, DISCLAIMER, cardsJsonLd, landingAnswer, landingQuestions, longDate, oddsAnswer,
} from '@/lib/kpopcards/seo';

import { KcAnswer } from './kc-answer';

import type { CardsPageKey, CardsStats } from '@/lib/kpopcards/seo';
import type { CatalogOdds } from '@/lib/cards/types';

/** The JSON-LD blocks of a page (parsed by the test, equal to the visible text). */
export function CardsJsonLd({ page, stats = null }: { page: CardsPageKey; stats?: CardsStats | null }): React.ReactElement {
  return <>{cardsJsonLd(page, stats).map((d, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />)}</>;
}

/** Set before the first paint when the browser holds a session cookie (the Supabase auth cookie), so the lobby can keep the space a signed-in player needs while the wallet loads (see kc-answer.tsx). */
const SIGNED_IN_HINT = "try{if(/(?:^|;\\s*)sb-[^=;]+-auth-token/.test(document.cookie))document.documentElement.setAttribute('data-kc-in','1')}catch(e){}";

/** UX-1 T4: the hint is written by the KpopCards layout in front of the KpopCards bar (it was in front of the intro of the lobby), so the bar and every page
 *  can draw the placeholders of the right case (signed in or not) from the first paint, before /api/cards/state answers. */
export function KcStateHint(): React.ReactElement {
  return <script dangerouslySetInnerHTML={{ __html: SIGNED_IN_HINT }} />;
}

const Chev = (): React.ReactElement => <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>;

/**
 * The top of /kpopcards: the one H1 and the 59-word answer block. The lobby ("Your packs", an H2) follows. Owner request of 2026-11-25: the wordmark "Kpop" and
 * "Cards" in the brand colour with the primary phrase inside the H1 (its text is still CARDS_H1.landing). UX-1 Q4 (prototype B, P3 folded into Q4): left-aligned,
 * the second line reads "Free K-pop photocard game. A pack every 10 min." (the phrase of the H1, its first letter set in capitals by the CSS, then the rest of
 * the line outside the H1), and the answer block, whole in the server HTML, folds under "What is KpopCards?" for every visitor (rulebook 3.4).
 */
export function CardsIntro({ stats }: { stats: CardsStats | null }): React.ReactElement {
  return (
    <>
      <header className="wrap kc-intro" id="kc-intro">
        <div className="kc-tl">
          <h1 className="kc-h1" id="t-kpopcards"><span className="kc-wm">Kpop<b>Cards</b></span><span className="kc-vh">: </span><small className="kc-sub">{CARDS_PHRASE}</small></h1>
          <span className="kc-more">. <span className="nw">A pack every {KC.PERIOD_MIN} min.</span></span>
        </div>
        <details className="kc-about" id="kc-about">
          <summary>What is KpopCards?<Chev /></summary>
          <KcAnswer>{landingAnswer(stats)}</KcAnswer>
        </details>
      </header>
    </>
  );
}

/** Under the lobby: the question H2s, each answered in its first sentence, the links to the odds, the rules and the credits, and the disclaimer. */
export function CardsQuestions(): React.ReactElement {
  return (
    <section className="wrap help kc-questions" id="kc-questions" aria-label="About KpopCards">
      {landingQuestions().map((x) => (
        <div key={x.id} id={`kc-${x.id}`}>
          <h2>{x.q}</h2>
          <p>{x.lead}</p>
          {x.id === 'how' ? <ol>{x.more.map((m) => <li key={m}>{m}</li>)}</ol> : x.more.map((m) => <p key={m}>{m}</p>)}
        </div>
      ))}
      <p id="kc-links">
        <Link href={kcPath.odds}>KpopCards odds and drop rates</Link>
        {' · '}
        <Link href={kcPath.help}>How KpopCards works</Link>
        {' · '}
        <Link href="/credits">Photo credits</Link>
      </p>
      <p className="hint" id="kc-disclaimer">{DISCLAIMER} KpopCards is made by <Link href="/about">Bunnyverse</Link>.</p>
    </section>
  );
}

/** The top of /kpopcards/odds: the answer block computed from the odds, the date the rates last changed, and the links to the neighbours. */
export function OddsIntro({ odds }: { odds: CatalogOdds | null }): React.ReactElement {
  return (
    <>
      <h1 className="h1" id="t-odds">{CARDS_H1.odds}</h1>
      <p className="lede" id="odds-answer">{oddsAnswer(odds)}</p>
      <p className="hint" id="odds-updated">{`Updated ${longDate(CARDS_ODDS_CHANGED)}`}</p>
    </>
  );
}

export function OddsLinks(): React.ReactElement {
  return (
    <p id="odds-links" style={{ marginTop: 18 }}>
      <Link href={kcPath.lobby}>KpopCards, the free photocard game</Link>
      {' · '}
      <Link href={kcPath.help}>How KpopCards works</Link>
      {' · '}
      <Link href="/credits">Photo credits</Link>
    </p>
  );
}
