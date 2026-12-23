// COMMUNITY-V2 CM-3b: one sticker picture. A plain static WebP (120 px, alpha), no frame, no bubble, a generic alt text. Used by the picker,
// the unlock moment and the message. No character name is ever printed: the alt describes the picture.

import { stickerDef, stickerSrc } from '@/lib/community/stickers/catalogue';

import type { StickerId } from '@/lib/community/stickers/catalogue';

export function StickerImage({ id, size = 120, className, decorative }: { id: StickerId; size?: number; className?: string; decorative?: boolean }): React.ReactElement {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={stickerSrc(id)} alt={decorative ? '' : `Sticker: ${stickerDef(id).alt}`} width={size} height={size} loading="lazy" decoding="async" draggable={false} {...(className ? { className } : {})} />;
}
