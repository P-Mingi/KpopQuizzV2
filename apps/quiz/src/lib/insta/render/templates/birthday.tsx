// Board: bday-2-bunnypop ("Sober pink field"). 1080x1350. Day and month only: dayMonth is built by formatDayMonth(), never an age and never a year.
// Slot modes: photo (Commons or owner photo with its credit), placeholder (preview), transparent (Canva export hole), none (the text version of the same template).
import type { ReactElement } from 'react';

import { Art, CameraIcon, em, Photo, Sparkle, Wordmark } from './shared';
import type { BirthdayInput } from '../types';

export function BirthdayCard(input: BirthdayInput): ReactElement {
  const accent = input.accent ?? '#D13A6E';
  const slot = input.slot;
  const frame = slot.mode === 'transparent' ? { background: '#ffffff' } : { background: 'rgba(255,255,255,0.16)' };
  return (
    <div style={{ width: 1080, height: 1350, display: 'flex', position: 'relative', overflow: 'hidden', background: accent, fontFamily: 'Inter', color: '#fff' }}>
      <div style={{ display: 'flex', flexDirection: 'column', width: 1080, height: 1350, boxSizing: 'border-box', padding: '64px 72px 60px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 48 }}>
          <Wordmark size={22} tile={44} radius={12} border="2px solid #fff" gap={12} font="Inter" weight={700} />
          {input.sample ? <div style={{ display: 'flex', border: '1.5px solid #fff', padding: '5px 10px', fontSize: 14, fontWeight: 600, letterSpacing: em(0.2, 14) }}>SAMPLE</div> : <div style={{ display: 'flex' }} />}
        </div>

        <div style={{ display: 'flex', marginTop: 32, height: 800, borderRadius: 28, overflow: 'hidden', position: 'relative', ...frame }}>
          {slot.mode === 'photo' ? <Photo src={slot.photo.dataUri} width={936} height={800} /> : null}
          {slot.mode === 'placeholder' ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', gap: 12 }}>
              <CameraIcon size={72} stroke="#fff" width={1.5} />
              <div style={{ display: 'flex', fontWeight: 700, fontSize: 26 }}>Licensed photo</div>
              <div style={{ display: 'flex', fontWeight: 500, fontSize: 18, color: '#FFE3EC' }}>A Commons photo with credit, or your own</div>
            </div>
          ) : null}
          {slot.mode === 'none' ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', position: 'relative' }}>
              <Sparkle size={140} fill="#FFF4F7" style={{ left: 90, top: 90 }} />
              <Sparkle size={80} fill="#FFD84D" style={{ right: 120, top: 150 }} />
              <Sparkle size={96} fill="#FFF4F7" style={{ right: 200, bottom: 120 }} />
              <Art id="mascot-celebrate" width={460} height={460} />
            </div>
          ) : null}
          {slot.mode === 'placeholder' ? <div style={{ display: 'flex', position: 'absolute', left: 20, bottom: 18, background: 'rgba(43,14,28,0.6)', padding: '6px 12px', borderRadius: 999, fontSize: 14, fontWeight: 600 }}>Photo: [author], [licence]</div> : null}
          {slot.mode === 'photo' && slot.photo.credit ? <div style={{ display: 'flex', position: 'absolute', left: 20, bottom: 18, background: 'rgba(43,14,28,0.6)', padding: '6px 12px', borderRadius: 999, fontSize: 14, fontWeight: 600 }}>{slot.photo.credit}</div> : null}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 36, gap: 8 }}>
          <div style={{ display: 'flex', fontSize: 18, fontWeight: 700, letterSpacing: em(0.24, 18), color: '#FFE3EC' }}>HAPPY BIRTHDAY</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={{ display: 'flex', fontFamily: 'Fraunces', fontWeight: 600, fontSize: 120, lineHeight: 1, letterSpacing: em(-0.02, 120) }}>{input.name}</div>
            <div style={{ display: 'flex', fontFamily: 'Fraunces', fontWeight: 500, fontSize: 44 }}>{input.dayMonth}</div>
          </div>
          <div style={{ display: 'flex', fontSize: 22, fontWeight: 600, letterSpacing: em(0.3, 22) }}>{input.group.toUpperCase()}</div>
        </div>

        <div style={{ display: 'flex', marginTop: 'auto', paddingTop: 18, borderTop: '1.5px solid rgba(255,255,255,0.6)', justifyContent: 'space-between', fontSize: 20, fontWeight: 600 }}>
          <div style={{ display: 'flex' }}>{input.wishLine}</div>
          <div style={{ display: 'flex' }}>{input.path}</div>
        </div>
      </div>
    </div>
  );
}
