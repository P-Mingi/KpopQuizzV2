// KpopCards CARDS-UPGRADE-1 (lane C): GET /api/cards/share/<n>?f=story|og, the share image of a Gold or Full Art card (C1 #3, O1 #10, decisions D-20 and D-21).
// Public: no session, so a link preview can fetch it. Hub build with NET_CARDS and NET_CARDS_INVITES on, else 404 (the 404 of any closed URL); the private launch bars it like the
// other Cards routes; 404 for a card that is not in packs, whose edition is not Gold or Full Art, or that has no photo. It shows the card's own licensed photo, the edition, its
// credit line (the licence's condition) and "Open your free pack: bunnyverse.org/kpopcards". Never a nickname, never a group logo, never an age or a date.
// 1080 x 1920 for a story, 1200 x 630 for a link preview. Cached for a day.
import { ImageResponse } from 'next/og';

import { closed, privateGate } from '@/lib/cards/api';
import { cardsOpen } from '@/lib/cards/flags';
import { shareable } from '@/lib/cards/rhythm-view';
import { RARITY_LABEL, creditLine } from '@/lib/cards/rules';
import { loadCatalog } from '@/lib/cards/ui-catalog';
import { photoPicture } from '@/lib/cards/ui-model';
import { upgradeFlags } from '@/lib/cards/upgrade-flags';
import { SHARE_IMAGE } from '@/lib/kpopcards/upgrade-contract';
import { ogFonts, rabbitDataUri } from '@/lib/og/assets';

import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const SHARE_CACHE = 'public, max-age=86400';
const SHARE_CTA = 'Open your free pack: bunnyverse.org/kpopcards';

const INK = '#FFFFFF';
const SOFT = 'rgba(255,255,255,0.74)';
const EDITION_COLOR = { gold: '#FFC94D', full: '#FF76B6' } as const;

function Card({ w, h, src, focus, color }: { w: number; h: number; src: string; focus: { x: number; y: number }; color: string }): React.ReactElement {
  return (
    <div style={{ display: 'flex', width: w, height: h, borderRadius: Math.round(w * 0.06), overflow: 'hidden', border: `${Math.max(4, Math.round(w * 0.012))}px solid ${color}`, background: '#14101C' }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={src} width={w} height={h} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${focus.x}% ${focus.y}%` }} />
    </div>
  );
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ n: string }> }): Promise<Response> {
  if (!cardsOpen() || !upgradeFlags().invites) return closed();
  const gated = await privateGate();
  if (gated) return gated;
  const { n: raw } = await params;
  const f = new URL(req.url).searchParams.get('f') ?? 'story';
  if (!/^\d{1,9}$/.test(raw) || (f !== 'story' && f !== 'og')) return closed();
  const cat = await loadCatalog();
  const card = cat?.cards.find((c) => c.n === Number(raw));
  if (!card || !shareable(card.edition) || !card.photo) return closed();
  const pic = photoPicture(card.photo);
  if (!pic) return closed();
  const color = card.edition === 'full' ? EDITION_COLOR.full : EDITION_COLOR.gold;
  const edition = RARITY_LABEL[card.rarity];
  const credit = creditLine(card.photo, card.photo.slot);
  const focus = { x: card.photo.focalX ?? 50, y: card.photo.focalY ?? 30 };
  const { w, h } = SHARE_IMAGE[f];
  const bg = `linear-gradient(160deg, #1B1230 0%, #2A1747 55%, ${card.edition === 'full' ? '#4A1636' : '#3A2A08'} 100%)`;
  const sub = [card.group, `${edition} edition`].filter(Boolean).join(' · ');
  const story = f === 'story';
  const cw = story ? 760 : 349;
  const ch = story ? 1175 : 540;
  const tree = (
    <div style={{ display: 'flex', flexDirection: story ? 'column' : 'row', alignItems: 'center', justifyContent: story ? 'space-between' : 'flex-start', width: w, height: h, background: bg, color: INK, fontFamily: 'Inter', padding: story ? '84px 80px' : '45px 56px', gap: story ? 0 : 56 }}>
      {story ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={rabbitDataUri()} width={64} height={64} />
          <div style={{ display: 'flex', fontSize: 44, fontWeight: 800, letterSpacing: 2 }}>KPOPCARDS</div>
        </div>
      ) : null}
      <Card w={cw} h={ch} src={pic.src} focus={focus} color={color} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: story ? 'center' : 'flex-start', textAlign: story ? 'center' : 'left', gap: story ? 14 : 16, ...(story ? {} : { flex: 1 }) }}>
        {!story ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            <img src={rabbitDataUri()} width={44} height={44} />
            <div style={{ display: 'flex', fontSize: 30, fontWeight: 800, letterSpacing: 2 }}>KPOPCARDS</div>
          </div>
        ) : null}
        <div style={{ display: 'flex', padding: story ? '10px 30px' : '6px 22px', borderRadius: 999, background: color, color: '#1A1714', fontSize: story ? 40 : 28, fontWeight: 800 }}>{edition}</div>
        <div style={{ display: 'flex', fontSize: story ? 64 : 46, fontWeight: 800, lineHeight: 1.1 }}>{card.name}</div>
        <div style={{ display: 'flex', fontSize: story ? 34 : 26, fontWeight: 700, color: SOFT }}>{sub}</div>
        <div style={{ display: 'flex', fontSize: story ? 26 : 19, fontWeight: 700, color: SOFT, lineHeight: 1.3, maxWidth: story ? 920 : 640 }}>{credit}</div>
        <div style={{ display: 'flex', fontSize: story ? 40 : 28, fontWeight: 800, color, marginTop: story ? 14 : 8 }}>{SHARE_CTA}</div>
      </div>
    </div>
  );
  return new ImageResponse(tree as never, { width: w, height: h, fonts: ogFonts().map((x) => ({ ...x })), headers: { 'cache-control': SHARE_CACHE } });
}
