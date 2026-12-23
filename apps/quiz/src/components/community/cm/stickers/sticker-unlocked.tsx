'use client';

// COMMUNITY-V2 CM-3b (prototype "Sticker unlocked"): the unlock moment. A big sticker, the rule it fulfilled, "Send it now" and "Later".
// Shown for an id that cm_sticker_sync just wrote; the server decided, this only announces it.

import '@/styles/community/stickers.css';

import { Sheet } from '@/components/ux-v1/sheet';
import { UNLOCK_LINE, stickerDef } from '@/lib/community/stickers/catalogue';
import { StickerImage } from './sticker-image';

import type { StickerId } from '@/lib/community/stickers/catalogue';

export function StickerUnlocked({ id, onSend, onClose, canSend = true }: { id: StickerId | null; onSend: (id: StickerId) => void; onClose: () => void; canSend?: boolean }): React.ReactElement | null {
  if (!id) return null;
  const d = stickerDef(id);
  return (
    <Sheet open onClose={onClose} title="New sticker" width={520} className="cms-sheet">
      <div className="cms-unl" data-testid="sticker-unlocked">
        <StickerImage id={id} size={160} />
        <div className="cms-kicker">New sticker unlocked</div>
        <h3>{d.name}</h3>
        <p>{UNLOCK_LINE[id] ?? d.label}</p>
        <div className="cms-btns">
          {canSend ? <button type="button" className="ux-btn ux-btn-primary" onClick={() => onSend(id)}>Send it now</button> : null}
          <button type="button" className="ux-btn ux-btn-ghost" onClick={onClose}>Later</button>
        </div>
      </div>
    </Sheet>
  );
}
