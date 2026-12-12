// Content of quiz-3b-editorial-answer (ranked answers with the source of each, the player percentage, the comment call), restyled in Bunny Pop (the family of quiz-1-bunnypop and quiz-1b).
// There is no Bunny Pop board of this slide: the owner validates it in the PR. 1080x1350. Every row carries its source; the percentage line is absent when the helper gave no value.
import type { ReactElement } from 'react';

import { COLOURWAYS } from '../brand';
import type { QuizAnswersInput } from '../types';
import { Art, em, Sparkle, UNBOUNDED, Wordmark } from './shared';

export function QuizAnswers({ group, rows, playerPct, path, colourway }: QuizAnswersInput): ReactElement {
  const p = COLOURWAYS[colourway];
  const ink = p.deep;
  const n = rows.length;
  const rowH = n >= 5 ? 128 : 144;
  return (
    <div style={{ width: 1080, height: 1350, display: 'flex', position: 'relative', overflow: 'hidden', background: p.accent, fontFamily: 'Inter', color: '#fff' }}>
      <div style={{ position: 'absolute', right: -170, bottom: -170, width: 690, height: 690, borderRadius: 345, background: p.deep }} />
      <div style={{ position: 'absolute', top: 120, right: 0, width: 330, height: 300, backgroundImage: `radial-gradient(${p.light} 3px, transparent 3.6px)`, backgroundSize: '30px 30px', opacity: 0.3 }} />
      <Sparkle size={58} fill={p.light} style={{ top: 150, right: 120 }} />
      <Sparkle size={36} fill={p.spark} style={{ top: 290, right: 64 }} />

      <div style={{ display: 'flex', flexDirection: 'column', width: 1080, height: 1350, boxSizing: 'border-box', padding: '64px 72px 56px', position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Wordmark size={30} tile={60} radius={18} border="4px solid #fff" gap={16} />
          <div style={{ display: 'flex', background: p.light, color: p.deep, fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 22, padding: '14px 24px', borderRadius: 999 }}>{`${group.toUpperCase()} QUIZ`}</div>
        </div>

        <div style={{ display: 'flex', marginTop: 34, fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 96, lineHeight: 1, letterSpacing: em(-0.03, 96), color: p.light, textShadow: `8px 8px 0 ${p.deep}` }}>THE ANSWERS</div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 28, gap: 14 }}>
          {rows.map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 22, height: rowH, boxSizing: 'border-box', background: '#fff', color: ink, border: `4px solid ${ink}`, borderRadius: 40, padding: '0 28px 0 16px', boxShadow: `0 6px 0 ${ink}` }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 72, height: 72, flexShrink: 0, borderRadius: 36, background: p.accent, color: '#fff', fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 32 }}>{i + 1}</div>
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 4 }}>
                <div style={{ display: 'flex', fontWeight: 700, fontSize: 21, color: p.accent }}>{r.prompt}</div>
                <div style={{ display: 'flex', fontFamily: UNBOUNDED, fontWeight: 800, fontSize: r.answer.length > 26 ? 28 : 36, lineHeight: 1.1, letterSpacing: em(-0.02, 36) }}>{r.answer}</div>
              </div>
              <div style={{ display: 'flex', flexShrink: 0, border: `2px solid ${ink}`, borderRadius: 999, padding: '6px 14px', fontWeight: 700, fontSize: 16 }}>{r.source}</div>
            </div>
          ))}
        </div>

        {playerPct ? (
          <div style={{ display: 'flex', alignItems: 'center', marginTop: 26, gap: 24 }}>
            <div style={{ display: 'flex', fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 120, lineHeight: 0.9, letterSpacing: em(-0.05, 120), textShadow: `7px 7px 0 ${p.deep}` }}>{playerPct.printed}</div>
            <div style={{ display: 'flex', flex: 1, fontWeight: 800, fontSize: 30, lineHeight: 1.14, color: p.light }}>{`of kpopquiz.org players got question ${playerPct.questionNo} right`}</div>
          </div>
        ) : null}

        <div style={{ display: 'flex', marginTop: 'auto', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', background: '#fff', color: p.deep, padding: '20px 34px', borderRadius: 999, boxShadow: `0 8px 0 ${p.deep}`, fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 34, letterSpacing: em(-0.02, 34) }}>{`Comment your score /${n}`}</div>
            <div style={{ display: 'flex', fontWeight: 800, fontSize: 28, color: p.light }}>{`Play the full quiz: ${path}`}</div>
          </div>
          <Art id="mascot-celebrate" width={150} height={150} />
        </div>
      </div>
    </div>
  );
}
