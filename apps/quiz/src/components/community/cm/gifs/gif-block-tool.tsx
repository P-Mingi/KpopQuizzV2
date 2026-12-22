'use client';

// COMMUNITY-1 lane B, GIFs (board S39 crop 14, plan 17.3): the editor toolbar's GIF tool. The same popover picker as the chat; the pick is
// handed to `onInsert` with exactly `{ p, id, w, h, alt, spoiler }` (the attrs of the `gif` node of lib/community/doc-schema.ts), never a
// URL. Disabled at 3 GIFs ("3 GIFs max in a post.", "{n} of 3 GIFs"); a new member's post cannot hold a GIF (locked, with the lock).

import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';

import { GifButton } from './gif-button';

import type { GifItem } from '@/lib/community/contract.types';
import type { GifProvider } from '@/lib/community/types';

const GifPicker = dynamic(() => import('./gif-picker'), { ssr: false });

export interface GifBlockAttrs { p: GifProvider; id: string; w: number; h: number; alt: string; spoiler: false }

export function GifBlockTool({ space, provider, count, locked, onInsert, max = 3 }: { space: number; provider: GifProvider; count: number; locked: boolean; onInsert: (a: GifBlockAttrs) => void; max?: number }): React.ReactElement {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const full = count >= max;
  return (
    <span className="cmg-tool" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <GifButton ref={btn} open={open} locked={locked} full={full} onClick={() => setOpen((o) => !o)} controls="cmg-block-picker" />
      {count > 0 ? <small className="cmg-count" aria-live="polite">{full ? '3 GIFs max in a post.' : `${count} of ${max} GIFs`}</small> : null}
      {open && !locked && !full ? (
        <GifPicker open space={space} provider={provider} mode="popover" id="cmg-block-picker"
          onPick={(g: GifItem) => { onInsert({ p: g.p, id: g.id, w: g.w, h: g.h, alt: g.alt, spoiler: false }); setOpen(false); }}
          onClose={() => { setOpen(false); window.setTimeout(() => btn.current?.focus(), 0); }} />
      ) : null}
    </span>
  );
}
