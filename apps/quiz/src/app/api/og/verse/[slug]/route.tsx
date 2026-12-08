import { ImageResponse } from 'next/og';

import { VERSE_LOGO_DATA_URI } from '../logo-data';

import { createServerClient } from '@/lib/supabase/server';
import { SITE } from '@/lib/site/registry';

import type { NextRequest } from 'next/server';

// V-IDENTITY step 2 (surface: OG) - the Verse world OG template. Violet system,
// KpopVerse brand, the group's name on its colours. Mirrors /api/og/group but in the Verse identity. Every text node
// carries display:flex (Satori).
// SEO-2 A7-18 (owner rule: no group logo; rulebook 6.6): groups.logo_url (a group logo, or a picture on another host, with no recorded
// licence) is neither selected nor fetched: the tile is the group's initials on its colour, as /api/og/group draws it. The only image of the
// card is our own KpopVerse mark (a data URI).

const VIOLET = '#7c5cfc';
const INK = '#f4f1f8';
const SUB = '#b3a7d6';
const BG = '#14111c';

function abbreviate(name: string): string {
  return name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();
}

/** GET /api/og/verse/[slug] - per-space KpopVerse OG card (1200x630). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  // KpopVerse runs on the kpop build only (lot BRAND-OG-1, fix C): /api/ is shared by every build, so the anime and hub builds draw no group logo here.
  if (SITE.id !== 'kpop') return new Response('Not found', { status: 404 });
  const { slug } = await params;
  const supabase = await createServerClient();
  const { data: group } = await supabase
    .from('groups')
    .select('name, fandom_name, display_color, text_color')
    .eq('slug', slug)
    .single();
  if (!group) return new Response('Not found', { status: 404 });

  const row = group as { name: string; fandom_name: string; display_color: string | null; text_color: string | null };
  const tileSize = 128;

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', backgroundColor: BG, fontFamily: 'sans-serif', padding: 64, position: 'relative' }}>
        {/* faint violet glow top-right */}
        <div style={{ position: 'absolute', top: -160, right: -120, width: 520, height: 520, borderRadius: '50%', backgroundColor: 'rgba(124,92,252,0.18)', display: 'flex' }} />

        {/* eyebrow: KpopVerse */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ display: 'flex', position: 'relative', width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
            <img src={VERSE_LOGO_DATA_URI} width={46} height={46} style={{ objectFit: 'contain' }} />
          </div>
          <div style={{ display: 'flex', fontSize: 26, fontWeight: 800, letterSpacing: -0.5 }}>
            <span style={{ color: INK }}>Kpop</span><span style={{ color: VIOLET }}>Verse</span>
          </div>
        </div>

        {/* group identity */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
          <div style={{ width: tileSize, height: tileSize, borderRadius: 26, backgroundColor: row.display_color ?? VIOLET, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40, fontWeight: 700, color: row.text_color ?? '#fff' }}>
            {abbreviate(row.name)}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 74, fontWeight: 800, color: INK, lineHeight: 1.02, letterSpacing: -2 }}>{row.name}</div>
            <div style={{ display: 'flex', fontSize: 32, color: SUB, marginTop: 6 }}>{`the ${row.fandom_name} home`}</div>
          </div>
        </div>

        {/* footer line */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', fontSize: 22, color: SUB }}>Fans build their fandom&rsquo;s home here</div>
          <div style={{ display: 'flex', fontSize: 20, color: 'rgba(255,255,255,0.34)' }}>{`${SITE.domain}/verse`}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
