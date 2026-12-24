'use client';

// COMMUNITY-1 lane B (boards S07 and S40): the menu of a message. A popover next to the row on desktop, a sheet on a phone (long
// press). A fan sees Reply, React, Copy and, on another fan's message, Report and Mute this fan; on their own, Edit (15 minutes) and
// Delete. Staff see "Staff tools": Hide, Warn, Mute, Ban (the mod action sheet is lane D's: `onStaff`), Pin, and "Block this GIF
// everywhere" (moderators and above, not probation, aal2). Delete asks first.

import { useEffect, useRef } from 'react';

import { Sheet } from '@/components/ux-v1/sheet';
import { ModGifChip } from '../mod/mod-gif-chip';
import { staffMenuItems } from '@/lib/community/action-sheet';
import { CHAT } from './copy';
import { IcBan, IcCopy, IcEdit, IcFlag, IcGif, IcHide, IcMute, IcPin, IcReply, IcShield, IcSmile, IcTrash, IcWarn } from './icons';
import { ReactionPicker } from './reaction-bar';

import type { CmMessageView } from '@/lib/community/contract.types';
import type { StaffRole } from '@/lib/community/permissions';
import type { Reaction } from '@/lib/community/types';

export type StaffAction = 'hide' | 'warn' | 'mute' | 'ban' | 'spoiler';
/** Every message action of `staffMenuItems` that opens the action sheet; pin and block GIF have their own handlers. */
export const SHEET_ITEMS: Record<string, StaffAction> = { hide: 'hide', warn: 'warn', mute: 'mute', ban: 'ban', spoiler: 'spoiler' };

export interface MenuViewer {
  me: string;
  /** The viewer's staff rank here, or null for a fan (lane D's `staffMenuItems` decides what each rank sees). */
  role: StaffRole | null;
  canReact: boolean;
  editWindowMs: number;
  now: number;
  pinned: boolean;
  pinCount: number;
}
export interface MenuHandlers {
  onReply: () => void;
  onReact: (r: Reaction, on: boolean) => void;
  onCopy: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onReport?: (() => void) | undefined;
  onMute: () => void;
  onStaff?: ((a: StaffAction, picks: string[]) => void) | undefined;
  onPin: (on: boolean) => void;
  onBlockGif?: (() => void) | undefined;
}

interface Item { key: string; label: string; icon: React.ReactNode; note?: string; danger?: boolean; disabled?: boolean; why?: string | null; run: () => void }

export function menuItems(m: CmMessageView, v: MenuViewer, h: MenuHandlers): { main: Item[]; staff: Item[] } {
  const own = m.author?.id === v.me;
  const main: Item[] = [{ key: 'reply', label: CHAT.menuReply, icon: <IcReply size={18} />, run: h.onReply }];
  if (v.canReact) main.push({ key: 'react', label: CHAT.menuReact, icon: <IcSmile size={18} />, run: () => {} });
  if (m.body) main.push({ key: 'copy', label: CHAT.menuCopy, icon: <IcCopy size={18} />, run: h.onCopy });
  if (own) {
    if (v.now - Date.parse(m.at) <= v.editWindowMs && m.kind !== 'sticker' && (m.body !== null || m.gif)) main.push({ key: 'edit', label: CHAT.menuEdit, note: CHAT.menuEditNote, icon: <IcEdit size={18} />, run: h.onEdit });
    main.push({ key: 'delete', label: CHAT.menuDelete, icon: <IcTrash size={18} />, danger: true, run: h.onDelete });
  } else {
    if (h.onReport) main.push({ key: 'report', label: CHAT.menuReport, icon: <IcFlag size={18} />, danger: true, run: h.onReport });
    main.push({ key: 'mute', label: CHAT.menuMute, icon: <IcMute size={18} />, run: h.onMute });
  }
  const staff: Item[] = [];
  if (v.role && !own) {
    const hasGif = !!m.gif && !('removed' in m.gif);
    const icon: Record<string, React.ReactNode> = { hide: <IcHide size={18} />, spoiler: <IcHide size={18} />, warn: <IcWarn size={18} />, mute: <IcMute size={18} />, ban: <IcBan size={18} />, pin: <IcPin size={18} />, block_gif: <IcGif size={18} /> };
    for (const it of staffMenuItems(v.role, 'message', hasGif)) {
      if (!(it.id in icon)) continue;
      const base = { key: it.id, label: it.label, icon: icon[it.id], disabled: it.disabled, why: it.why, danger: it.id === 'ban' || it.id === 'block_gif' };
      if (it.id === 'pin') staff.push({ ...base, label: v.pinned ? CHAT.menuUnpin : CHAT.menuPin, note: `${v.pinCount} of 5`, run: () => h.onPin(!v.pinned) });
      else if (it.id === 'block_gif') { if (h.onBlockGif) staff.push({ ...base, run: h.onBlockGif }); }
      else if (h.onStaff) { const s = h.onStaff; staff.push({ ...base, run: () => s(SHEET_ITEMS[it.id] ?? 'hide', [...it.picks]) }); }
    }
  } else if (v.role && own) {
    const g = staffMenuItems(v.role, 'message').find((i) => i.id === 'pin');
    if (g) staff.push({ key: 'pin', label: v.pinned ? CHAT.menuUnpin : CHAT.menuPin, note: `${v.pinCount} of 5`, icon: <IcPin size={18} />, disabled: g.disabled, why: g.why, run: () => h.onPin(!v.pinned) });
  }
  return { main, staff };
}

export interface MessageMenuProps {
  m: CmMessageView;
  viewer: MenuViewer;
  handlers: MenuHandlers;
  mode: 'popover' | 'sheet';
  open: boolean;
  onClose: () => void;
}

export function MessageMenu({ m, viewer, handlers, mode, open, onClose }: MessageMenuProps): React.ReactElement | null {
  const ref = useRef<HTMLDivElement>(null);
  const items = menuItems(m, viewer, handlers);
  useEffect(() => {
    if (!open || mode !== 'popover') return;
    ref.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const all = [...(ref.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
      const i = all.indexOf(document.activeElement as HTMLElement);
      all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
      e.preventDefault();
    };
    const down = (e: PointerEvent): void => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', down);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', down); };
  }, [open, mode, onClose]);
  if (!open) return null;
  const list = (
    <div ref={ref} role="menu" aria-label={m.author?.id === viewer.me ? CHAT.yourMessage(new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })) : `@${m.author?.handle ?? ''}`} className={`cmc-menu cmc-menu-${mode}`}>
      {mode === 'sheet' && viewer.canReact ? <ReactionPicker size="lg" mine={m.mine_reactions} onPick={(r, on) => { handlers.onReact(r, on); onClose(); }} /> : null}
      {items.main.filter((i) => !(mode === 'sheet' && i.key === 'react')).map((i) => <MenuButton key={i.key} i={i} onClose={onClose} />)}
      {items.staff.length ? <><p className="cmc-menu-h"><IcShield size={14} /> {CHAT.menuStaff}</p>{m.gif ? <div className="cmc-menu-gif"><ModGifChip gif={m.gif} compact /><small>@{m.author?.handle ?? ''}</small></div> : null}{items.staff.map((i) => <MenuButton key={i.key} i={i} onClose={onClose} />)}</> : null}
    </div>
  );
  return mode === 'sheet' ? <Sheet open={open} onClose={onClose} title={CHAT.moreActions} width={420}>{list}</Sheet> : list;
}

function MenuButton({ i, onClose }: { i: Item; onClose: () => void }): React.ReactElement {
  return (
    <button type="button" role="menuitem" disabled={i.disabled} title={i.why ?? undefined} className={`cmc-mi${i.danger ? ' is-danger' : ''}`} onClick={() => { onClose(); i.run(); }}>
      {i.icon}<span>{i.label}</span>{i.disabled && i.why ? <small>{i.why}</small> : i.note ? <small>{i.note}</small> : null}
    </button>
  );
}
