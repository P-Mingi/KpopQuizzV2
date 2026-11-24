'use client';

// COMMUNITY-1 lane B, GIFs (S39 states 1 and 10, 12): the GIF button of a composer. Visible with a lock for a new member (the picker
// does not open), disabled with "One GIF per message." while a GIF is attached. Not drawn in a mod room (the caller omits it).

import '@/styles/community/gifs.css';

import { forwardRef } from 'react';

import { IcGif, IcLock } from '../chat/icons';

export interface GifButtonProps {
  open: boolean;
  locked: boolean;
  /** A GIF is already attached. */
  full: boolean;
  onClick: () => void;
  size?: 'sm' | 'lg';
  controls?: string;
}

export const GifButton = forwardRef<HTMLButtonElement, GifButtonProps>(function GifButton({ open, locked, full, onClick, size = 'sm', controls }, ref) {
  const label = locked ? 'You are new here: GIFs unlock after your first days.' : full ? 'One GIF per message.' : 'Add a GIF';
  return (
    <button
      ref={ref} type="button" className={`cmg-btn cmg-btn-${size}${open ? ' is-open' : ''}${locked ? ' is-locked' : ''}`}
      aria-label={locked ? 'Add a GIF, locked' : 'Add a GIF'} aria-haspopup="dialog" aria-expanded={open} {...(controls ? { 'aria-controls': controls } : {})}
      aria-disabled={full || undefined} title={label} onClick={() => { if (!full) onClick(); }}
    >
      {locked ? <IcLock size={16} /> : <IcGif size={20} />}
      <span className="cmg-btn-t">GIF</span>
    </button>
  );
});
