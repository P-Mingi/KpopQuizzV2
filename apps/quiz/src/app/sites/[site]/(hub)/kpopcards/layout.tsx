// KpopCards (lots 3 to 5): the layout of every page of bunnyverse.org/kpopcards (the hub build). NET_CARDS off: a 404 like any unknown URL (this layout
// sits under (hub), which already answers 404 on the other builds). It reads the catalog once (lib/cards/ui-catalog.ts), hands the slim catalog to the
// provider the pages share, and draws the KpopCards top bar (the rabbit, five tabs, the bell, the avatar). The hub's own bar is hidden (shell "focus"):
// KpopCards is a site inside Bunnyverse with its own bar. Its root carries the card faces of components/cards/cards-font.ts (owner go 2026-11-12).
import '@/styles/cards/cards-tokens.css';
import '@/styles/cards/kpopcards.css';
import '@/styles/cards/cards-photo.css';
import '@/styles/cards/cards-pano.css';

import { notFound } from 'next/navigation';

import { CardsProvider } from '@/components/cards/cards-provider';
import { CardsSprite } from '@/components/cards/card-art';
import { Design3Defs } from '@/components/cards/card-design3';
import { Design3LightGate } from '@/components/cards/card-design3-light-gate';
import { KcStateHint } from '@/components/cards/cards-landing';
import { cardsFace, cardsMono, cardsUi } from '@/components/cards/cards-font';
import { KcShell } from '@/components/cards/kc-shell';
import { demoOn } from '@/lib/cards/demo';
// CARDS-V4: the two flags switch on together (Mingi 2026-12-26); one alone reads as both off, and the server log says so (v4-flags.ts).
import { design3On, opening4On } from '@/lib/cards/v4-flags';
import { loadCatalog } from '@/lib/cards/ui-catalog';
import { cardsSocialHidden } from '@/lib/cards/social-flag';
import { cardsFixtureOn, cardsOn } from '@/lib/cards/ui-flag';
import { upgradeFlags } from '@/lib/cards/upgrade-flags';
import { buildSlim } from '@/lib/cards/ui-model';
import { siteSwitchCards } from '@/lib/site-switch/model';
import { UxPage } from '@/components/ux-v1/page';

import type { Metadata } from 'next';

// The share image of every KpopCards page that sets none of its own (the [site] layout closes openGraph and twitter): the family "Big mark" (BRAND-OG.md 2.3, lot BRAND-OG-1), 1200 x 630.
const KPOPCARDS_OG = '/brand/hub/og-kpopcards.png';
export const metadata: Metadata = {
  openGraph: { images: [{ url: KPOPCARDS_OG, width: 1200, height: 630, alt: 'KpopCards' }] },
  twitter: { card: 'summary_large_image', images: [KPOPCARDS_OG] },
};

export default async function KpopCardsLayout({ children }: { children: React.ReactNode }): Promise<React.ReactElement> {
  if (!cardsOn()) notFound();
  const cat = await loadCatalog();
  return (
    <UxPage width="full" padded={false} shell="focus" className={`bvc ${cardsFace.variable} ${cardsMono.variable} ${cardsUi.variable}`}>
      {design3On() ? <><CardsSprite /><Design3Defs /><Design3LightGate /></> : <CardsSprite />}
      {cat ? (
        <CardsProvider catalog={buildSlim(cat)} fixture={cardsFixtureOn()} demo={cardsFixtureOn() || demoOn()} socialHidden={cardsSocialHidden()} upgrade={upgradeFlags()} {...(design3On() ? { design3: true } : {})} {...(opening4On() ? { opening4: true } : {})}>
          <KcStateHint />
          <KcShell switcher={siteSwitchCards()}>{children}</KcShell>
        </CardsProvider>
      ) : (
        <div className="wrap page">
          {/* The fallback is a page of its own, so it carries the one H1 the children would have given. A page that cannot show its cards must not be
              indexed as an empty shell (the three pages say index when the catalog reads): React moves this tag into the head, where it joins the page's own robots. */}
          <meta name="robots" content="noindex, follow" />
          <h1 className="h1">KpopCards</h1>
          <p className="page-note" role="status">The cards are not available right now. Try again in a few minutes.</p>
        </div>
      )}
    </UxPage>
  );
}
