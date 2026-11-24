'use client';

// The glue between lane B's ChatRoom hooks and lane D's sheets (request R7 of lane B): `onReport` opens the report sheet, `onStaffAction` opens
// the action sheet on the message (hide, warn, mute or ban preselected), `onBlockGif` opens "Block this GIF everywhere". The page that renders
// ChatRoom (lane C) calls `useChatModHooks(space, viewer)`, passes `hooks` to ChatRoom and renders `sheets` once beside it.

import { useMemo, useState } from 'react';

import { ReportSheet } from '@/components/community/cm/safety/report-sheet';
import type { ActionId, SheetContext } from '@/lib/community/action-sheet';
import type { GifStored } from '@/lib/community/contract.types';
import type { StaffRole } from '@/lib/community/permissions';
import type { SiteId } from '@/lib/community/types';

import { BlockGifSheet } from './block-gif-sheet';
import { ModActionHost } from './action-sheet';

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
  | { kind: 'report'; messageId: number }
  | { kind: 'act'; messageId: number; channelId: number; action: 'hide' | 'warn' | 'mute' | 'ban'; handle: string | null }
  | { kind: 'gif'; messageId: number; gif: Extract<GifStored, { w: number }> };

const PICK: Record<'hide' | 'warn' | 'mute' | 'ban', ActionId> = { hide: 'hide', warn: 'warn', mute: 'mute', ban: 'ban' } as never;

export function useChatModHooks(space: ChatModSpace, viewer: ChatModViewer): { hooks: ChatHooks; sheets: React.ReactElement } {
  const [open, setOpen] = useState<Open | null>(null);
  const close = (): void => setOpen(null);

  const hooks = useMemo<ChatHooks>(
    () => ({
      onReport: ({ messageId }) => setOpen({ kind: 'report', messageId }),
      onStaffAction: (a) => setOpen({ kind: 'act', messageId: a.messageId, channelId: a.channelId, action: a.action, handle: a.authorHandle }),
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
            channel: { id: open.channelId, slug: 'general' }, authorHandle: open.handle, noun: 'message', excerpt: null, reasons: [], reportCount: 0, reportId: null, status: 'visible',
          } as SheetContext['target'],
        }
      : null;

  const sheets = (
    <>
      <ReportSheet open={open?.kind === 'report'} onClose={close} targetType="message" targetId={String(open?.kind === 'report' ? open.messageId : '')} spaceId={space.id} signedIn={viewer.signedIn} onReported={close} />
      {ctx && open?.kind === 'act' ? <ModActionHost ctx={ctx} open variant="sheet" initialPicks={[PICK[open.action]]} onClose={close} /> : null}
      {open?.kind === 'gif' && viewer.role ? <BlockGifSheet gif={open.gif} spaceRules={space.rules} onClose={close} onDone={close} /> : null}
    </>
  );
  return { hooks, sheets };
}
