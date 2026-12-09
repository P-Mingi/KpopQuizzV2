// INSTA-1 lane C: the two downloads of the panel. Server only (it calls the renderer).
//  - the kit: one JPEG per slide (the file Instagram's own scheduler takes) plus caption.txt;
//  - the Canva export: one PNG per slide, the image slot of the first card TRANSPARENT (the owner lays his photo underneath in Canva), plus caption.txt.
// A debate Story also carries sticker.txt (the poll text to copy into the sticker, added by hand in the app).
import { renderCanvaPng, renderJpeg, renderPng } from '../render/render';
import { SLOT_HOLES } from '../render/slots';

import { makeZip } from './zip';

import type { SlideSpec } from './compose';
import type { ZipEntry } from './zip';

const pad = (n: number): string => String(n).padStart(2, '0');

export interface KitInput {
  readonly slides: readonly SlideSpec[];
  readonly caption: string;
  /** The poll text of a debate Story, "A / B". */
  readonly sticker?: string | null;
}

function extras(i: KitInput): ZipEntry[] {
  const out: ZipEntry[] = [{ name: 'caption.txt', bytes: Buffer.from(i.caption, 'utf8') }];
  if (i.sticker) out.push({ name: 'sticker.txt', bytes: Buffer.from(i.sticker, 'utf8') });
  return out;
}

export async function buildKitFiles(i: KitInput): Promise<ZipEntry[]> {
  const out: ZipEntry[] = [];
  for (let n = 0; n < i.slides.length; n += 1) out.push({ name: `slide-${pad(n + 1)}.jpg`, bytes: await renderJpeg(i.slides[n]!.spec) });
  return [...out, ...extras(i)];
}

export async function buildCanvaFiles(i: KitInput): Promise<ZipEntry[]> {
  const out: ZipEntry[] = [];
  for (let n = 0; n < i.slides.length; n += 1) {
    const spec = i.slides[n]!.spec;
    const bytes = SLOT_HOLES[spec.template] ? await renderCanvaPng(spec) : await renderPng(spec);
    out.push({ name: `slide-${pad(n + 1)}.png`, bytes });
  }
  return [...out, ...extras(i)];
}

export const kitZip = async (i: KitInput): Promise<Buffer> => makeZip(await buildKitFiles(i));
export const canvaZip = async (i: KitInput): Promise<Buffer> => makeZip(await buildCanvaFiles(i));
