'use client';

// A reported GIF in the staff queue and context view: a still stand-in, tap to play, never autoplay. Lane B's GifTile replaces it later.
// Texts are the board's (S40): "GIF: {alt}", "Play", "GIF removed". No media is loaded here: the chip draws a box with the alt text.

import { useState } from 'react';

import type { GifStored } from '@/lib/community/contract.types';

export const GIF_REMOVED = 'GIF removed';
export const gifChipText = (g: GifStored): string => ('removed' in g ? GIF_REMOVED : `GIF: ${g.alt?.trim() || 'No description'}`);

export function ModGifChip({ gif, compact }: { gif: GifStored; compact?: boolean }): React.ReactElement {
  const [playing, setPlaying] = useState(false);
  if ('removed' in gif) {
    return (
      <span className="inline-flex min-h-12 items-center rounded-xl border border-dashed border-[var(--ux-edge)] px-3 text-[14px] text-[var(--ux-muted)]" data-testid="gif-removed">
        {GIF_REMOVED}
      </span>
    );
  }
  const alt = gif.alt?.trim() || 'No description';
  return (
    <span className="inline-flex items-center gap-2 rounded-xl border border-[var(--ux-line)] bg-[var(--ux-surface)] px-3 py-2 text-[14px]" data-testid="gif-chip">
      <span aria-hidden="true" className={compact ? 'h-8 w-8 rounded-lg bg-[var(--ux-pink-soft)]' : 'h-14 w-20 rounded-lg bg-[var(--ux-pink-soft)]'} />
      <span>{`GIF: ${alt}`}</span>
      <button
        type="button"
        aria-pressed={playing}
        aria-label={`${playing ? 'Pause' : 'Play'} GIF: ${alt}`}
        onClick={() => setPlaying((p) => !p)}
        className="min-h-[44px] rounded-full border border-[var(--ux-edge)] px-3 font-medium md:min-h-[32px]"
      >
        {playing ? 'Pause' : 'Play'}
      </button>
    </span>
  );
}
