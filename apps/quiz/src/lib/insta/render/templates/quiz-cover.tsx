// Board: quiz-1-bunnypop (pink), quiz-1-bunnypop-v2 (violet), quiz-1-bunnypop-v3 (teal). 1080x1350.
import type { ReactElement } from 'react';

import { COLOURWAYS } from '../brand';
import type { QuizCoverInput } from '../types';
import { Kerned } from './kerned';
import { Arrow, Art, dotGrid, em, Sparkle, UNBOUNDED, Wordmark } from './shared';

export function QuizCover({ group, questionCount, path, colourway }: QuizCoverInput): ReactElement {
  const p = COLOURWAYS[colourway];
  const big = `${questionCount}/${questionCount}`;
  const groupTag = group.toUpperCase();
  return (
    <div style={{ width: 1080, height: 1350, display: 'flex', position: 'relative', overflow: 'hidden', background: p.accent, fontFamily: 'Inter', color: '#fff' }}>
      <div style={{ position: 'absolute', top: 120, right: 0, width: 330, height: 380, ...dotGrid(p.light, 30, 3.3), opacity: 0.3 }} />
      <div style={{ position: 'absolute', right: -170, bottom: -170, width: 690, height: 690, borderRadius: 345, background: p.deep }} />
      <div style={{ position: 'absolute', right: 120, bottom: 340, width: 250, height: 250, borderRadius: 125, border: `4px dashed ${p.light}`, opacity: 0.45 }} />
      <Sparkle size={92} fill={p.light} style={{ top: 286, right: 112 }} />
      <Sparkle size={44} fill={p.spark} style={{ top: 470, right: 236 }} />
      <Sparkle size={58} fill={p.light} style={{ top: 640, right: 84 }} />
      <Art id="rabbit-white-stars" width={380} height={440} style={{ position: 'absolute', right: 40, bottom: 44, objectFit: 'contain' }} />

      <div style={{ display: 'flex', flexDirection: 'column', width: 1080, height: 1350, boxSizing: 'border-box', padding: '64px 72px', position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Wordmark size={30} tile={60} radius={18} border="4px solid #fff" gap={16} />
          <div style={{ display: 'flex', background: p.light, color: p.deep, fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 22, padding: '14px 24px', borderRadius: 999 }}>{`${groupTag} QUIZ`}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 64, color: p.light }}>
          <Kerned text="ONLY TRUE" family={UNBOUNDED} weight={800} size={108} ls={-3.24} lh={110.16} />
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ display: 'flex', background: '#fff', color: p.deep, padding: '0 20px', borderRadius: 26, transform: 'rotate(-2.5deg)', boxShadow: `8px 8px 0 ${p.spark}`, marginRight: 23.54 }}><Kerned text={groupTag} family={UNBOUNDED} weight={800} size={108} ls={-3.24} lh={110.16} /></div>
            <Kerned text="FANS" family={UNBOUNDED} weight={800} size={108} ls={-3.24} lh={110.16} />
          </div>
          <Kerned text="GET" family={UNBOUNDED} weight={800} size={108} ls={-3.24} lh={110.16} />
        </div>

        <Kerned text={big} family={UNBOUNDED} weight={800} size={330} ls={-16.5} lh={283.8} style={{ color: '#fff', textShadow: `14px 14px 0 ${p.deep}` }} />

        <div style={{ display: 'flex', marginTop: 36, gap: 14, alignItems: 'center' }}>
          <div style={{ display: 'flex', background: colourway === 'pink' ? p.deep : p.spark, color: p.chipText, fontWeight: 800, fontSize: 24, padding: '14px 24px', borderRadius: 999, transform: 'rotate(-3deg)' }}>{`${questionCount} QUESTIONS`}</div>
          <div style={{ display: 'flex', border: `3px solid ${p.light}`, color: p.light, fontWeight: 800, fontSize: 24, padding: '11px 22px', borderRadius: 999 }}>Sourced facts</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', gap: 26, alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, background: '#fff', color: p.deep, padding: '26px 40px', borderRadius: 999, boxShadow: `0 10px 0 ${p.deep}` }}>
            <span style={{ fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 44, letterSpacing: em(-0.02, 44) }}>Swipe to play</span>
            <Arrow size={46} stroke={p.deep} />
          </div>
          <div style={{ display: 'flex', fontWeight: 800, fontSize: 32, color: p.light, letterSpacing: em(0.01, 32) }}>{path}</div>
        </div>
      </div>
    </div>
  );
}
