// COMMUNITY-V2 CM-3b: the render of a sticker message (kind 'sticker', embed {kind 'sticker', id}). The picture alone at 120 px: no bubble,
// no frame, no text. The room (CM-3a) puts it where the body goes and keeps the author line, the reply quote and the reactions around it.
// An id outside the closed list (a stale client) draws nothing: never a broken image.

import '@/styles/community/stickers.css';

import { stickerIdOf } from '@/lib/community/stickers/catalogue';

import { StickerImage } from './sticker-image';

export function StickerMessage({ message }: { message: { kind: string; embed?: unknown } }): React.ReactElement | null {
  const id = stickerIdOf(message);
  if (!id) return null;
  return <span className="cms-msg" data-testid="sticker-message"><StickerImage id={id} /></span>;
}
