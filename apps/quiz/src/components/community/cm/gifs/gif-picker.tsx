'use client';

// COMMUNITY-1 lane B, GIFs (plan 17.4, S39): the picker. A lazy island (14 KB gzip budget, loaded on the first tap of the GIF button),
// a popover on desktop and a sheet on phones. Search is a POST (the words never go in a URL), debounced 300 ms from 1 character;
// empty search shows Trending; the chips are our own words. States: loading, results, empty, blocked, care, error with retry,
// rate limited with a countdown, offline. The footer carries the provider attribution in every state.

import { withBasePath } from '@/lib/site/base-path';
import '@/styles/community/gifs.css';

import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { GIF_CHIPS } from '@/lib/community/gifs/config';
import { CARE_CARD } from '@/lib/community/filters/messages';
import { Sheet } from '@/components/ux-v1/sheet';
import { IcAlert, IcClock, IcClose, IcFilm, IcOffline, IcSearch, IcShield } from '../chat/icons';
import { GifAttribution } from './gif-attribution';
import { GifGrid } from './gif-grid';

import type { GifItem, GifListResponse } from '@/lib/community/contract.types';
import type { GifProvider } from '@/lib/community/types';

export interface GifPickerProps {
  open: boolean;
  space: number;
  provider: GifProvider;
  /** `popover` (desktop) or `sheet` (phone): the caller reads the viewport. */
  mode: 'popover' | 'sheet';
  onPick: (g: GifItem) => void;
  onClose: () => void;
  id?: string;
  /** Test hook: the debounce in ms. */
  debounceMs?: number;
}

type View =
  | { k: 'loading' } | { k: 'results'; items: GifItem[]; next: string | null } | { k: 'empty' } | { k: 'blocked'; care: boolean }
  | { k: 'error' } | { k: 'rate'; left: number } | { k: 'offline' } | { k: 'locked' };

async function call(path: 'search' | 'trending', body: Record<string, unknown>, signal: AbortSignal): Promise<{ ok: true; data: GifListResponse } | { ok: false; status: number; body: Record<string, unknown> }> {
  const res = await fetch(withBasePath(`/api/community/gifs/${path}`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal, cache: 'no-store' });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return res.ok ? { ok: true, data: json as unknown as GifListResponse } : { ok: false, status: res.status, body: json };
}

export default function GifPicker({ open, space, provider, mode, onPick, onClose, id, debounceMs = 300 }: GifPickerProps): React.ReactElement | null {
  const [q, setQ] = useState('');
  const [view, setView] = useState<View>({ k: 'loading' });
  const [announce, setAnnounce] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);
  const uid = useId().replace(/:/g, '');
  const trimmed = q.trim();

  const run = useCallback(async (word: string): Promise<void> => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setView({ k: 'loading' });
    try {
      const r = word ? await call('search', { space, q: word }, ac.signal) : await call('trending', { space }, ac.signal);
      if (ac.signal.aborted) return;
      if (r.ok) {
        const items = r.data.items;
        setView(items.length === 0 ? { k: 'empty' } : { k: 'results', items, next: r.data.next });
        setAnnounce(items.length === 0 ? 'No GIFs for that. Try another word.' : `${items.length} GIFs`);
        return;
      }
      const code = r.body.error;
      if (r.status === 429 && typeof r.body.retry_after === 'number') setView({ k: 'rate', left: r.body.retry_after });
      else if (code === 'term_blocked') setView({ k: 'blocked', care: r.body.care === true });
      else if (code === 'gif_locked') setView({ k: 'locked' });
      else setView({ k: 'error' });
    } catch (e) {
      if ((e as { name?: string }).name === 'AbortError') return;
      setView(typeof navigator !== 'undefined' && navigator.onLine === false ? { k: 'offline' } : { k: 'error' });
    }
  }, [space]);

  // Trending on open; a search after the debounce (300 ms, from one character).
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => { void run(trimmed.slice(0, 50)); }, trimmed ? debounceMs : 0);
    return () => window.clearTimeout(t);
  }, [open, trimmed, run, debounceMs]);
  useEffect(() => () => abort.current?.abort(), []);

  // Rate limit countdown.
  useEffect(() => {
    if (view.k !== 'rate') return;
    if (view.left <= 0) { void run(trimmed); return; }
    const t = window.setTimeout(() => setView((v) => (v.k === 'rate' ? { k: 'rate', left: v.left - 1 } : v)), 1000);
    return () => window.clearTimeout(t);
  }, [view, run, trimmed]);

  // Offline: try again when the connection is back (the attached GIF stays).
  useEffect(() => {
    if (view.k !== 'offline') return;
    const on = (): void => { void run(trimmed); };
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, [view.k, run, trimmed]);

  // Popover: Escape and an outside tap close it, focus goes back to the GIF button (the caller).
  useEffect(() => {
    if (!open || mode !== 'popover') return;
    inputRef.current?.focus();
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    const down = (e: PointerEvent): void => {
      const t = e.target as Node;
      if (boxRef.current?.contains(t) || (t as Element).closest?.('[data-cmg-btn]') || (t as Element).closest?.('.cmg-btn')) return;
      onClose();
    };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', down);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', down); };
  }, [open, mode, onClose]);

  if (!open) return null;

  const body = (
    <div className="cmg-pick" ref={boxRef} id={id}>
      <div className="cmg-search">
        <IcSearch size={18} />
        <label className="ux-sr" htmlFor={`${uid}-q`}>Search GIFs</label>
        <input ref={inputRef} id={`${uid}-q`} type="search" value={q} placeholder="Search GIFs" maxLength={50} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setQ(e.target.value)} />
        {q ? <button type="button" className="cmg-clear" aria-label="Clear search" onClick={() => { setQ(''); inputRef.current?.focus(); }}><IcClose size={16} /></button> : null}
      </div>
      <div className="cmg-chips" role="group" aria-label="Search words">
        {GIF_CHIPS.map((c) => <button key={c} type="button" className="cmg-chip" aria-pressed={trimmed.toLowerCase() === c.toLowerCase()} onClick={() => setQ(trimmed.toLowerCase() === c.toLowerCase() ? '' : c)}>{c}</button>)}
      </div>
      <div className="cmg-body">
        <div className="cmg-head">
          <h3>{trimmed ? `Results for ${trimmed.toLowerCase()}` : 'Trending'}</h3>
          {view.k === 'results' ? <span>{view.items.length} GIFs</span> : null}
        </div>
        {view.k === 'loading' ? <GifGrid items={[]} loading label="GIFs" onPick={onPick} /> : null}
        {view.k === 'results' ? <GifGrid items={view.items} label={trimmed ? `GIFs for ${trimmed}` : 'Trending GIFs'} onPick={onPick} /> : null}
        {view.k === 'empty' ? <Note tone="info" icon={<IcFilm size={20} />} role="status">No GIFs for that. Try another word.</Note> : null}
        {view.k === 'blocked' && !view.care ? <Note tone="no" icon={<IcAlert size={20} />} role="alert">That search is not allowed here. Try another word.</Note> : null}
        {view.k === 'blocked' && view.care ? (
          <Note tone="care" icon={<IcShield size={20} />} role="status">
            <strong>{CARE_CARD.visibility}</strong>
            <span>{CARE_CARD.text}</span>
            <a href="https://findahelpline.com/" target="_blank" rel="noopener noreferrer">{CARE_CARD.action}</a>
          </Note>
        ) : null}
        {view.k === 'error' ? <Note tone="no" icon={<IcAlert size={20} />} role="alert">GIFs did not load. Try again.<button type="button" className="cmg-retry" onClick={() => void run(trimmed)}>Try again</button></Note> : null}
        {view.k === 'rate' ? <Note tone="warn" icon={<IcClock size={20} />} role="status">{`Too many searches. Try again in ${view.left} seconds.`}</Note> : null}
        {view.k === 'offline' ? <Note tone="info" icon={<IcOffline size={20} />} role="status">You are offline. GIFs need a connection.<button type="button" className="cmg-retry" onClick={() => void run(trimmed)}>Try again</button></Note> : null}
        {view.k === 'locked' ? <Note tone="info" icon={<IcAlert size={20} />} role="status">You are new here: GIFs unlock after your first days.</Note> : null}
      </div>
      <p className="ux-sr" role="status" aria-live="polite">{announce}</p>
      <GifAttribution provider={provider} />
    </div>
  );

  if (mode === 'sheet') return <Sheet open={open} onClose={onClose} title="GIFs" width={520}>{body}</Sheet>;
  return <div className="cmg-pop" role="dialog" aria-label="GIFs" data-testid="gif-picker">{body}</div>;
}

function Note({ tone, icon, role, children }: { tone: 'info' | 'no' | 'warn' | 'care'; icon: React.ReactNode; role: 'status' | 'alert'; children: React.ReactNode }): React.ReactElement {
  return <div className={`cmg-note cmg-note-${tone}`} role={role}>{icon}<div>{children}</div></div>;
}
