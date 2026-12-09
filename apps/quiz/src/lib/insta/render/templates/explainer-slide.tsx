// Board: news-5b-explainer-slide (inner slide of the explainer carousel). 1080x1350.
import type { ReactElement } from 'react';

import { Kerned } from './kerned';
import { Art, hs, Wordmark } from './shared';
import { GRID_BG, SampleTag, Tabs } from './explainer-cover';
import type { ExplainerCell, ExplainerSlideInput } from '../types';

const INK = '#1E1B2E';
const COLS = 7;
// Card inner width 912 - 2 x 28 padding - 2 x 3 border = 850; seven columns and six gaps of 8.
const CELL_W = (850 - 6 * 8) / COLS;

function Cell({ c, accent }: { c: ExplainerCell; accent: string }): ReactElement {
  const final = c.kind === 'final';
  const beat = c.kind === 'beat';
  const box = final ? { background: accent, color: '#fff' } : beat ? { border: `2px solid ${accent}`, background: '#FFE3EC', color: '#8A93A6' } : { border: '2px solid #D5DEEA', color: '#8A93A6' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: CELL_W, height: 132, borderRadius: 10, padding: '8px 10px', boxSizing: 'border-box', fontWeight: 800, fontSize: 15, ...box }}>
      <div style={{ display: 'flex' }}>{c.day}</div>
      {c.note ? <div style={{ display: 'flex', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(final ? 30 : 26), lineHeight: 1, marginTop: 10, whiteSpace: 'nowrap', color: final ? '#fff' : accent }}>{c.note}</div> : null}
    </div>
  );
}

export function ExplainerSlide(input: ExplainerSlideInput): ReactElement {
  const accent = input.accent ?? '#D13A6E';
  const rows: ExplainerCell[][] = [];
  for (let i = 0; i < input.cells.length; i += COLS) rows.push(input.cells.slice(i, i + COLS) as ExplainerCell[]);
  const widths = Array.from({ length: input.total }, (_v, i) => (i === input.index - 1 ? 66 : 46));
  return (
    <div style={{ width: 1080, height: 1350, display: 'flex', position: 'relative', overflow: 'hidden', fontFamily: 'Inter', color: INK, ...GRID_BG }}>
      <div style={{ position: 'absolute', left: 52, top: 0, bottom: 0, width: 2, background: '#F4A7BF' }} />
      <Tabs top={300} accent={accent} widths={widths} />
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 1080, height: 1350, boxSizing: 'border-box', padding: '64px 84px 56px', position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Wordmark size={24} tile={48} radius={12} gap={12} font="Inter" weight={800} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'flex', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(40)}}>{`${input.topic}, ${input.index} / ${input.total}`}</div>
            {input.sample ? <SampleTag /> : null}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 150, height: 150, flexShrink: 0, borderRadius: 75, background: accent, color: '#fff', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(130), lineHeight: "130px", transform: 'rotate(-6deg)' }}>{input.index}</div>
            <div style={{ display: 'flex', flexDirection: 'column', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(100), lineHeight: "95px" }}>
              <Kerned text={input.titleBefore} family="Caveat" weight={700} size={hs(100)} lh={95} />
              <div style={{ display: 'flex' }}>
                <Kerned text={input.titleLead} family="Caveat" weight={700} size={hs(100)} lh={95} style={{ marginRight: 24 }} />
                <div style={{ display: 'flex', padding: '0 6px', backgroundImage: 'linear-gradient(to bottom, transparent 64%, #FFE58A 64%)' }}><Kerned text={input.titleHighlight} family="Caveat" weight={700} size={hs(100)} lh={95} /></div>
              </div>
            </div>
          </div>
          <Kerned text={input.body} family="Inter" weight={500} size={30} lh={42.6} wrapWidth={915} style={{ marginTop: 26 }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', position: 'relative', background: '#fff', border: `3px solid ${INK}`, borderRadius: 22, padding: '26px 28px 24px', transform: 'rotate(-1deg)', boxShadow: `8px 8px 0 ${INK}` }}>
          <div style={{ position: 'absolute', top: -20, left: 380, width: 150, height: 40, backgroundImage: 'repeating-linear-gradient(45deg, rgba(191,235,213,0.95) 0 10px, rgba(160,220,195,0.95) 10px 20px)', transform: 'rotate(3deg)' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(42)}}>{input.exampleTitle}</div>
            <div style={{ display: 'flex', border: `2px solid ${accent}`, color: accent, padding: '4px 10px', fontWeight: 800, fontSize: 13, letterSpacing: '2px' }}>{input.exampleSource}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 18 }}>
            {rows.map((r, ri) => (
              <div key={ri} style={{ display: 'flex', gap: 8 }}>
                {r.map((c, ci) => <Cell key={ci} c={c} accent={accent} />)}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', fontFamily: 'Caveat', fontWeight: 600, fontSize: hs(30), color: '#6B6880', marginTop: 12 }}>{input.cellsNote}</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 18, position: 'relative' }}>
          <Art id="mascot-default" width={96} height={96} />
          <div style={{ display: 'flex', fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(42), color: accent }}>{input.tip}</div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
          <div style={{ display: 'flex', fontWeight: 800, fontSize: 22, borderBottom: `3px solid ${accent}` }}>{input.path}</div>
          {input.nextLabel ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(40)}}>
              <div style={{ display: 'flex' }}>{input.nextLabel}</div>
              <svg width={70} height={34} viewBox="0 0 70 34">
                <path d="M4 20 C24 8 40 26 62 16" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
                <path d="M48 6 L64 16 L50 28" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          ) : <div style={{ display: 'flex' }} />}
        </div>
      </div>
    </div>
  );
}
