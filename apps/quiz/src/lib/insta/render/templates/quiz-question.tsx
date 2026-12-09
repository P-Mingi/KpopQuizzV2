// Board: quiz-1b-bunnypop-q (question slide, same family as the cover). 1080x1350. Pink is the board; violet and teal swap the same roles to their own deep ink and pale field.
import type { ReactElement } from 'react';

import { COLOURWAYS } from '../brand';
import type { QuizQuestionInput } from '../types';
import { Arrow, Art, dotGrid, em, Sparkle, UNBOUNDED, Wordmark } from './shared';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

export function QuizQuestion({ group, index, total, question, options, sources, path, colourway }: QuizQuestionInput): ReactElement {
  const p = COLOURWAYS[colourway];
  const ink = p.deep;
  const dots = Array.from({ length: Math.max(0, total - 1) }, (_v, i) => i);
  return (
    <div style={{ width: 1080, height: 1350, display: 'flex', position: 'relative', overflow: 'hidden', background: p.light, fontFamily: 'Inter', color: ink }}>
      <div style={{ position: 'absolute', top: -210, right: -190, width: 560, height: 560, borderRadius: 280, background: p.accent }} />
      <div style={{ position: 'absolute', bottom: 300, left: -60, width: 260, height: 300, ...dotGrid(p.accent, 28, 3.3), opacity: 0.35 }} />
      <Sparkle size={50} fill={ink} style={{ top: 122, right: 300 }} />

      <div style={{ display: 'flex', flexDirection: 'column', width: 1080, height: 1350, boxSizing: 'border-box', padding: '64px 72px 66px', position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Wordmark size={28} tile={60} radius={18} gap={16} />
          <div style={{ display: 'flex', background: '#fff', color: ink, fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 20, padding: '12px 22px', borderRadius: 999 }}>{`${group.toUpperCase()} QUIZ`}</div>
        </div>

        <div style={{ display: 'flex', marginTop: 52, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 30, letterSpacing: em(-0.01, 30) }}>{`QUESTION ${index} OF ${total}`}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', width: 58, height: 22, borderRadius: 999, background: ink }} />
            {dots.map((i) => (
              <div key={i} style={{ display: 'flex', width: 22, height: 22, borderRadius: 11, border: `4px solid ${ink}`, background: '#fff', boxSizing: 'border-box' }} />
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 70, position: 'relative', background: '#fff', border: `5px solid ${ink}`, borderRadius: 44, padding: '44px 52px 48px', boxShadow: `0 12px 0 ${ink}` }}>
          <Art id="mascot-think" width={120} height={120} style={{ position: 'absolute', top: -64, right: 40 }} />
          <div style={{ display: 'flex', alignSelf: 'flex-start', background: p.accent, color: '#fff', fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 20, padding: '8px 18px', borderRadius: 999 }}>ONLY TRUE FANS</div>
          <div style={{ display: 'flex', marginTop: 18, fontFamily: UNBOUNDED, fontWeight: 600, fontSize: 54, lineHeight: 1.14, letterSpacing: em(-0.02, 54) }}>{question}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 40, gap: 18 }}>
          {options.map((o, i) => (
            <div key={LETTERS[i]} style={{ display: 'flex', alignItems: 'center', gap: 24, height: 104, boxSizing: 'border-box', background: '#fff', border: `4px solid ${ink}`, borderRadius: 999, padding: '0 30px 0 14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 72, height: 72, borderRadius: 36, background: p.accent, color: '#fff', fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 32 }}>{LETTERS[i]}</div>
              <div style={{ display: 'flex', fontWeight: 800, fontSize: 40 }}>{o}</div>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', marginTop: 'auto', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span style={{ fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 30, letterSpacing: em(-0.01, 30) }}>Answer on the last slide</span>
              <Arrow size={38} stroke={ink} />
            </div>
            <div style={{ display: 'flex', fontWeight: 800, fontSize: 26, color: p.accent }}>{path}</div>
          </div>
          <div style={{ display: 'flex', flexShrink: 0, border: `2px solid ${ink}`, borderRadius: 999, padding: '9px 16px', fontWeight: 600, fontSize: 18 }}>{`Source: ${sources}`}</div>
        </div>
      </div>
    </div>
  );
}
