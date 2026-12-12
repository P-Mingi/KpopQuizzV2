// Board: news-2-bunnypop (article cover, image slot on the first page). 1080x1350.
// Slot modes: placeholder (the board's dashed "Your image"), photo (rights-passed, with its credit), transparent (Canva export: a hole, no placeholder, no credit pill).
// layer: 'full' draws everything; for the Canva export, 'base' draws the card without what overlaps the slot and 'overlay' draws only the burst and the mascot on a clear ground.
import type { ReactElement } from 'react';

import { Kerned } from './kerned';
import { Art, CameraIcon, Photo, UNBOUNDED, Wordmark } from './shared';
import type { NewsInput } from '../types';

const DEEP = '#8A2A4C';
// The slot: x 72 to 1008, y 144 to 596 (padding 60/72, header 56, gap 28), radius 44.
const SLOT = { x: 72, y: 144, w: 936, h: 452 } as const;

function Burst(): ReactElement {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'absolute', left: SLOT.x - 26, top: SLOT.y - 34, width: 150, height: 150, transform: 'rotate(-10deg)' }}>
      <svg width={150} height={150} viewBox="0 0 160 160" style={{ position: 'absolute', left: 0, top: 0 }}>
        <polygon points="80,2 96.6,18.2 119,12.5 125.3,34.7 147.5,41 141.8,63.4 158,80 141.8,96.6 147.5,119 125.3,125.3 119,147.5 96.6,141.8 80,158 63.4,141.8 41,147.5 34.7,125.3 12.5,119 18.2,96.6 2,80 18.2,63.4 12.5,41 34.7,34.7 41,12.5 63.4,18.2" fill={DEEP} stroke="#fff" strokeWidth={4} strokeLinejoin="round" />
      </svg>
      <div style={{ display: 'flex', fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 40, color: '#fff', marginTop: 2 }}>NEW</div>
    </div>
  );
}

export function NewsCover(input: NewsInput): ReactElement {
  const accent = input.accent ?? '#D13A6E';
  const layer = input.layer ?? 'full';
  const slot = input.slot;
  const mascotBig = <Art id="mascot-celebrate" width={112} height={112} style={{ position: 'absolute', left: SLOT.x + SLOT.w - 18 - 112, top: SLOT.y + SLOT.h + 34 - 112 }} />;

  if (layer === 'overlay') {
    return (
      <div style={{ width: 1080, height: 1350, display: 'flex', position: 'relative' }}>
        <Burst />
        {mascotBig}
      </div>
    );
  }

  const inner =
    slot.mode === 'photo' ? <Photo src={slot.photo.dataUri} width={SLOT.w} height={SLOT.h} style={{ borderRadius: 44 }} /> :
    slot.mode === 'placeholder' ? (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', gap: 14 }}>
        <CameraIcon size={88} stroke="#fff" width={1.6} />
        <Kerned text="Your image" family={UNBOUNDED} weight={800} size={34} lh={40.8} />
        <div style={{ display: 'flex', fontSize: 22, fontWeight: 600, color: '#FFE3EC' }}>Your own photo, or one with a licence you can credit</div>
      </div>
    ) : null;
  const slotStyle = slot.mode === 'photo'
    ? { background: 'rgba(255,255,255,0.16)' }
    : slot.mode === 'transparent' ? { background: '#ffffff' } : { background: 'rgba(255,255,255,0.16)', border: '4px dashed rgba(255,255,255,0.75)' };

  const showQuiz = input.quizPlays !== null;
  return (
    <div style={{ width: 1080, height: 1350, display: 'flex', position: 'relative', overflow: 'hidden', background: accent, fontFamily: 'Inter', color: '#fff' }}>
      <div style={{ position: 'absolute', right: -140, top: 150, width: 520, height: 520, borderRadius: 260, background: 'rgba(255,255,255,0.12)' }} />
      <div style={{ display: 'flex', flexDirection: 'column', width: 1080, height: 1350, boxSizing: 'border-box', padding: '60px 72px 56px', position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Wordmark size={28} tile={56} radius={16} border="3px solid #fff" gap={14} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', background: DEEP, borderRadius: 999, padding: '10px 20px', fontFamily: UNBOUNDED, fontWeight: 700, fontSize: 18, letterSpacing: '2px' }}>NEWS</div>
            {input.sample ? <div style={{ display: 'flex', border: '2px dashed #fff', borderRadius: 999, padding: '8px 16px', fontSize: 14, fontWeight: 800, letterSpacing: '3px' }}>SAMPLE</div> : null}
          </div>
        </div>

        <div style={{ display: 'flex', marginTop: 28, height: 452, position: 'relative' }}>
          <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: SLOT.w, height: SLOT.h, borderRadius: 44, overflow: 'hidden', boxSizing: 'border-box', ...slotStyle }}>{inner}</div>
          {layer === 'full' && slot.mode === 'photo' && slot.photo.credit ? (
            <div style={{ display: 'flex', position: 'absolute', left: 24, bottom: 20, background: 'rgba(43,14,28,0.72)', color: '#fff', borderRadius: 999, padding: '8px 16px', fontSize: 16, fontWeight: 700 }}>{slot.photo.credit}</div>
          ) : null}
          {layer === 'full' && slot.mode === 'placeholder' ? (
            <div style={{ display: 'flex', position: 'absolute', left: 24, bottom: 20, background: 'rgba(43,14,28,0.72)', color: '#fff', borderRadius: 999, padding: '8px 16px', fontSize: 16, fontWeight: 700 }}>Photo: [credit]</div>
          ) : null}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 22, background: '#FFF4F7', color: DEEP, borderRadius: 48, padding: '40px 48px 44px', gap: 18, position: 'relative' }}>
          <div style={{ display: 'flex', alignSelf: 'flex-start', background: accent, color: '#fff', borderRadius: 999, padding: '10px 20px', fontFamily: UNBOUNDED, fontWeight: 700, fontSize: 18, letterSpacing: '2px' }}>{input.tag}</div>
          <Kerned text={input.headline} family={UNBOUNDED} weight={800} size={56} ls={-1} lh={60.48} wrapWidth={840} />
          <Kerned text={input.summary} family="Inter" weight={500} size={28} lh={39.76} wrapWidth={840} style={{ color: '#5A1F37' }} />
          <div style={{ display: 'flex', gap: 14, marginTop: 6 }}>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, border: `3px solid ${accent}`, background: '#fff', borderRadius: 28, padding: '16px 22px' }}>
              <div style={{ display: 'flex', fontSize: 14, fontWeight: 800, letterSpacing: '2px', color: accent }}>SOURCE</div>
              <div style={{ display: 'flex', fontSize: 23, fontWeight: 700, marginTop: 4 }}>{input.source}</div>
            </div>
            {showQuiz ? (
              <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'space-between', gap: 10, background: DEEP, color: '#fff', borderRadius: 28, padding: '16px 22px' }}>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'flex', fontSize: 14, fontWeight: 800, letterSpacing: '2px', color: '#FFC6D9' }}>{input.quizLabel}</div>
                  <div style={{ display: 'flex', fontSize: 23, fontWeight: 700, marginTop: 4 }}>{`${input.quizPlays} plays this week`}</div>
                </div>
                <Art id="mascot-celebrate" width={60} height={60} />
              </div>
            ) : null}
          </div>
        </div>

        <div style={{ display: 'flex', marginTop: 'auto', justifyContent: 'space-between', alignItems: 'center' }}>
          <Kerned text="Full story: link in our Story" family={UNBOUNDED} weight={700} size={22} lh={26.4} />
          <div style={{ display: 'flex', background: '#fff', color: DEEP, borderRadius: 999, padding: '14px 24px', fontSize: 22, fontWeight: 800 }}>{input.path}</div>
        </div>
      </div>
      {layer === 'full' ? <Burst /> : null}
      {layer === 'full' ? mascotBig : null}
    </div>
  );
}
