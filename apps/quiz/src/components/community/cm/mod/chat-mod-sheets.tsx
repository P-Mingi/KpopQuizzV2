'use client';

// The glue between lane B's ChatRoom hooks and lane D's sheets (request R7 of lane B): `onReport` opens the report sheet, `onStaffAction` opens
// the action sheet on the message (hide, warn, mute or ban preselected), `onBlockGif` opens "Block this GIF everywhere". The page that renders
// ChatRoom (lane C) calls `useChatModHooks(space, viewer)`, passes `hooks` to ChatRoom and renders `sheets` once beside it.

import { useMemo, useState } from 'react';

import { formatTime } from '@/components/community/cm/safety/time';
import { ReportSheet } from '@/components/community/cm/safety/report-sheet';
import type { ActionId, SheetContext } from '@/lib/community/action-sheet';
import type { GifStored } from '@/lib/community/contract.types';
import type { StaffRole } from '@/lib/community/permissions';
import type { SiteId } from '@/lib/community/types';

import { BlockGifSheet } from './block-gif-sheet';
import { ModActionHost } from './action-sheet';

import type { ReportContext } from '@/components/community/cm/safety/report-sheet';
import type { ChatHooks } from '@/components/community/cm/chat/types';

export interface ChatModSpace {
  id: number;
  site: SiteId;
  name: string;
  slug: string;
  /** Approved space rules, S1 first. */
  rules: readonly string[];
}

export interface ChatModViewer {
  signedIn: boolean;
  /** The staff rank of the viewer in this space, or null for a fan. */
  role: StaffRole | null;
}

type Open =
  | { kind: 'report'; messageId: number; context: ReportContext | undefined }
  | { kind: 'act'; messageId: number; channelId: number; action: 'hide' | 'warn' | 'mute' | 'ban' | 'spoiler'; picks: string[]; handle: string | null; excerpt: string | null }
  | { kind: 'gif'; messageId: number; gif: Extract<GifStored, { w: number }> };


/** "@author in #general · 18:40" of the message being reported (board S20), read from its row so the sheet needs nothing from the room. The text is never read. */
function reportContext(messageId: number): ReportContext | undefined {
  try {
    const row = document.getElementById(`m${messageId}`);
    const handle = row?.querySelector('.cmc-who')?.textContent?.replace(/^@/, '').trim();
    if (!handle) return undefined;
    const at = row?.querySelector('time')?.getAttribute('datetime');
    return { handle, where: `in #general${at ? ` \u00b7 ${formatTime(at)}` : ''}` };
  } catch {
    return undefined;
  }
}

/** The words of the message the staff member acts on (the content bar of board S26), read from the row they already see. */
function rowExcerpt(messageId: number): string | null {
  try {
    const t = document.getElementById(`m${messageId}`)?.querySelector('.cmc-body')?.textContent?.replace(/\s+/g, ' ').trim();
    return t ? t.slice(0, 200) : null;
  } catch {
    return null;
  }
}

export function useChatModHooks(space: ChatModSpace, viewer: ChatModViewer): { hooks: ChatHooks; sheets: React.ReactElement } {
  const [open, setOpen] = useState<Open | null>(null);
  const close = (): void => setOpen(null);

  const hooks = useMemo<ChatHooks>(
    () => ({
      onReport: ({ messageId }) => setOpen({ kind: 'report', messageId, context: reportContext(messageId) }),
      onStaffAction: (a) => setOpen({ kind: 'act', messageId: a.messageId, channelId: a.channelId, action: a.action, picks: a.picks, handle: a.authorHandle, excerpt: rowExcerpt(a.messageId) }),
      onBlockGif: ({ messageId, gif }) => setOpen({ kind: 'gif', messageId, gif: { p: gif.p, id: gif.id, w: 0, h: 0, ...(gif.alt ? { alt: gif.alt } : {}) } }),
    }),
    [],
  );

  const ctx: SheetContext | null =
    open?.kind === 'act' && viewer.role
      ? {
          role: viewer.role,
          spaceRules: space.rules,
          now: new Date(),
          target: {
            type: 'message', id: String(open.messageId), spaceId: space.id, site: space.site, spaceName: space.name, spaceSlug: space.slug,
            channel: { id: open.channelId, slug: 'general' }, authorHandle: open.handle, noun: 'message', excerpt: open.excerpt, reasons: [], reportCount: 0, reportId: null, status: 'visible',
          } as SheetContext['target'],
        }
      : null;

  const sheets = (
    <>
      <ReportSheet open={open?.kind === 'report'} onClose={close} targetType="message" targetId={String(open?.kind === 'report' ? open.messageId : '')} spaceId={space.id} signedIn={viewer.signedIn} onReported={close} context={open?.kind === 'report' ? open.context : undefined} />
      {ctx && open?.kind === 'act' ? <ModActionHost ctx={ctx} open variant="sheet" initialPicks={open.picks as ActionId[]} onClose={close} /> : null}
      {open?.kind === 'gif' && viewer.role ? <BlockGifSheet gif={open.gif} spaceRules={space.rules} onClose={close} onDone={close} /> : null}
    </>
  );
  return { hooks, sheets };
}
