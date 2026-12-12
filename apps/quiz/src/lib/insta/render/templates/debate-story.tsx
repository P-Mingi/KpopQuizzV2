// Board: story-2-debate-poll (Story 1080x1920). The poll sticker is added by hand in the Instagram app: the dashed frame marks where it goes and carries the option texts to copy.
import type { ReactElement } from 'react';

import { Kerned } from './kerned';
import { Art, em, Sparkle, UNBOUNDED } from './shared';
import type { DebateStoryInput } from '../types';

const DEEP = '#8A2A4C';
const BLUSH = '#FFF4F7';
const GOLD = '#FFD84D';

function Lines({ text, align }: { text: string; align: 'left' | 'right' }): ReactElement {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: align === 'right' ? 'flex-end' : 'flex-start' }}>
      {text.split('\n').map((l, i) => <Kerned key={i} text={l} family={UNBOUNDED} weight={800} size={88} ls={-1.76} lh={89.76} />)}
    </div>
  );
}

export function DebateStory(input: DebateStoryInput): ReactElement {
  const accent = input.accent ?? '#D13A6E';
  return (
    <div style={{ width: 1080, height: 1920, display: 'flex', position: 'relative', overflow: 'hidden', background: accent, fontFamily: 'Inter', color: '#fff' }}>
      <div style={{ position: 'absolute', right: -220, top: -160, width: 620, height: 620, borderRadius: 310, background: '#E25A86' }} />
      <div style={{ position: 'absolute', left: -180, bottom: -140, width: 480, height: 480, borderRadius: 240, background: '#B92E5E' }} />
      <div style={{ position: 'absolute', left: 90, top: 120, width: 26, height: 26, borderRadius: 13, background: GOLD }} />
      <div style={{ position: 'absolute', left: 200, top: 190, width: 16, height: 16, borderRadius: 8, background: '#fff' }} />
      <div style={{ position: 'absolute', right: 120, bottom: 170, width: 30, height: 30, borderRadius: 8, background: GOLD, transform: 'rotate(20deg)' }} />
      <div style={{ position: 'absolute', right: 260, bottom: 240, width: 18, height: 18, borderRadius: 9, background: BLUSH }} />
      <Sparkle size={44} fill={GOLD} style={{ left: 24, top: 820 }} />
      <Sparkle size={40} fill="#fff" style={{ right: 18, top: 1140 }} />

      <div style={{ display: 'flex', flexDirection: 'column', width: 1080, height: 1920, boxSizing: 'border-box', padding: '270px 80px 360px', position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#fff', borderRadius: 999, padding: '6px 24px 6px 6px' }}>
            <Art id="rabbit-pink-tile" width={48} height={48} style={{ borderRadius: 24 }} />
            <span style={{ fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 22, color: DEEP }}>kpopVerse</span>
          </div>
          {input.sample ? <div style={{ display: 'flex', background: DEEP, color: BLUSH, fontFamily: UNBOUNDED, fontWeight: 700, fontSize: 16, letterSpacing: em(0.16, 16), padding: '10px 18px', borderRadius: 999 }}>SAMPLE</div> : <div style={{ display: 'flex' }} />}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', marginTop: 44, gap: 20 }}>
          <div style={{ display: 'flex', fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 30, color: DEEP, background: GOLD, padding: '16px 26px', borderRadius: 999, transform: 'rotate(-3deg)', boxShadow: `5px 5px 0 ${DEEP}` }}>DEBATE OF THE DAY</div>
          <div style={{ display: 'flex', fontWeight: 700, fontSize: 26, color: BLUSH }}>{input.dateLabel}</div>
          <Art id="mascot-think" width={100} height={100} style={{ marginLeft: 'auto' }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 36, position: 'relative' }}>
          <div style={{ display: 'flex', flexDirection: 'column', background: BLUSH, color: DEEP, borderRadius: 48, padding: '36px 48px 56px', gap: 10 }}>
            <div style={{ display: 'flex', fontWeight: 800, fontSize: 20, letterSpacing: em(0.2, 20), color: accent }}>OPTION A</div>
            <Lines text={input.optionA} align="left" />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', margin: '-50px 0', width: 140, height: 140, boxSizing: 'border-box', borderRadius: 70, background: DEEP, border: `10px solid ${accent}` }}>
            <div style={{ display: 'flex', fontFamily: UNBOUNDED, fontWeight: 800, fontSize: 48, color: GOLD }}>OR</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', background: DEEP, color: BLUSH, borderRadius: 48, padding: '56px 48px 36px', gap: 10, textAlign: 'right' }}>
            <div style={{ display: 'flex', fontWeight: 800, fontSize: 20, letterSpacing: em(0.2, 20), color: GOLD }}>OPTION B</div>
            <Lines text={input.optionB} align="right" />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 40, border: '4px dashed #fff', borderRadius: 36, padding: '24px 28px 28px', gap: 18 }}>
          <div style={{ display: 'flex', fontWeight: 600, fontSize: 22, color: BLUSH }}>Poll sticker (added in the app)</div>
          <div style={{ display: 'flex', gap: 16 }}>
            {[input.pollA, input.pollB].map((t, i) => (
              <div key={i} style={{ display: 'flex', flex: 1, height: 100, background: '#fff', borderRadius: 24, alignItems: 'center', justifyContent: 'center', fontFamily: UNBOUNDED, fontWeight: 700, fontSize: 32, color: DEEP }}>{t}</div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 30, gap: 6 }}>
          <div style={{ display: 'flex', fontWeight: 700, fontSize: 28, lineHeight: 1.3, color: BLUSH }}>{input.resultsLine}</div>
          <div style={{ display: 'flex', fontWeight: 600, fontSize: 24, lineHeight: 1.3 }}>
            <div style={{ display: 'flex', marginRight: 8 }}>More debates:</div>
            <div style={{ display: 'flex', fontWeight: 800 }}>{input.path}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
