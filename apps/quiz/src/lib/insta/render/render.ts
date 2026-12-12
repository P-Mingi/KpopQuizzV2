// Lot INSTA-1, lane B: the renderer. A TemplateInput goes in, a PNG (ImageResponse, satori + resvg) or a JPEG (sharp, for the Meta API) comes out.
// The Canva export keeps the image slot of article and birthday cards TRANSPARENT (a hole in the PNG, alpha 0), so the owner puts the photo underneath.
// Every payload goes through assertCleanPayload (no birth field, no answer of the day) and the slot and text checks before a single pixel is drawn.
import { ImageResponse } from '@vercel/og';
import sharp from 'sharp';
import type { ReactElement } from 'react';

import { assertCleanPayload, assertDle, assertPlainText, assertSlot, RenderRefused } from './guards';
import { instaFonts } from './fonts';
import { BirthdayCard } from './templates/birthday';
import { DebateStory } from './templates/debate-story';
import { DleHintsCard, DleStory } from './templates/dle';
import { ExplainerCover } from './templates/explainer-cover';
import { ExplainerSlide } from './templates/explainer-slide';
import { NewsCover } from './templates/news-cover';
import { QuizAnswers } from './templates/quiz-answers';
import { QuizCover } from './templates/quiz-cover';
import { QuizQuestion } from './templates/quiz-question';
import { SLOT_HOLES } from './slots';
import type { Hole } from './slots';
import { TEMPLATE_SIZE } from './types';
import type { SlotInput, TemplateInput } from './types';

export { RenderRefused };

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => { if (k !== 'dataUri') strings(v, out); });
  return out;
}

function slotOf(spec: TemplateInput): SlotInput | null {
  const i = spec.input as { slot?: SlotInput };
  return i.slot ?? null;
}

/** Everything that must hold before drawing. Throws RenderRefused. */
export function assertRenderable(spec: TemplateInput): void {
  assertCleanPayload(spec);
  const slot = slotOf(spec);
  if (slot) assertSlot(slot);
  if (spec.template === 'dle-hints' || spec.template === 'dle-story') assertDle(spec.input);
  for (const s of strings(spec.input)) assertPlainText(s, 'a card text');
}

function tree(spec: TemplateInput, layer?: 'full' | 'base' | 'overlay'): ReactElement {
  switch (spec.template) {
    case 'quiz-cover': return QuizCover(spec.input);
    case 'quiz-question': return QuizQuestion(spec.input);
    case 'quiz-answers': return QuizAnswers(spec.input);
    case 'dle-hints': return DleHintsCard(spec.input);
    case 'dle-story': return DleStory(spec.input);
    case 'news-cover': return NewsCover({ ...spec.input, ...((layer ?? spec.input.layer) !== undefined ? { layer: (layer ?? spec.input.layer) as 'full' | 'base' | 'overlay' } : {}) });
    case 'explainer-cover': return ExplainerCover(spec.input);
    case 'explainer-slide': return ExplainerSlide(spec.input);
    case 'birthday': return BirthdayCard(spec.input);
    case 'debate-story': return DebateStory(spec.input);
  }
}

async function draw(node: ReactElement, width: number, height: number): Promise<Buffer> {
  const res = new ImageResponse(node as never, { width, height, fonts: instaFonts().map((f) => ({ ...f })) });
  return Buffer.from(await res.arrayBuffer());
}

/** PNG at the template's own size (1080x1350 feed, 1080x1920 Story). A transparent slot is drawn as a flat panel here; renderCanvaPng cuts it. */
export async function renderPng(spec: TemplateInput): Promise<Buffer> {
  assertRenderable(spec);
  const size = TEMPLATE_SIZE[spec.template];
  return draw(tree(spec), size.width, size.height);
}

/** JPEG for the Meta API: sRGB, no metadata, quality 90, flattened on white (JPEG has no alpha). */
export async function renderJpeg(spec: TemplateInput): Promise<Buffer> {
  const png = await renderPng(spec);
  return pngToJpeg(png);
}

export async function pngToJpeg(png: Buffer): Promise<Buffer> {
  return sharp(png).flatten({ background: '#ffffff' }).toColourspace('srgb').jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}

const holeMask = (h: Hole, w: number, hgt: number): Buffer => {
  const rect = `<rect x="${h.x}" y="${h.y}" width="${h.width}" height="${h.height}" rx="${h.radius}" ry="${h.radius}"${h.rotate ? ` transform="rotate(${h.rotate} ${h.cx ?? h.x + h.width / 2} ${h.cy ?? h.y + h.height / 2})"` : ''} fill="#000"/>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hgt}">${rect}</svg>`);
};

/**
 * The Canva export: a PNG with the image slot TRANSPARENT (alpha 0 inside the slot). Only the templates with an image slot have one (news-cover, explainer-cover, birthday).
 * The template is drawn with mode 'transparent' (no placeholder, no credit pill), the slot's shape is cut out with a mask, and for the news card the overlay layer (burst, mascot)
 * is drawn on top of the cut so those stay visible where they overlap the slot.
 */
export async function renderCanvaPng(spec: TemplateInput): Promise<Buffer> {
  const hole = SLOT_HOLES[spec.template];
  if (!hole) throw new RenderRefused('no_slot', `${spec.template} has no image slot`);
  const withSlot = { ...spec, input: { ...spec.input, slot: { mode: 'transparent' } } } as TemplateInput;
  assertRenderable(withSlot);
  const size = TEMPLATE_SIZE[spec.template];
  const base = await draw(tree(withSlot, 'base'), size.width, size.height);
  const cut = await sharp(base).ensureAlpha().composite([{ input: holeMask(hole, size.width, size.height), blend: 'dest-out' }]).png().toBuffer();
  if (spec.template !== 'news-cover') return cut;
  const overlay = await draw(tree(withSlot, 'overlay'), size.width, size.height);
  return sharp(cut).composite([{ input: overlay, blend: 'over' }]).png().toBuffer();
}

export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: v.getUint32(16), height: v.getUint32(20) };
}
