// INSTA-1 lane C: the checks and the media step behind "Approuver", "Publier maintenant" and the downloads. Server only, no 'use server' (nothing here is callable from a browser).
import { createHash } from 'node:crypto';

import { CaptionRefused, lintCaption } from '@/lib/insta/captions/captions';
import { allowedPrinted, compose, composeMessage, ComposeRefused } from '@/lib/insta/compose';
import { assertRenderable, RenderRefused, renderJpeg } from '@/lib/insta/render/render';
import { MAX_CAPTION, MAX_HASHTAGS } from '@/lib/insta/contract';

import { BUCKET, loadPhoto } from './data';

import type { SlideSpec } from '@/lib/insta/compose';
import type { InstaPostRow } from '@/lib/insta/rows';
import type { PhotoInput } from '@/lib/insta/render/types';
import type { Db } from '@/lib/insta/store';

/** The leftover digit tokens of a caption once every allowed string is removed: what the lint calls a number no helper printed. */
export function leftoverNumbers(text: string, allowed: readonly string[]): string[] {
  let rest = text;
  for (const a of [...allowed].sort((x, y) => y.length - x.length)) rest = rest.split(a).join(' ');
  return rest.match(/\S*\d\S*/g) ?? [];
}

export function captionMessage(e: CaptionRefused, text = '', allowed: readonly string[] = []): string {
  switch (e.code) {
    case 'caption_too_long': return `Légende trop longue : ${MAX_CAPTION} caractères au maximum.`;
    case 'caption_hashtags': return `Trop de hashtags : ${MAX_HASHTAGS} au maximum.`;
    case 'caption_mention': return 'Pas de @ dans une légende (une mention notifie des inconnus).';
    case 'caption_forbidden_text': return 'Pas de tiret long, de demi-cadratin, de points de suspension ni d\'emoji.';
    case 'caption_number': {
      const left = leftoverNumbers(text, allowed);
      return `Chiffre sans source : ${left.slice(0, 3).join(', ') || 'un nombre'}. Écrivez-le d'abord dans le titre ou le résumé (vos propres mots), ou retirez-le.`;
    }
  }
}

/** Lints a caption the way the panel needs it: the rules of lane B plus the credit line a photo carries. Returns a French sentence, or null. */
export function captionProblem(post: Pick<InstaPostRow, 'post_type' | 'format' | 'payload' | 'template' | 'color'>, text: string): string | null {
  const allowed = allowedPrinted(post);
  try {
    lintCaption(text, allowed);
  } catch (e) {
    if (e instanceof CaptionRefused) return captionMessage(e, text, allowed);
    throw e;
  }
  const image = (post.payload as { image?: { creditLine?: string } | null; photo?: { creditLine?: string } | null }) ;
  const credit = image.image?.creditLine ?? image.photo?.creditLine ?? '';
  if (credit !== '' && !text.includes(credit)) return `La légende doit contenir la ligne de crédit de la photo : « ${credit} ».`;
  return null;
}

/** The credit line goes just before the hashtag paragraph, or at the end. */
export function withCreditLine(caption: string, line: string): string {
  if (line === '' || caption.includes(line)) return caption;
  const paras = caption.split('\n\n');
  const last = paras[paras.length - 1] ?? '';
  if (paras.length > 1 && /^#\w/.test(last.trim())) return [...paras.slice(0, -1), line, last].join('\n\n');
  return caption.trim() === '' ? line : `${caption.trimEnd()}\n\n${line}`;
}

export function withoutCreditLine(caption: string, line: string): string {
  if (line === '') return caption;
  return caption.split(line).join('').replace(/\n{3,}/g, '\n\n').replace(/[ \t]+\n/g, '\n');
}

export interface Readiness {
  readonly problems: string[];
  readonly slides: readonly SlideSpec[];
  readonly photo: PhotoInput | null;
}

/** The publish mode a post should have: the debate and an article without an uploaded image go out from the app by hand; everything else through the API. */
export function modeFor(post: Pick<InstaPostRow, 'post_type' | 'payload' | 'publish_mode'>): 'api' | 'manual' {
  if (post.post_type === 'debate') return 'manual';
  if (post.post_type === 'article' || post.post_type === 'explainer') {
    const img = (post.payload as { image?: unknown }).image;
    return img ? post.publish_mode : 'manual';
  }
  return post.publish_mode;
}

/** Everything that must hold before a post is approved or published now. */
export async function checkReady(db: Db, post: InstaPostRow, reviewed: boolean): Promise<Readiness> {
  const problems: string[] = [];
  const mode = modeFor(post);
  if (mode !== post.publish_mode) problems.push(post.post_type === 'debate' ? 'Un débat se poste toujours à la main.' : 'Sans image téléversée, un article se poste à la main (export Canva).');
  const { photo, problem } = await loadPhoto(db, post);
  if (problem) problems.push(problem);
  let slides: readonly SlideSpec[] = [];
  try {
    slides = compose(post, { mode: mode === 'api' ? 'kit' : 'canva', photo }).slides;
    for (const s of slides) assertRenderable(s.spec);
  } catch (e) {
    if (e instanceof ComposeRefused) problems.push(composeMessage(e));
    else if (e instanceof RenderRefused) problems.push(`Rendu refusé : ${e.message}`);
    else throw e;
  }
  if (post.caption.trim() === '') problems.push('La légende est vide.');
  else {
    const c = captionProblem(post, post.caption);
    if (c) problems.push(c);
  }
  if (post.hashtags.length > MAX_HASHTAGS) problems.push(`Trop de hashtags : ${MAX_HASHTAGS} au maximum.`);
  const drafted = (post.payload as { draftedBy?: string }).draftedBy;
  if (drafted === 'ai' && !reviewed) problems.push('Cochez « J\'ai relu le titre et le résumé » : un brouillon IA n\'est jamais publié sans relecture.');
  return { problems, slides, photo };
}

/** Renders every slide to JPEG and stores it in the private bucket. Returns the `media` column. The path carries the hash, so a second run is idempotent. */
export async function storeMedia(db: Db, post: InstaPostRow, slides: readonly SlideSpec[]): Promise<InstaPostRow['media']> {
  const media: InstaPostRow['media'] = [];
  for (let n = 0; n < slides.length; n += 1) {
    const bytes = await renderJpeg(slides[n]!.spec);
    const sha = createHash('sha256').update(bytes).digest('hex');
    const path = `m/${post.id}/${String(n + 1).padStart(2, '0')}-${sha.slice(0, 10)}.jpg`;
    const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
    if (error) throw new Error('media upload failed');
    media.push({ path, sha256: sha, width: 1080, height: slides[n]!.spec.template === 'dle-story' || slides[n]!.spec.template === 'debate-story' ? 1920 : 1350, kind: 'jpeg' });
  }
  return media;
}
