// Display text with the kerning Chrome applies (kerning-data.ts, measured by scripts/insta/render-kerning.mts). Satori draws glyph after glyph with plain advances, so a tight
// uppercase headline ends up wider than on the boards. Each word is a row of one-glyph boxes whose right margin is the letter spacing plus the measured pair kerning;
// words wrap as a normal paragraph does. Use it for display lines (titles, chips, big numbers), not for body paragraphs where the pairs are small.
import type { CSSProperties, ReactElement } from 'react';

import { FONT_PLAN } from '../fonts';
import { ADVANCES, KERNING } from '../kerning-data';

function faceFile(family: string, weight: number): string {
  const f = FONT_PLAN.find((x) => x.family === family && x.weight === weight);
  if (!f) throw new Error(`no face for ${family} ${weight}`);
  return f.file.split('/').pop()!;
}

export interface KernedProps {
  readonly text: string;
  readonly family: string;
  readonly weight: number;
  readonly size: number; // px, the real font size
  /** letter spacing in px (Chrome adds it after every glyph) */
  readonly ls?: number;
  /** line height in px, set on the line itself (satori turns an inherited px line height into a ratio of the parent's font size) */
  readonly lh: number;
  /** a definite width in px turns on word wrapping (paragraph); without it the line never wraps */
  readonly wrapWidth?: number;
  readonly align?: 'left' | 'right' | 'center';
  readonly style?: CSSProperties;
}

export function Kerned({ text, family, weight, size, ls = 0, lh, align = 'left', wrapWidth, style }: KernedProps): ReactElement {
  const file = faceFile(family, weight);
  const kern = KERNING[file] ?? {};
  const adv = ADVANCES[file] ?? {};
  const kernPx = (a: string, b: string | undefined): number => (b === undefined ? 0 : (((kern[a + b] ?? 0) * size) / 1000));
  const r2 = (n: number): number => Math.round(n * 100) / 100;
  const chars = Array.from(text);
  const words: ReactElement[] = [];
  let word: ReactElement[] = [];
  let run = '';
  let runKey = 0;
  const flushRun = (gapAfter: number): void => {
    if (run === '') return;
    word.push(<div key={runKey++} style={{ display: 'flex', ...(ls !== 0 ? { letterSpacing: `${ls}px` } : {}), ...(gapAfter !== 0 ? { marginRight: r2(gapAfter) } : {}) }}>{run}</div>);
    run = '';
  };
  const flushWord = (): void => {
    if (word.length) words.push(<div key={`w${words.length}`} style={{ display: 'flex' }}>{word}</div>);
    word = [];
  };
  chars.forEach((c, i) => {
    const next = chars[i + 1];
    if (c === ' ') {
      flushRun(0);
      // the space itself, its letter spacing, the pair kerning on either side of it
      const prev = chars[i - 1];
      const before = prev !== undefined && prev !== ' ' ? kernPx(prev, ' ') : 0;
      word.push(<div key={`s${i}`} style={{ display: 'flex', width: r2(((adv[' '] ?? 250) * size) / 1000 + ls + before + kernPx(' ', next)) }} />);
      flushWord();
      return;
    }
    run += c;
    const k = next !== undefined && next !== ' ' ? kernPx(c, next) : 0;
    if (Math.abs(k) >= 0.6) flushRun(k);
  });
  flushRun(0);
  flushWord();
  return (
    <div style={{ display: 'flex', flexWrap: wrapWidth ? 'wrap' : 'nowrap', ...(wrapWidth ? { width: wrapWidth } : {}), alignContent: 'flex-start', flexGrow: 0, flexShrink: 0, fontFamily: family, fontWeight: weight, fontSize: size, lineHeight: `${lh}px`, justifyContent: align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start', ...style }}>{words}</div>
  );
}
