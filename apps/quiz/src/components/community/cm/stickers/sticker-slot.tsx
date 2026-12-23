'use client';

// COMMUNITY-V2 CM-3b: the composer slot. One button (the smile of the prototype) that opens the picker; the first open reads the list and runs a
// sync, and a sticker the sync just unlocked is announced once (the unlock moment). The room mounts it through the composer's `tools` prop:
//   <Composer stickerSlot={<StickerSlot transport={fetchStickerTransport()} send={(id) => ...} />} ... />
// `send` is the room's: it posts a message of kind 'sticker' with the embed of `stickerEmbed(id)` and answers ok or a plain refusal text.

import '@/styles/community/stickers.css';

import { useCallback, useEffect, useRef, useState } from 'react';

import { applySync } from '@/lib/community/stickers/catalogue';
import { IcSmile } from '../chat/icons';
import { StickerPicker } from './sticker-picker';
import { StickerUnlocked } from './sticker-unlocked';

import type { StickerId, StickerProgress, StickerState } from '@/lib/community/stickers/catalogue';
import type { StickerTransport } from '@/lib/community/stickers/transport';
import type { StickerPick } from './sticker-picker';

export interface StickerSlotProps {
  transport: StickerTransport;
  send: (id: StickerId) => Promise<StickerPick> | StickerPick;
  /** A phone gets the 44 px button. */
  size?: 'sm' | 'lg';
  disabled?: boolean;
}

export function StickerSlot({ transport, send, size = 'sm', disabled }: StickerSlotProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [states, setStates] = useState<StickerState[] | null>(null);
  const [progress, setProgress] = useState<Partial<Record<StickerId, StickerProgress>>>({});
  const [failed, setFailed] = useState(false);
  const [fresh, setFresh] = useState<StickerId[]>([]);
  const btn = useRef<HTMLButtonElement>(null);
  const loaded = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async (): Promise<void> => {
    setFailed(false);
    try {
      const list = await transport.list();
      if (!alive.current) return;
      setStates(list);
      const sync = await transport.sync().catch(() => null);
      if (!alive.current) return;
      if (sync) { setStates(applySync(list, sync)); setProgress(sync.progress); setFresh(sync.unlocked); }
      loaded.current = true;
    } catch { if (alive.current) setFailed(true); }
  }, [transport]);

  const toggle = (): void => { setOpen((o) => !o); if (!loaded.current && !open) void load(); };
  const close = useCallback((): void => { setOpen(false); window.setTimeout(() => btn.current?.focus(), 0); }, []);
  const next = fresh[0] ?? null;
  const dismiss = (): void => { if (next) void transport.seen(next); setFresh((f) => f.slice(1)); };

  return (
    <div className="cms-wrap">
      <button
        ref={btn} type="button" className={`cms-btn cms-btn-${size}${open ? ' is-open' : ''}`} aria-label="Stickers" aria-haspopup="dialog" aria-expanded={open}
        aria-disabled={disabled || undefined} onClick={() => { if (!disabled) toggle(); }}
      >
        <IcSmile size={20} />
      </button>
      <StickerPicker
        open={open && next === null} states={states} progress={progress} failed={failed} onRetry={() => void load()} onPick={send} onClose={close}
        onSeen={(id) => void transport.seen(id)}
      />
      <StickerUnlocked
        id={open ? next : null} onClose={dismiss} onSend={(id) => { dismiss(); void Promise.resolve(send(id)).then((r) => { if (r.ok) close(); }); }}
      />
    </div>
  );
}
