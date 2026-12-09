// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/[slug]/page.tsx, rows 42 and H-11: /credits of OtakuQuiz and of bunnyverse.org, one
// page file for both sites (as legal/page.tsx serves rows 26d and H-10). Why one file at the root of app/sites/[site]: two files in the two
// route groups would be one path (/sites/[site]/credits), and a static (hub)/credits beside the anime (anime)/[slug] took /credits from
// OtakuQuiz (a static segment wins over a dynamic one, then the (hub) layout is a 404 off the hub). The page chooses by SITE_ID:
// - anime: the photo credits of OtakuQuiz (components/anime/credits-page.tsx, the bundled photos and the owner's uploads), as the [slug]
//   page served them before, with the same title, description, robots and canonical;
// - hub: the licensed photos of bunnyverse.org (daily games step 2, RAPPORT-JEUX-DU-JOUR-v2.md 7.1; components/hub/credits/hub-credits.tsx),
//   read from the public views of migration 022 (verified pictures and live banners only; lib/photos/public-read.ts), the names of the
//   characters as OtakuQuiz prints them (no spoiler), and the credited Commons group photos of kpopquiz.org the hub home shows (owner,
//   2026-12-07, SEO-2A answers point 5, R2-08: lib/credits/group-photo-pictures.ts, named by lib/credits/kpop-group-names.ts). The footer's
//   Credits link (shown where the route exists) appears on the hub. Always noindex (same answer: a credits page is a legal courtesy, not a
//   landing page; out of every sitemap, as on kpopquiz.org). Its French twin is (hub)/fr/credits (daily games step 4): the two carry hreflang
//   once the flag opens that page;
// - any other build: a 404 (TWINS.md rule 3: a file serves only the sites of its rows; kpopquiz.org has its own app/(site)/credits/page.tsx, CR-021).
// CR-021 (owner decision of 2026-11-02): on both sites the page lists only the images that need a credit (CC BY, CC BY-SA), filled from the stored rows,
// and it exists only if there is at least one: with none, it is a 404 like any unknown URL (and the footer's link is gone, lib/credits/site-credits.ts).
// Server-rendered, ISR: the reads are cached and fail closed (no row, no error page).
import { notFound } from 'next/navigation';

import { CREDITS_DESCRIPTION as ANIME_DESCRIPTION, CREDITS_PATH, CREDITS_TITLE as ANIME_TITLE, CreditsPage } from '@/components/anime/credits-page';
import { CREDITS_DESCRIPTION as HUB_DESCRIPTION, CREDITS_TITLE as HUB_TITLE, HubCreditsPage, creditSections } from '@/components/hub/credits/hub-credits';
import { getCreditNames, getOwnerCreditRows } from '@/lib/anime/entity-images-read';
import { SERIES_IMAGE_CREDITS } from '@/lib/anime/series-images.generated';
import { groupPhotoCreditPicturesBeside } from '@/lib/credits/group-photo-pictures';
import { seriesCreditPicturesBeside } from '@/lib/credits/series-photo-pictures';
import { kpopGroupPhotoNames } from '@/lib/credits/kpop-group-names';
import { getKpopdleIdolPictures } from '@/lib/dle/idol-pictures-read';
import { getLiveAssets, getPublicPictures } from '@/lib/photos/public-read';
import { CardsCreditsSection } from '@/components/cards/credits-section';
import { loadCatalog } from '@/lib/cards/ui-catalog';
import { cardCreditRows } from '@/lib/cards/ui-credit';
import { cardsOn } from '@/lib/cards/ui-flag';
import { dleAlternates } from '@/lib/dle/seo';
import { dailyGuessOn } from '@/lib/site/hub/daily-guess';
import { robotsFor } from '@/lib/site/indexing';
import { SITE, SITE_ID } from '@/lib/site/registry';

import type { Metadata } from 'next';

// One hour, the period of the [slug] page that served OtakuQuiz's /credits on main (s-maxage=3600). The hub's page keeps the one minute
// it had: its read of site_assets_public is cached for 60 seconds (lib/photos/public-read.ts), and Next takes the shortest period a render
// reads, so its next build lists /credits at 1m as before.
export const revalidate = 3600;

async function hubSections(): Promise<ReturnType<typeof creditSections>> {
  const [shown, assets, idolSet, groupNames] = await Promise.all([getPublicPictures(), getLiveAssets(), getKpopdleIdolPictures(), kpopGroupPhotoNames()]);
  // The KpopCards photos that stand on the tiles of Kpopdle (only the ones that need a credit, only where no trivia picture comes first), and
  // the Commons group photos of the hub home (R2-08; a file a stored row already credits is listed once).
  // NETLINKS-1: and the OtakuQuiz series photos its Hot right now panel shows (bundled photos and the owner's uploads that ask for a credit).
  const series = seriesCreditPicturesBeside(shown, await getOwnerCreditRows().catch(() => []), SERIES_IMAGE_CREDITS);
  const pictures = [...shown, ...idolSet.credits, ...groupPhotoCreditPicturesBeside(shown, groupNames), ...series];
  const names = pictures.some((p) => p.kind === 'character' || p.kind === 'series')
    ? await getCreditNames().catch(() => ({ series: {}, character: {} }))
    : { series: {}, character: {} };
  return creditSections(pictures, assets, names.character, names.series);
}

/** The photos of the cards (Bunnyverse Cards), listed on the hub's page once NET_CARDS is on; none when it is off or the catalog cannot be read. */
async function cardCredits(): Promise<ReturnType<typeof cardCreditRows>> {
  if (!cardsOn()) return [];
  const cat = await loadCatalog().catch(() => null);
  return cat ? cardCreditRows(cat) : [];
}

/** What OtakuQuiz's page lists: the owner's images that need a credit, and the bundled photos that do and that he has not replaced. Both empty: no page. */
async function animeCredits(): Promise<{ owner: Awaited<ReturnType<typeof getOwnerCreditRows>>; credits: typeof SERIES_IMAGE_CREDITS }> {
  const all = await getOwnerCreditRows();
  const owner = all.filter((o) => o.credited);
  const replaced = new Set(all.filter((o) => o.kind === 'series').map((o) => o.slug));
  const credits = Object.fromEntries(Object.entries(SERIES_IMAGE_CREDITS).filter(([slug, c]) => c.attributionRequired && !replaced.has(slug)));
  if (owner.length === 0 && Object.keys(credits).length === 0) notFound();
  return { owner, credits };
}

export async function generateMetadata(): Promise<Metadata> {
  if (SITE_ID === 'anime') {
    await animeCredits();
    // NETLINKS-1: noindex, as /credits of kpopquiz.org (a legal courtesy, not a landing page); it was robotsFor(true), so it said index once the site opened.
    return { title: ANIME_TITLE, description: ANIME_DESCRIPTION, robots: robotsFor(false), alternates: { canonical: CREDITS_PATH } };
  }
  if (SITE_ID !== 'hub') notFound();
  const listed = (await hubSections()).length > 0 || (await cardCredits()).length > 0;
  if (!listed) notFound();
  return {
    title: HUB_TITLE,
    description: HUB_DESCRIPTION,
    alternates: dailyGuessOn() ? dleAlternates(CREDITS_PATH, 'en') : { canonical: CREDITS_PATH },
    // Owner, 2026-12-07 (SEO-2A answers point 5): /credits stays, noindex, on both sites.
    robots: robotsFor(false),
    openGraph: {
      title: `${HUB_TITLE} | ${SITE.brand.name}`, description: HUB_DESCRIPTION, url: `${SITE.url}${CREDITS_PATH}`, siteName: SITE.brand.name, type: 'website',
      images: [{ url: SITE.brand.ogTemplate, width: 1200, height: 630, alt: SITE.brand.name }],
    },
  };
}

export default async function Credits(): Promise<React.ReactElement> {
  if (SITE_ID === 'anime') return CreditsPage(await animeCredits());
  if (SITE_ID !== 'hub') notFound();
  const [sections, cards] = await Promise.all([hubSections(), cardCredits()]);
  if (sections.length === 0 && cards.length === 0) notFound();
  return <HubCreditsPage sections={sections} extra={cards.length > 0 ? <CardsCreditsSection rows={cards} /> : null} />;
}
