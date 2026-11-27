import { ImageResponse } from 'next/og';

import { getDleDay } from '@/lib/dle/read';
import { secondsUntilReset } from '@/lib/dle/day';
import { parseShareImage } from '@/lib/dle/share-image';
import { bigMarkTree } from '@/lib/og/big-mark';
import { dleFamily } from '@/lib/og/families';
import { ogFonts, rabbitDataUri } from '@/lib/og/assets';
import { dleOpen } from '@/lib/site/hub/daily-guess';

import type { NextRequest } from 'next/server';

// Daily games: the share image of a game page and of a shared result, in the family "Big mark" (BRAND-OG.md 2.3, lot BRAND-OG-1): a full-bleed ground, the white rabbit and the name
// big inside the centre square, the number of the day (#N, from getDleDay) in the right wing. 1200x630. It never knows the answer. 404 on any build but the hub's and while the flag is
// off: same as any unknown URL. A shared result (`r`) draws the player's own rows and "<n> guesses", and no number (its URL carries no date).
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const v = dleOpen() ? parseShareImage(searchParams.get('game'), searchParams.get('locale'), searchParams.get('r')) : null;
  if (!v) return new Response('Not found', { status: 404 });
  // The number of the day: a failed read prints no number, never a wrong one.
  const day = v.counts.length > 0 ? null : await getDleDay(v.game.id).catch(() => null);
  const spec = dleFamily(v.game, v.locale, day?.game_no ?? null, v.counts);
  return new ImageResponse(bigMarkTree(spec, { rabbit: rabbitDataUri() }) as never, {
    width: 1200,
    height: 630,
    fonts: ogFonts().map((f) => ({ ...f })),
    headers: {
      'cache-control': v.counts.length > 0
        ? 'public, max-age=86400, s-maxage=31536000, immutable'
        : `public, max-age=3600, s-maxage=${Math.max(60, secondsUntilReset(new Date()))}, stale-while-revalidate=600`,
    },
  });
}
