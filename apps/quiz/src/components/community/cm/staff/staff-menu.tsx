'use client';

// The inline staff menu of a message, post or comment (plan 6.5): hide, warn, mute, ban, pin, lock, spoiler, move, and "Block this GIF
// everywhere" for a GIF. Hosts (lane B chat, lane C board and comments) render <StaffMenu> and mount <StaffMenuHost> once; the items open
// the same action sheet as the queue. `staffMenuItems(role, itemKind)` is the pure list. Lane D (CMD), U2.

import { useState } from 'react';

import { staffMenuItems } from '@/lib/community/action-sheet';

import { BlockGifSheet } from '../mod/block-gif-sheet';
import { ModActionHost } from '../mod/action-sheet';
import { cx, FOCUS, MUTED, TOUCH } from '../mod/mod-ui';

import type { ActionId, MenuItemKind, SheetContext, StaffMenuItem } from '@/lib/community/action-sheet';
import type { GifStored } from '@/lib/community/contract.types';
import type { StaffRole } from '@/lib/community/permissions';
import type { ModApi } from '../mod/mod-ui';

export { staffMenuItems };

export interface StaffMenuProps {
  role: StaffRole;
  itemKind: MenuItemKind;
  /** The GIF the item carries, for "Block this GIF everywhere". */
  gif?: Extract<GifStored, { w: number }> | null;
  /** Called with the item chosen. A `sheet` item carries the picks to open the sheet with; `pin` is the host's own call (lane B); `gif` opens the block sheet. */
  onChoose: (item: StaffMenuItem) => void;
  /** The text under the GIF title, "@pablo_atiny · GIF: Mocking laugh" (S40 state 9). */
  gifLine?: string;
}

/** The "Staff" group of a message menu. A disabled item keeps its place and says why in its title. */
export function StaffMenu({ role, itemKind, gif = null, onChoose, gifLine }: StaffMenuProps): React.ReactElement {
  const items = staffMenuItems(role, itemKind, !!gif);
  return (
    <div role="group" aria-label="Staff" className="grid gap-1" data-testid="staff-menu">
      {gifLine ? <p className={cx('px-3 text-[13px]', MUTED)}>{gifLine}</p> : null}
      <p className="px-3 text-[12px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">Staff</p>
      {items.map((i) => (
        <button key={i.id} type="button" role="menuitem" disabled={i.disabled} title={i.why ?? undefined} onClick={() => onChoose(i)} className={cx('flex items-center justify-between rounded-xl px-3 text-left text-[15px] hover:bg-[var(--ux-surface)] disabled:opacity-40', TOUCH, FOCUS)}>
          <span>{i.label}</span>
          {i.disabled && i.why ? <span className={cx('text-[12px]', MUTED)}>{i.why}</span> : null}
        </button>
      ))}
    </div>
  );
}

export interface StaffMenuHostProps {
  ctx: SheetContext | null;
  picks: ActionId[];
  open: boolean;
  gif?: Extract<GifStored, { w: number }> | null;
  blockOpen?: boolean;
  moveTargets?: ReadonlyArray<{ id: number; name: string }>;
  api?: Pick<ModApi, 'act' | 'undo' | 'blockGif'>;
  onClose: () => void;
}

/** The sheet, the toast and the block-GIF sheet for a staff menu choice. */
export function StaffMenuHost({ ctx, picks, open, gif, blockOpen = false, moveTargets, api, onClose }: StaffMenuHostProps): React.ReactElement | null {
  const [toast, setToast] = useState<string | null>(null);
  if (!ctx) return null;
  return (
    <>
      <ModActionHost ctx={ctx} open={open} initialPicks={picks} {...(moveTargets ? { moveTargets } : {})} {...(api ? { api } : {})} onClose={onClose} />
      {blockOpen && gif ? (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-[var(--ux-scrim)] p-4">
          <BlockGifSheet gif={gif} spaceRules={ctx.spaceRules} reportId={ctx.target.reportId} {...(api ? { api } : {})} onClose={onClose} onDone={(m) => { setToast(m); onClose(); }} />
        </div>
      ) : null}
      {toast ? (
        <div role="status" aria-live="polite" className="fixed inset-x-4 bottom-4 z-[100] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-[var(--ux-ink)] p-3 text-[var(--ux-page)]">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className={cx('rounded-full border border-current px-3', TOUCH, FOCUS)}>Close</button>
        </div>
      ) : null}
    </>
  );
}
