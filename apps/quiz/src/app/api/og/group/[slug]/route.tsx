import { ImageResponse } from 'next/og';

import { createServerClient } from '@/lib/supabase/server';
import { UX_V1 } from '@/lib/ux-v1';
import { knowSubject } from '@/lib/ux-v1/p3/model';
import { siteAddress } from '@/lib/site/brand';
import { bigMarkTree } from '@/lib/og/big-mark';
import { ogFamily } from '@/lib/og/families';
import { ogFonts, rabbitDataUri } from '@/lib/og/assets';
import { SITE } from '@/lib/site/registry';
import { getSeriesHub, seriesCard, groupCard } from '@/lib/anime/series';
import { getGroupBySlug } from '@/lib/db/queries/groups';
import { ANIME_MIX_SLUG } from '@/lib/anime/types';
import { hubPublishedCount } from '@/lib/seo/hub-count';
import { withOfficialName } from '@/lib/seo/official-name';
import { groupAbbreviation, kpopCard } from '@/lib/og/kpop-card';

import type { NextRequest } from 'next/server';

/**
 * GET /api/og/group/[slug]
 *
 * Per-group OG image for `/[slug]-quiz` and `/[slug]-trivia` pages: the group's initials on its colours, its name, and the number of
 * published quizzes the hub lists, on a 1200x630 canvas.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;

  // anime and hub (lot BRAND-OG-1, BRAND-OG.md 3.3 fix C): the family "Big mark". The name of the series and its quiz count, the rabbit, and no picture: groups.logo_url (a series logo or a
  // studio's key art, never verified) is not drawn and never fetched. The count is the page's (gap 2), read through the page's own source, never groups.quiz_count (it counts drafts):
  // a series: the published quizzes of the cached series hub read (getSeriesHub, as /{series}-quiz); the catalog hub anime-mix and any group that is not a published series (the
  // which-character and name-all pages emit this card for those): the cached group read (getGroupBySlug, as /anime-mix-quiz), whose quiz_count is the published count. Only a slug
  // with no group at all answers 404. The kpop build draws its own text card below (SEO-2 A7-18).
  if (SITE.id !== 'kpop') {
    const hub = slug === ANIME_MIX_SLUG ? null : await getSeriesHub(slug);
    let card: { readonly name: string; readonly quizCount: number } | null = hub ? seriesCard(hub) : null;
    if (!card) {
      const group = await getGroupBySlug(slug);
      if (group) card = groupCard(group);
    }
    if (!card) return new Response('Not found', { status: 404 });
    const spec = ogFamily('anime-series', { name: card.name, quizCount: card.quizCount });
    return new ImageResponse(bigMarkTree(spec, { rabbit: rabbitDataUri() }) as never, {
      width: 1200,
      height: 630,
      fonts: ogFonts().map((f) => ({ ...f })),
      headers: { 'cache-control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800' },
    });
  }

  // The kpop build (SEO-2 A7-18; rulebook 6.6 and 4): the name and the colours of the group, never groups.logo_url (a group logo on a third-party
  // host: neither selected nor fetched), and one count, the published quizzes the hub lists: the length of getHubQuizzes, the read the hub page
  // takes its count from (SEO-2 S5), never the groups.quiz_count or total_plays counters (quiz_count also counts drafts and removed quizzes).
  // A count the read cannot give (it failed) is left out, and so is 0 (the hub's facts line prints none either: hubFacts).
  const supabase = await createServerClient();

  const { data: group } = await supabase
    .from('groups')
    .select('id, name, slug, display_color, text_color')
    .eq('slug', slug)
    .single();

  if (!group) {
    return new Response('Not found', { status: 404 });
  }

  // SEO-2B (A1-04, A4-03): the card writes the official stylization the hub head writes (CORTIS), before and after the owner renames the row.
  const row = withOfficialName(group as { id: number; name: string; slug: string; display_color: string | null; text_color: string | null });
  const published = await hubPublishedCount(row.id);

  return new ImageResponse(
    kpopCard({
      pill: { text: groupAbbreviation(row.name), background: row.display_color ?? '#D4537E', color: row.text_color ?? '#FFFFFF', size: 140 },
      heading: `${row.name} Quiz`,
      headingSize: 56,
      // Redesign only: the General K-pop category reads "... Know K-pop" (owner, 2026-10-06).
      line: `Test How Well You Know ${UX_V1 ? knowSubject(row.slug, row.name) : row.name}`,
      stats: published !== null && published > 0 ? [{ value: published.toLocaleString('en-US'), label: published === 1 ? 'quiz' : 'quizzes' }] : [],
      address: siteAddress(),
    }),
    { width: 1200, height: 630 },
  );
}
