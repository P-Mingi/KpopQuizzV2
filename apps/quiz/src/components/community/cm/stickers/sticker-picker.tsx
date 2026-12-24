'use client';

// COMMUNITY-V2 CM-3b (prototype "Stickers" sheet): the sticker picker, one component. A sheet (centred card on a desktop, bottom sheet on a
// phone) with "Yours" (open stickers, tap to send) and "Locked" (greyed, a lock, tap to read how to get it, a bar and "2 of 3" only when the
// server gave a real number). It draws what it is given: `states` comes from the server (null while loading), `progress` from the sync.
// `onPick` sends; it answers ok (the sheet closes) or a plain refusal text (shown in the sheet, the sheet stays open).

import '@/styles/community/stickers.css';

import { useEffect, useRef, useState } from 'react';

import { Sheet } from '@/components/ux-v1/sheet';
import { STICKER_COUNT, groupStates, progressPct, progressText, stickerDef } from '@/lib/community/stickers/catalogue';
import { IcAlert, IcLock } from '../chat/icons';
import { StickerImage } from './sticker-image';

import type { StickerId, StickerProgress, StickerState } from '@/lib/community/stickers/catalogue';

export type StickerPick = { ok: true } | { ok: false; message: string };

export interface StickerPickerProps {
  open: boolean;
  /** The 16 states, or null while they load. */
  states: readonly StickerState[] | null;
  progress?: Partial<Record<StickerId, StickerProgress>>;
  /** The load failed: the sheet says so and offers Try again. */
  failed?: boolean;
  onRetry?: () => void;
  onPick: (id: StickerId) => Promise<StickerPick> | StickerPick;
  onClose: () => void;
  /** The member looked at a new sticker. */
  onSeen?: (id: StickerId) => void;
  id?: string;
}

export function StickerPicker(p: StickerPickerProps): React.ReactElement | null {
  if (!p.open) return null;
  return (
    <Sheet open onClose={p.onClose} title="Stickers" width={520} className="cms-sheet">
      <StickerPickerBody {...p} />
    </Sheet>
  );
}

/** The inside of the sheet. Exported for the server-rendered tests (the sheet itself is a client portal). `initialInfo`: a locked tile already tapped. */
export function StickerPickerBody({ states, progress = {}, failed, onRetry, onPick, onClose, onSeen, id, initialInfo = null }: Omit<StickerPickerProps, 'open'> & { initialInfo?: StickerId | null }): React.ReactElement {
  const [info, setInfo] = useState<StickerId | null>(initialInfo);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!states || !onSeen) return;
    for (const s of states) if (s.isNew && s.unlocked) onSeen(s.id);
  }, [states, onSeen]);

  const pick = async (sid: StickerId): Promise<void> => {
    if (busy) return;
    setBusy(true); setRefusal(null);
    try {
      const r = await onPick(sid);
      if (!alive.current) return;
      if (r.ok) onClose(); else setRefusal(r.message);
    } finally { if (alive.current) setBusy(false); }
  };

  const groups = states ? groupStates(states) : null;
  const tile = (s: StickerState): React.ReactElement => {
    const d = stickerDef(s.id);
    const p = progress[s.id];
    const pct = s.unlocked ? null : progressPct(p);
    const count = s.unlocked ? null : progressText(p);
    return (
      <button
        key={s.id} type="button" className={`cms-tile${s.unlocked ? '' : ' is-locked'}`} data-sticker={s.id} disabled={s.unlocked && busy}
        aria-label={`${d.name}${s.unlocked ? '' : ', locked'}`}
        {...(s.unlocked ? {} : { 'aria-pressed': info === s.id })}
        onClick={() => { if (s.unlocked) void pick(s.id); else setInfo(info === s.id ? null : s.id); }}
      >
        <StickerImage id={s.id} size={76} decorative />
        {s.unlocked ? null : <span className="cms-lock"><IcLock size={13} /></span>}
        <span className="cms-lb">{d.name}</span>
        {pct !== null ? <span className="cms-prog" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span> : null}
        {count ? <small>{count}</small> : null}
      </button>
    );
  };

  return (
    <div className="cms-pick" id={id} data-testid="sticker-picker">
      {info ? (
        <div className="cms-info" role="status">
          <StickerImage id={info} size={56} decorative />
          <span><b>{stickerDef(info).name}</b><br />{stickerDef(info).label}.</span>
        </div>
      ) : null}
      {refusal ? <p className="cms-refuse" role="alert"><IcAlert size={18} /><span>{refusal}</span></p> : null}
      {failed ? (
        <p className="cms-refuse" role="alert"><IcAlert size={18} /><span>Stickers did not load.</span>{onRetry ? <button type="button" className="cms-retry" onClick={onRetry}>Try again</button> : null}</p>
      ) : null}
      {!groups && !failed ? <p className="cms-wait" role="status">Loading stickers</p> : null}
      {groups ? (
        <>
          <div className="cms-label">{`Yours \u00b7 ${groups.open.length} of ${STICKER_COUNT}`}</div>
          <div className="cms-grid">{groups.open.map(tile)}</div>
          {groups.locked.length > 0 ? (
            <>
              <div className="cms-label">{'Locked \u00b7 play to unlock'}</div>
              <div className="cms-grid">{groups.locked.map(tile)}</div>
            </>
          ) : null}
          <p className="cms-rule">Tap a locked sticker to see how to get it. Earned by playing, kept forever, never sold.</p>
        </>
      ) : null}
    </div>
  );
}
