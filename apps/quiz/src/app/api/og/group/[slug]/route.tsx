import { ImageResponse } from 'next/og';

import { createServerClient } from '@/lib/supabase/server';
import { isConfiguredImageHost } from '@/lib/image-hosts';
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

import type { NextRequest } from 'next/server';

// Prefetch a logo to a data URI so ImageResponse never does its own remote fetch.
// A remote <img> inside next/og that fails or is slow in the serverless runtime
// takes the whole response down with a 500 (even when a browser can load it) - the
// cause of the group OG image failing. Approved hosts only; any failure or timeout
// falls back to the abbreviation pill so the card always renders.
async function logoDataUri(url: string | null): Promise<string | null> {
  if (!url || !isConfiguredImageHost(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 3_000_000) return null; // guard oversized art
    return `data:${type};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

const ABBREVIATIONS: Record<string, string> = {
  'BTS': 'BTS', 'BLACKPINK': 'BP', 'Stray Kids': 'SKZ', 'TWICE': 'TW', 'aespa': 'ae',
  'NewJeans': 'NJ', 'SEVENTEEN': 'SVT', 'EXO': 'EXO', '(G)I-DLE': 'IDLE', 'IVE': 'IVE',
  'LE SSERAFIM': 'LSF', 'NCT': 'NCT', 'Red Velvet': 'RV', 'ATEEZ': 'ATZ', 'ENHYPEN': 'ENH',
  'TXT': 'TXT', 'ITZY': 'ITZY', 'General K-pop': 'K',
};

function getAbbreviation(name: string): string {
  const abbr = ABBREVIATIONS[name];
  if (abbr) return abbr;
  return name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();
}

/**
 * GET /api/og/group/[slug]
 *
 * Per-group OG image for `/[slug]-quiz` and `/[slug]-trivia` pages. Shows
 * the group logo (or abbreviation pill), name, quiz count, and total
 * plays on a 1200x630 canvas.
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
  // with no group at all answers 404. the kpop build keeps the card below as it is.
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

  const supabase = await createServerClient();

  const { data: group } = await supabase
    .from('groups')
    .select('name, slug, fandom_name, display_color, text_color, logo_url, quiz_count, total_plays')
    .eq('slug', slug)
    .single();

  if (!group) {
    return new Response('Not found', { status: 404 });
  }

  const row = group as {
    name: string;
    slug: string;
    fandom_name: string;
    display_color: string;
    text_color: string;
    logo_url: string | null;
    quiz_count: number;
    total_plays: number;
  };

  const logoSize = 140;
  const logoRadius = Math.round(logoSize * 0.19);
  const logo = await logoDataUri(row.logo_url);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#FAF9F6',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top accent strip */}
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 8, backgroundColor: '#D4537E' }} />

        {/* Group logo (prefetched data URI; pill fallback if unavailable) */}
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt=""
            width={logoSize}
            height={logoSize}
            style={{ borderRadius: logoRadius, marginBottom: 24, border: '1px solid #E8E6E1', objectFit: 'cover' }}
          />
        ) : (
          <div
            style={{
              width: logoSize,
              height: logoSize,
              borderRadius: logoRadius,
              backgroundColor: row.display_color ?? '#D4537E',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 24,
              border: '1px solid #E8E6E1',
              fontSize: Math.round(logoSize * 0.28),
              fontWeight: 500,
              color: row.text_color ?? '#FFFFFF',
            }}
          >
            {getAbbreviation(row.name)}
          </div>
        )}

        {/* Group name + "Quiz" (display:flex required by Satori/next-og) */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            fontSize: 56,
            fontWeight: 700,
            color: '#2C2C2A',
            marginBottom: 8,
            textAlign: 'center',
            padding: '0 40px',
          }}
        >
          {`${row.name} Quiz`}
        </div>

        {/* Subtitle */}
        <div style={{ display: 'flex', justifyContent: 'center', fontSize: 24, color: '#888780', marginBottom: 36, textAlign: 'center' }}>
          {/* Redesign only: the General K-pop category reads "... Know K-pop" (owner, 2026-10-06). */}
          {`Test How Well You Know ${UX_V1 ? knowSubject(row.slug, row.name) : row.name}`}
        </div>

        {/* Stats row */}
        <div style={{ display: 'flex', gap: 56 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ display: 'flex', fontSize: 40, fontWeight: 700, color: '#D4537E', fontVariantNumeric: 'tabular-nums' }}>
              {row.quiz_count}
            </div>
            <div style={{ display: 'flex', fontSize: 16, color: '#B4B2A9', textTransform: 'uppercase', letterSpacing: 1 }}>
              quizzes
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ display: 'flex', fontSize: 40, fontWeight: 700, color: '#D4537E', fontVariantNumeric: 'tabular-nums' }}>
              {row.total_plays.toLocaleString('en-US')}
            </div>
            <div style={{ display: 'flex', fontSize: 16, color: '#B4B2A9', textTransform: 'uppercase', letterSpacing: 1 }}>
              plays
            </div>
          </div>
        </div>

        {/* Watermark */}
        <div style={{ display: 'flex', position: 'absolute', bottom: 32, fontSize: 18, color: '#B4B2A9' }}>
          {siteAddress()}
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
