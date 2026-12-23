'use client';

// COMMUNITY-V2 CM-3e: the sticker button of the real room. `sendSticker` posts a message of kind 'sticker' through the room's own store (the
// same optimistic row, nonce, retry and error path as text and GIFs); `RoomStickerSlot` is the slot the room hands to the composer.
// Rooms only: the composer is not used anywhere else, so a direct message never gets the button.

import { useCallback, useMemo } from 'react';

import { refusalText } from '../chat/copy';
import { stickerEmbed } from '@/lib/community/stickers/catalogue';
import { fetchStickerTransport } from '@/lib/community/stickers/transport';
import { StickerSlot } from './sticker-slot';

import type { ChatStore } from '@/lib/community/chat-store';
import type { Id } from '@/lib/community/contract.types';
import type { StickerId } from '@/lib/community/stickers/catalogue';
import type { StickerTransport } from '@/lib/community/stickers/transport';
import type { StickerPick } from './sticker-picker';

export const STICKER_TEXT = {
  locked: 'This sticker is still locked.',
} as const;

/** Sends one sticker: ok, or the plain text the picker shows. A lost connection leaves the usual waiting row with Retry, so it counts as sent. */
export async function sendSticker(store: Pick<ChatStore, 'send'>, id: StickerId, replyTo: Id | null): Promise<StickerPick> {
  const out = await store.send({ body: '', reply_to: replyTo, embed: stickerEmbed(id) });
  if (out.ok || out.offline) return { ok: true };
  const b = out.error.body as Record<string, unknown>;
  if (out.error.code === 'forbidden' && b.reason === 'sticker_locked') return { ok: false, message: STICKER_TEXT.locked };
  return { ok: false, message: refusalText(out.error) };
}

export function RoomStickerSlot({ store, replyTo, onSent, phone, transport }: { store: Pick<ChatStore, 'send'>; replyTo: Id | null; onSent?: () => void; phone: boolean; transport?: StickerTransport }): React.ReactElement {
  const tr = useMemo(() => transport ?? fetchStickerTransport(), [transport]);
  const send = useCallback(async (id: StickerId): Promise<StickerPick> => {
    const r = await sendSticker(store, id, replyTo);
    if (r.ok) onSent?.();
    return r;
  }, [store, replyTo, onSent]);
  return <StickerSlot transport={tr} send={send} size={phone ? 'lg' : 'sm'} />;
}
