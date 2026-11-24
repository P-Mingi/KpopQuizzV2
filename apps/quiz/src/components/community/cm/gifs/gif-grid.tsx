'use client';

// COMMUNITY-1 lane B, GIFs (S39): the two-column masonry of picker results. Stills paint first (the grid tile is an <img> of the
// `thumb` rendition in a box of the stored ratio); at most 8 tiles play, and none under data saver or reduced motion.

import { useEffect, useMemo, useRef, useState } from 'react';

import type { GifItem } from '@/lib/community/contract.types';

export interface GifGridProps {
  items: GifItem[];
  onPick: (g: GifItem) => void;
  /** Skeleton tiles keep their boxes. */
  loading?: boolean;
  label: string;
}

const SK = [132, 96, 120, 92, 128, 100];
const MAX_GRID_PLAY = 8;

export function GifGrid({ items, onPick, loading, label }: GifGridProps): React.ReactElement {
  const cols = useMemo(() => {
    const a: GifItem[] = []; const b: GifItem[] = []; let ha = 0; let hb = 0;
    for (const g of items) { const h = 1 / (g.w / g.h); if (ha <= hb) { a.push(g); ha += h; } else { b.push(g); hb += h; } }
    return [a, b];
  }, [items]);
  const [motion, setMotion] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    setMotion(!mq.matches && nav.connection?.saveData !== true);
  }, []);
  const playing = useRef(new Set<string>());
  if (loading) {
    return (
      <div className="cmg-grid" role="status" aria-label="Loading GIFs">
        {[SK.slice(0, 3), SK.slice(3)].map((c, i) => <div key={i} className="cmg-col">{c.map((h, j) => <span key={j} className="cmg-sk" style={{ height: h }} />)}</div>)}
      </div>
    );
  }
  return (
    <div className="cmg-grid" role="group" aria-label={label}>
      {cols.map((c, i) => (
        <div key={i} className="cmg-col">
          {c.map((g) => <GridTile key={g.id} g={g} onPick={onPick} motion={motion} playing={playing.current} />)}
        </div>
      ))}
    </div>
  );
}

function GridTile({ g, onPick, motion, playing }: { g: GifItem; onPick: (g: GifItem) => void; motion: boolean; playing: Set<string> }): React.ReactElement {
  const [hover, setHover] = useState(false);
  const ok = motion && hover && (playing.has(g.id) || playing.size < MAX_GRID_PLAY);
  useEffect(() => { if (ok) playing.add(g.id); return () => { playing.delete(g.id); }; }, [ok, g.id, playing]);
  return (
    <button type="button" className="cmg-cell" style={{ aspectRatio: `${g.w} / ${g.h}` }} onClick={() => onPick(g)} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)} aria-label={g.alt}>
      {/* eslint-disable-next-line @next/next/no-img-element -- our own proxy path */}
      <img src={g.thumb} alt="" width={g.w} height={g.h} loading="lazy" decoding="async" draggable={false} />
      {ok ? <video src={g.thumbLoop} muted loop autoPlay playsInline preload="none" aria-hidden="true" tabIndex={-1} /> : null}
      <span className="cmg-badge" aria-hidden="true">GIF</span>
    </button>
  );
}
