'use client';

// COMMUNITY-1 lane B, GIFs (S39 state 3 and 12): the GIF attached above the composer. Describe this GIF (alt, 100 characters, filtered like
// text by the route), Mark as spoiler, Remove GIF. The box is the picked item's own ratio; the still comes from our proxy.

import { useId } from 'react';

import { GIF } from '@/lib/community/limits';
import { mediaPath } from '@/lib/community/gifs/config';
import { IcClose } from '../chat/icons';

import type { GifItem } from '@/lib/community/contract.types';

export interface AttachedGif { item: GifItem; alt: string; spoiler: boolean }

export function GifAttachment({ value, onChange, onRemove }: { value: AttachedGif; onChange: (v: AttachedGif) => void; onRemove: () => void }): React.ReactElement {
  const id = useId().replace(/:/g, '');
  const g = value.item;
  return (
    <div className="cmg-att" data-testid="gif-attachment">
      <div className="cmg-att-box" style={{ aspectRatio: `${g.w} / ${g.h}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- our own proxy path */}
        <img src={mediaPath(g.p, g.id, 'still')} alt={`GIF: ${value.alt || g.alt}`} width={g.w} height={g.h} />
        <span className="cmg-badge" aria-hidden="true">GIF</span>
        <button type="button" className="cmg-att-x" aria-label="Remove GIF" onClick={onRemove}><IcClose size={14} /></button>
      </div>
      <div className="cmg-att-f">
        <label htmlFor={`${id}-alt`}>Describe this GIF</label>
        <input id={`${id}-alt`} type="text" value={value.alt} maxLength={GIF.altMaxChars} aria-describedby={`${id}-help`} onChange={(e) => onChange({ ...value, alt: e.target.value })} />
        <p id={`${id}-help`}>Helps fans who use a screen reader.</p>
        <label className="cmg-sp"><input type="checkbox" checked={value.spoiler} onChange={(e) => onChange({ ...value, spoiler: e.target.checked })} /> Mark as spoiler</label>
      </div>
    </div>
  );
}
