'use client';

// COMMUNITY-1 lane B, GIFs (plan 17.7, S40): one GIF in a message, a comment, a post, a notice or the queue. Budget 3 KB gzip
// inside the chat island. The box comes from the stored w and h before any byte loads; the server HTML is a <figure> with an
// <img> still (no video); the muted loop mounts after hydration; autoplay follows `shouldAutoplay`; a spoiler stays covered
// until tapped; a blocked GIF is a 48 px line; a media 404 or 410 keeps the box and says "GIF unavailable".

import '@/styles/community/gifs.css';

import { createContext, useContext, useEffect, useRef, useState } from 'react';

import { mediaPath } from '@/lib/community/gifs/config';
import { shouldAutoplay } from '@/lib/community/gifs/autoplay';
import { IcPause, IcPlay } from '../chat/icons';

import type { GifStored } from '@/lib/community/contract.types';

/** The tiles of one list (chat, comments, post) share a count: at most 3 play at once. */
const ListCtx = createContext<{ playing: Set<string> } | null>(null);
export function GifListProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [state] = useState(() => ({ playing: new Set<string>() }));
  return <ListCtx value={state}>{children}</ListCtx>;
}
const fallbackList = { playing: new Set<string>() };

export interface GifTileProps {
  gif: GifStored;
  /** `cm_profiles.gif_autoplay`. */
  autoplay: boolean;
  /** `chat` and comments: 320 px; `post`: 560 px. */
  size?: 'chat' | 'post';
  /** Kept for the provider's attribution rule ("via KLIPY" under the box), 17.7. */
  via?: string | undefined;
}

const dims = (w: number, h: number, size: 'chat' | 'post'): { w: number } => {
  const cap = size === 'post' ? 560 : 320;
  const hcap = size === 'post' ? 480 : 320;
  return { w: Math.max(40, Math.min(w, cap, Math.round(hcap * (w / h)))) };
};

export function GifTile({ gif, autoplay, size = 'chat', via }: GifTileProps): React.ReactElement {
  const list = useContext(ListCtx) ?? fallbackList;
  const ref = useRef<HTMLElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const [mounted, setMounted] = useState(false);
  const [bad, setBad] = useState(false);
  const [covered, setCovered] = useState(true);
  const [manual, setManual] = useState<'on' | 'off' | null>(null);
  const [auto, setAuto] = useState(false);
  const removed = 'removed' in gif;
  const id = removed ? '' : `${gif.p}:${gif.id}`;
  const spoiler = !removed && gif.spoiler === true && covered;
  const playing = mounted && !bad && !spoiler && (manual === 'on' || (manual === null && auto));

  useEffect(() => { setMounted(true); }, []);

  // Autoplay: only when the setting, the device, the visible share and the list count all agree.
  useEffect(() => {
    if (removed || !mounted || spoiler || !ref.current) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const rd = window.matchMedia('(prefers-reduced-data: reduce)');
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    let ratio = 0;
    const decide = (): void => {
      const ok = shouldAutoplay({ setting: autoplay, reducedMotion: mq.matches, saveData: nav.connection?.saveData === true || rd.matches, visibleRatio: ratio, playing: list.playing.has(id) ? list.playing.size - 1 : list.playing.size, hidden: document.hidden });
      if (ok) list.playing.add(id); else list.playing.delete(id);
      setAuto(ok);
    };
    const io = new IntersectionObserver((e) => { ratio = e[0]?.intersectionRatio ?? 0; decide(); }, { threshold: [0, 0.5, 1] });
    io.observe(ref.current);
    document.addEventListener('visibilitychange', decide);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', decide); list.playing.delete(id); };
  }, [removed, mounted, spoiler, autoplay, id, list]);

  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    if (playing) void v.play().catch(() => {}); else v.pause();
  }, [playing]);

  if (removed) return <p className="cmg-removed" data-state="removed">GIF removed</p>;
  const alt = gif.alt?.trim() || 'GIF';
  const { w } = dims(gif.w, gif.h, size);
  const still = mediaPath(gif.p, gif.id, 'still');
  const box: React.CSSProperties = { aspectRatio: `${gif.w} / ${gif.h}`, width: `min(${w}px, 100%)` };
  const state = bad ? 'unavailable' : spoiler ? 'spoiler' : playing ? 'playing' : 'paused';
  return (
    <figure ref={ref} className={`cmg-tile cmg-${size}`} style={box} data-state={state} data-gif={id}>
      {spoiler ? (
        <button type="button" className="cmg-cover" onClick={() => setCovered(false)}>Spoiler GIF. Tap to show.</button>
      ) : bad ? (
        <figcaption className="cmg-bad"><span>GIF unavailable</span><span>{alt}</span></figcaption>
      ) : (
        <>
          {/* the still is the server HTML; the muted loop replaces it after hydration, in the same box */}
          {/* eslint-disable-next-line @next/next/no-img-element -- our own proxy path, fixed box */}
          <img src={still} width={gif.w} height={gif.h} alt={`GIF: ${alt}`} loading="lazy" decoding="async" onError={() => setBad(true)} className="cmg-img" />
          {mounted ? (
            <video ref={vid} className="cmg-vid" muted loop playsInline preload="none" poster={still} aria-hidden="true" tabIndex={-1} hidden={!playing}>
              <source src={mediaPath(gif.p, gif.id, 'loop-webm')} type="video/webm" />
              <source src={mediaPath(gif.p, gif.id, 'loop')} type="video/mp4" />
            </video>
          ) : null}
          <button type="button" className={`cmg-play${playing ? ' is-on' : ''}`} aria-pressed={playing} aria-label={`${playing ? 'Pause' : 'Play'} GIF: ${alt}`} onClick={() => setManual(playing ? 'off' : 'on')}>
            {playing ? <IcPause size={14} /> : <><IcPlay size={14} /><span>Play</span></>}
          </button>
          <span className="cmg-badge" aria-hidden="true">GIF</span>
        </>
      )}
      {via ? <span className="cmg-via">via {via}</span> : null}
    </figure>
  );
}
