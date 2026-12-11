// Board: dle-2-hints (feed 1080x1350) and its Story version (1080x1920, same style, text inside the Story safe zone y 250 to 1500).
// Allowed hints only: generation, debut year, agency, position, group size. Never a birth date or year, never the answer of the day (guards.ts refuses both).
import type { ReactElement } from 'react';

import { Art, dotGrid, em, hs } from './shared';
import type { Style } from './shared';
import type { DleHints, DleInput } from '../types';

const INK = '#2A2233';
const RULE = '#BFD7F2';
const RADII = ['48% 52% 45% 55%', '52% 48% 55% 45%', '45% 55% 50% 50%', '55% 45% 48% 52%', '50% 50% 45% 55%'] as const;

export const hintLines = (h: DleHints): readonly string[] => [`Gen ${h.generation}`, `Debuted ${h.debutYear}`, `Agency: ${h.agency}`, h.position, `Group of ${h.groupSize}`];

const tape = (bg: string, extra: Style): Style => ({ position: 'absolute', backgroundColor: bg, ...extra });
const STRIPE = (a: number): string => `repeating-linear-gradient(45deg, rgba(255,255,255,${a}) 0 8px, transparent 8px 16px)`;

function Header({ sample, scale = 1 }: { sample?: boolean; scale?: number }): ReactElement {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 * scale, background: '#fff', borderRadius: 16 * scale, padding: `${10 * scale}px ${18 * scale}px ${10 * scale}px ${10 * scale}px`, transform: 'rotate(-2deg)', boxShadow: '0 4px 0 rgba(42,34,51,0.1)' }}>
        <Art id="rabbit-pink-tile" width={48 * scale} height={48 * scale} style={{ borderRadius: 12 * scale }} />
        <span style={{ fontFamily: 'Inter', fontWeight: 800, fontSize: 24 * scale }}>kpopVerse</span>
      </div>
      {sample ? <div style={{ display: 'flex', border: '3px solid #E0435C', color: '#E0435C', borderRadius: 8, padding: '0 14px', fontFamily: 'Gaegu', fontSize: hs(30), lineHeight: 1.25, letterSpacing: em(0.12, 30), transform: 'rotate(8deg)' }}>SAMPLE</div> : <div style={{ display: 'flex' }} />}
    </div>
  );
}

function Tag({ gameNo, size }: { gameNo: DleInput['gameNo']; size: number }): ReactElement | null {
  if (gameNo === null) return null;
  return (
    <div style={{ display: 'flex', alignSelf: 'flex-start', padding: `${6}px ${24}px`, fontFamily: 'Gaegu', fontSize: hs(size), lineHeight: 1.25, transform: 'rotate(-2deg)', backgroundColor: 'rgba(255,163,196,0.85)', backgroundImage: STRIPE(0.35) }}>{`KPOPDLE ${gameNo}`}</div>
  );
}

function Notebook({ lines, accent, rowH, font, width, height, left, top }: { lines: readonly string[]; accent: string; rowH: number; font: number; width: number; height: number; left: number; top: number }): ReactElement {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left, top, width, height, boxSizing: 'border-box', background: '#fff', borderRadius: 6, padding: '32px 34px 30px 100px', transform: 'rotate(-1.5deg)', boxShadow: '0 6px 0 rgba(42,34,51,0.08)' }}>
      <div style={{ position: 'absolute', left: 74, top: 0, bottom: 0, width: 2, background: '#F3A6B8' }} />
      <div style={tape('rgba(150,214,255,0.8)', { top: -18, left: 26, width: 150, height: 40, transform: 'rotate(-8deg)', backgroundImage: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.4) 0 7px, transparent 7px 14px)' })} />
      <div style={tape('rgba(255,226,110,0.85)', { top: -16, right: 30, width: 130, height: 40, transform: 'rotate(7deg)' })} />
      <div style={{ display: 'flex', height: 42, borderBottom: `2px solid ${RULE}`, fontFamily: 'Gaegu', fontSize: hs(30), lineHeight: 1.25, letterSpacing: em(0.06, 30), color: accent }}>TODAY&apos;S HINTS</div>
      {lines.map((t, i) => (
        <div key={i} style={{ display: 'flex', height: rowH + 2, borderBottom: `2px solid ${RULE}`, alignItems: 'center', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 50, height: 50, boxSizing: 'border-box', border: `3px solid ${INK}`, borderRadius: RADII[i % 5], fontFamily: 'Caveat', fontSize: hs(32), lineHeight: 1.26 }}>{i + 1}</div>
          <div style={{ display: 'flex', position: 'relative', top: 2, left: -2, fontFamily: 'Gaegu', fontSize: hs(font), lineHeight: 1.25, ...(i === 3 ? { background: 'rgba(255,226,110,0.8)', padding: '0 10px', borderRadius: 6 } : {}) }}>{t}</div>
        </div>
      ))}
    </div>
  );
}

function Polaroid({ top, right, scale = 1 }: { top: number; right: number; scale?: number }): ReactElement {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', right, top, width: 300 * scale, height: 370 * scale, boxSizing: 'border-box', background: '#fff', padding: `${18 * scale}px ${18 * scale}px 0`, transform: 'rotate(5deg)', boxShadow: '0 8px 0 rgba(42,34,51,0.1)' }}>
      <div style={tape('rgba(255,163,196,0.85)', { top: -20, left: 95 * scale, width: 110 * scale, height: 38, transform: 'rotate(-4deg)' })} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 264 * scale, background: '#E8DDFF', fontFamily: 'Caveat', fontSize: hs(240 * scale), lineHeight: 1, color: '#8A2A4C' }}>?</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 70 * scale, fontFamily: 'Caveat', fontSize: hs(38 * scale), lineHeight: 1.26 }}>mystery idol</div>
    </div>
  );
}

function Star({ right, top }: { right: number; top: number }): ReactElement {
  return (
    <svg width={80} height={80} viewBox="0 0 24 24" style={{ position: 'absolute', right, top, transform: 'rotate(12deg)' }}>
      <path d="M12 1.5l3.1 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.3l-6.4 3.6 1.5-7.1L1.7 8.9l7.2-.8z" fill="#FFD84D" stroke="#fff" strokeWidth={1.6} strokeLinejoin="round" />
    </svg>
  );
}

function Mascot({ right, top }: { right: number; top: number }): ReactElement {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'absolute', right, top, width: 150, height: 150, borderRadius: 75, background: '#fff', transform: 'rotate(-6deg)', boxShadow: '0 5px 0 rgba(42,34,51,0.1)' }}>
      <Art id="mascot-think" width={120} height={120} />
    </div>
  );
}

function Ask({ tries, size, lineGap }: { tries: DleInput['tries']; size: number; lineGap: number }): ReactElement {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: lineGap, fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(size), lineHeight: `${size * 1.02}px` }}>
      <div style={{ display: 'flex' }}>Can you guess today&apos;s idol</div>
      {tries === null ? null : (
        <div style={{ display: 'flex' }}>
          <div style={{ display: 'flex', background: 'rgba(255,226,110,0.85)', padding: '0 14px', borderRadius: 8 }}>{`in ${tries} tries?`}</div>
        </div>
      )}
    </div>
  );
}

function Play({ url, accent, size }: { url: string; accent: string; size: number }): ReactElement {
  return <div style={{ display: 'flex', marginTop: 20, alignSelf: 'flex-start', background: accent, color: '#fff', borderRadius: 999, padding: '8px 26px', fontFamily: 'Gaegu', fontSize: hs(size), lineHeight: 1.25, transform: 'rotate(-1.5deg)' }}>{`Play: ${url}`}</div>;
}

const GROUND = { backgroundColor: '#FBF6EA', ...dotGrid('#D6CBB5', 36, 2.25), fontFamily: 'Gaegu', color: INK } as const;

export function DleHintsCard(input: DleInput): ReactElement {
  const accent = input.accent ?? '#D13A6E';
  const url = input.playUrl ?? 'bunnyverse.org/kpopdle';
  return (
    <div style={{ width: 1080, height: 1350, display: 'flex', position: 'relative', overflow: 'hidden', ...GROUND }}>
      <div style={{ display: 'flex', flexDirection: 'column', width: 1080, height: 1350, boxSizing: 'border-box', padding: '60px 72px 64px' }}>
        <Header {...(input.sample !== undefined ? { sample: input.sample } : {})} />
        <div style={{ display: 'flex', marginTop: 34 }}><Tag gameNo={input.gameNo} size={32} /></div>
        <div style={{ display: 'flex', marginTop: 10, fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(104), lineHeight: '104px' }}>Who is today&apos;s idol?</div>
        <div style={{ display: 'flex', position: 'relative', marginTop: 28, height: 620 }}>
          <Notebook lines={hintLines(input.hints)} accent={accent} rowH={92} font={48} width={610} height={584} left={0} top={14} />
          <Polaroid top={0} right={0} />
          <div style={{ position: 'absolute', right: 18, top: 398, display: 'flex', fontFamily: 'Caveat', fontSize: hs(34), lineHeight: 1.26, transform: 'rotate(-3deg)', color: '#5B4E6B' }}>only clues, no photos</div>
          <Mascot right={116} top={456} />
          <Star right={4} top={478} />
        </div>
        <Ask tries={input.tries} size={76} lineGap={30} />
        <Play url={url} accent={accent} size={36} />
      </div>
    </div>
  );
}

/** Story: same ground and pieces, larger, text between y 250 and y 1500. */
export function DleStory(input: DleInput): ReactElement {
  const accent = input.accent ?? '#D13A6E';
  const url = input.playUrl ?? 'bunnyverse.org/kpopdle';
  return (
    <div style={{ width: 1080, height: 1920, display: 'flex', position: 'relative', overflow: 'hidden', ...GROUND }}>
      <div style={{ display: 'flex', flexDirection: 'column', width: 1080, height: 1920, boxSizing: 'border-box', padding: '270px 72px 360px' }}>
        <Header {...(input.sample !== undefined ? { sample: input.sample } : {})} />
        <div style={{ display: 'flex', marginTop: 40 }}><Tag gameNo={input.gameNo} size={36} /></div>
        <div style={{ display: 'flex', marginTop: 14, fontFamily: 'Caveat', fontWeight: 700, fontSize: hs(124), lineHeight: '124px' }}>Who is today&apos;s idol?</div>
        <div style={{ display: 'flex', position: 'relative', marginTop: 44, height: 700 }}>
          <Notebook lines={hintLines(input.hints)} accent={accent} rowH={104} font={52} width={640} height={660} left={0} top={14} />
          <Polaroid top={0} right={0} />
          <div style={{ position: 'absolute', right: 18, top: 410, display: 'flex', fontFamily: 'Caveat', fontSize: hs(34), lineHeight: 1.26, transform: 'rotate(-3deg)', color: '#5B4E6B' }}>only clues, no photos</div>
          <Mascot right={116} top={500} />
          <Star right={4} top={520} />
        </div>
        <Ask tries={input.tries} size={84} lineGap={34} />
        <Play url={url} accent={accent} size={40} />
      </div>
    </div>
  );
}
