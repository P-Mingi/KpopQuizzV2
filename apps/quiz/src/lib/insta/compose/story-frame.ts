// INSTA-1 integration: the birthday card is drawn at 1080x1350 (board bday-2), but the daily birthday post is a Story (1080x1920).
// Decision: the validated card is never redrawn. It is centred on a 1080x1920 canvas of its own field colour (the card is a solid pink field,
// so the colour of its corner pixel is the colour of the frame). Server only (sharp).
import sharp from 'sharp';

export const STORY_SIZE = { width: 1080, height: 1920 } as const;

export async function frameToStory(jpeg: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(jpeg).extract({ left: 2, top: 2, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
  const [r, g, b] = [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0];
  const meta = await sharp(jpeg).metadata();
  const h = meta.height ?? 1350;
  const top = Math.floor((STORY_SIZE.height - h) / 2);
  void info;
  return sharp(jpeg)
    .extend({ top, bottom: STORY_SIZE.height - h - top, left: 0, right: 0, background: { r, g, b, alpha: 1 } })
    .toColourspace('srgb')
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
}
