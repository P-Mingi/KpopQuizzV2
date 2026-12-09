// Lot INSTA-1, lane B: small pieces shared by the templates. Satori renders flex only (no grid, no inline-block, no inset), so the boards' CSS is restated in flex and px.
import type { CSSProperties, ReactElement } from 'react';

import { artDataUri, BRAND_NAME } from '../brand';
import type { ArtId } from '../brand';

export type Style = CSSProperties;

/** letter-spacing in em, as the boards write it, as px for satori. */
export const em = (value: number, size: number): string => `${Math.round(value * size * 100) / 100}px`;

export function Sparkle(props: { size: number; fill: string; style: Style }): ReactElement {
  return (
    <svg width={props.size} height={props.size} viewBox="0 0 24 24" style={{ position: 'absolute', ...props.style }}>
      <path d="M12 0C13 7 17 11 24 12C17 13 13 17 12 24C11 17 7 13 0 12C7 11 11 7 12 0Z" fill={props.fill} />
    </svg>
  );
}

export function Art(props: { id: ArtId; width: number; height: number; style?: Style }): ReactElement {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={artDataUri(props.id)} width={props.width} height={props.height} style={{ ...props.style }} />;
}

/** A photo from the rights gate (data URI); never a link. */
export function Photo(props: { src: string; width: number; height: number; style?: Style }): ReactElement {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={props.src} width={props.width} height={props.height} style={{ objectFit: 'cover', ...props.style }} />;
}

export const UNBOUNDED = 'Unbounded';
export const INTER = 'Inter';

export function Wordmark(props: { size: number; tile: number; radius: number; border?: string; color?: string; weight?: 700 | 800; font?: string; gap: number }): ReactElement {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: props.gap }}>
      <Art id="rabbit-pink-tile" width={props.tile} height={props.tile} style={{ borderRadius: props.radius, boxSizing: 'border-box', ...(props.border ? { border: props.border } : {}) }} />
      <span style={{ fontFamily: props.font ?? UNBOUNDED, fontWeight: props.weight ?? 800, fontSize: props.size, ...(props.color ? { color: props.color } : {}) }}>{BRAND_NAME}</span>
    </div>
  );
}

/** The camera glyph of the image slot placeholders. */
export function CameraIcon(props: { size: number; stroke: string; width: number }): ReactElement {
  return (
    <svg width={props.size} height={props.size} viewBox="0 0 24 24">
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="none" stroke={props.stroke} strokeWidth={props.width} strokeLinejoin="round" />
      <circle cx="12" cy="13" r="3.6" fill="none" stroke={props.stroke} strokeWidth={props.width} />
    </svg>
  );
}

export function Arrow(props: { size: number; stroke: string }): ReactElement {
  return (
    <svg width={props.size} height={props.size} viewBox="0 0 24 24">
      <path d="M4 12h15M13 5l7 7-7 7" fill="none" stroke={props.stroke} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Caveat and Gaegu (the boards' hand fonts) are not in the repo, and the closest face that is, DM Sans 700, runs about 28% wider. Every size set in those two families is scaled by HAND_SCALE
 * so the line breaks of the boards hold; the comparison script gives the same faces the same `size-adjust`. Line heights stay in px of the board's own size.
 * Open point of the lane report: drop the real OFL files in and set HAND_SCALE to 1.
 */
export const HAND_SCALE = 0.78;
export const hs = (n: number): number => Math.round(n * HAND_SCALE * 100) / 100;

/** A dot grid as a crisp SVG tile (the boards' radial-gradient dots, which satori draws softer than Chrome). The dot sits at the tile centre. */
export function dotGrid(color: string, tile: number, radius: number): { backgroundImage: string; backgroundSize: string } {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tile}" height="${tile}"><circle cx="${tile / 2}" cy="${tile / 2}" r="${radius}" fill="${color}"/></svg>`;
  return { backgroundImage: `url("data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}")`, backgroundSize: `${tile}px ${tile}px` };
}
