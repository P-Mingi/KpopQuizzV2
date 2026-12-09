// Board: news-5-explainer (explainer cover, polaroid image slot). 1080x1350.
// Slot modes as in news-cover: placeholder, photo (with credit), transparent (Canva export: the image area of the polaroid is a hole), none (no polaroid photo, pink panel).
import type { ReactElement } from 'react';

import { Kerned } from './kerned';
import { Art, CameraIcon, hs, Photo, Wordmark } from './shared';
import type { ExplainerCoverInput } from '../types';

const INK = '#1E1B2E';
const TAB_COLOURS = ['', '#FFE58A', '#BFEBD5', '#D9CCFF'] as const;
export const GRID_BG = { backgroundColor: '#FCFBF7', backgroundImage: 'linear-gradient(#DDE6F1 1px, transparent 1px), linear-gradient(90deg, #DDE6F1 1px, transparent 1px)', backgroundSize: '40px 40px, 40px 40px' } as const;

export function Tabs({ top, accent, widths }: { top: number; accent: string; widths: readonly number[] }): ReactElement {
  return (
    <div style={{ position: 'absolute', right: 0, top, display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-end', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(40)}}>
      {widths.map((w, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: w, height: 96, background: i === 0 ? accent : TAB_COLOURS[i], color: i === 0 ? '#fff' : INK, borderRadius: '16px 0 0 16px' }}>{i + 1}</div>
      ))}
    </div>
  );
}

export function SampleTag(): ReactElement {
  return <div style={{ display: 'flex', background: 'rgba(209,58,110,0.22)', padding: '6px 18px', fontWeight: 800, fontSize: 14, letterSpacing: '3px', transform: 'rotate(3deg)' }}>SAMPLE</div>;
}

export function ExplainerCover(input: ExplainerCoverInput): ReactElement {
  const accent = input.accent ?? '#D13A6E';
  const slot = input.slot;
  const imageInner =
    slot.mode === 'photo' ? <Photo src={slot.photo.dataUri} width={476} height={390} /> :
    slot.mode === 'placeholder' ? (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', gap: 10, color: '#8A2A4C' }}>
        <CameraIcon size={76} stroke="#8A2A4C" width={1.6} />
        <div style={{ display: 'flex', fontWeight: 800, fontSize: 28 }}>Your image</div>
        <div style={{ display: 'flex', fontWeight: 600, fontSize: 19 }}>Your own photo, or a licensed one</div>
      </div>
    ) : null;
  const imageBox = slot.mode === 'transparent' ? { background: '#ffffff' } : slot.mode === 'photo' ? { background: '#F6E3EA' } : { background: '#F6E3EA', border: '3px dashed #E7A9BE' };
  const credit = slot.mode === 'photo' ? slot.photo.credit : slot.mode === 'placeholder' ? 'Photo: [credit]' : null;

  return (
    <div style={{ width: 1080, height: 1350, display: 'flex', position: 'relative', overflow: 'hidden', fontFamily: 'Inter', color: INK, ...GRID_BG }}>
      <div style={{ position: 'absolute', left: 52, top: 0, bottom: 0, width: 2, background: '#F4A7BF' }} />
      <Tabs top={260} accent={accent} widths={[50, 50, 50, 50]} />
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 1080, height: 1350, boxSizing: 'border-box', padding: '64px 84px 56px', position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Wordmark size={24} tile={48} radius={12} gap={12} font="Inter" weight={800} />
          {input.sample ? <SampleTag /> : <div style={{ display: 'flex' }} />}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', background: '#FFD3E2', padding: '6px 12px', fontWeight: 800, fontSize: 20, letterSpacing: '4px', transform: 'rotate(-1.5deg)' }}>KPOPVERSE EXPLAINS</div>
          <div style={{ display: 'flex', flexDirection: 'column', position: 'relative', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(150), lineHeight: "141px", marginTop: 14 }}>
            {input.lines.map((l, i) => <Kerned key={i} text={l} family="Caveat" weight={700} size={hs(150)} lh={141} />)}
            <svg width={520} height={36} viewBox="0 0 600 40" style={{ position: 'absolute', left: 0, bottom: -16 }}>
              <path d="M6 26 C120 8 260 34 380 18 S540 12 594 22" fill="none" stroke={accent} strokeWidth={9} strokeLinecap="round" />
            </svg>
          </div>
          {input.slideCount !== null ? (
            <div style={{ display: 'flex', alignItems: 'center', fontWeight: 800, fontSize: 44, marginTop: 30 }}>
              <div style={{ display: 'flex', marginRight: 12 }}>Explained in</div>
              <div style={{ display: 'flex', background: accent, color: '#fff', padding: '0 14px', transform: 'rotate(-1.5deg)' }}>{`${input.slideCount} slides`}</div>
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 36, position: 'relative' }}>
          <div style={{ display: 'flex', flexDirection: 'column', position: 'relative', width: 520, flexShrink: 0, boxSizing: 'border-box', background: '#fff', padding: '22px 22px 18px', transform: 'rotate(-2.5deg)', boxShadow: '0 14px 0 rgba(30,27,46,0.08), 0 0 0 1px rgba(30,27,46,0.08)' }}>
            <div style={{ position: 'absolute', top: -22, left: 180, width: 160, height: 44, backgroundImage: 'repeating-linear-gradient(45deg, rgba(255,211,226,0.95) 0 10px, rgba(244,167,191,0.95) 10px 20px)', transform: 'rotate(3deg)' }} />
            <div style={{ display: 'flex', height: 390, boxSizing: 'border-box', overflow: 'hidden', ...imageBox }}>{imageInner}</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 12 }}>
              <div style={{ display: 'flex', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(38)}}>{input.caption}</div>
              {credit ? <div style={{ display: 'flex', fontWeight: 700, fontSize: 15, color: '#6B6680' }}>{credit}</div> : null}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 26, paddingTop: 18 }}>
            <div style={{ display: 'flex', flexDirection: 'column', position: 'relative', width: 340, boxSizing: 'border-box', background: '#FFF0A6', padding: '28px 28px 30px', transform: 'rotate(1.5deg)', boxShadow: '0 10px 0 rgba(30,27,46,0.08)' }}>
              <div style={{ display: 'flex', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(44), lineHeight: "44px" }}>In this post</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16, fontWeight: 600, fontSize: 22 }}>
                {input.items.map((t, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ display: 'flex', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(34), color: accent, width: 20 }}>{i + 1}</div>
                    <div style={{ display: 'flex' }}>{t}</div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingLeft: 10 }}>
              <Art id="mascot-think" width={88} height={88} />
              <div style={{ display: 'flex', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(46), color: accent }}>swipe!</div>
              <svg width={110} height={44} viewBox="0 0 190 56">
                <path d="M6 34 C50 10 110 48 170 24" fill="none" stroke={INK} strokeWidth={6} strokeLinecap="round" />
                <path d="M150 12 L172 24 L152 40" fill="none" stroke={INK} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
          <div style={{ display: 'flex', fontWeight: 700, fontSize: 22 }}>Full story: link in our Story</div>
          <div style={{ display: 'flex', fontWeight: 800, fontSize: 22, borderBottom: `3px solid ${accent}` }}>{input.path}</div>
        </div>
      </div>
    </div>
  );
}
