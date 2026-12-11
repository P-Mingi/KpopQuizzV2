import { NextResponse } from 'next/server';

import { ADMIN_RESPONSE_HEADERS, adminNotFound, requireAdmin } from '@/lib/admin/guard';
import { compose, composeMessage, ComposeRefused } from '@/lib/insta/compose';
import { buildStoredKitFiles, canvaZip, hasStoredMedia, kitZip } from '@/lib/insta/compose/kit';
import { makeZip } from '@/lib/insta/compose/zip';
import { MediaProblem } from '@/lib/insta/publish/media';
import { mediaHost } from '@/lib/insta/publish/wire';
import { RenderRefused } from '@/lib/insta/render/render';
import { getPost } from '@/lib/insta/store';

import { loadPhoto } from '@/app/(site)/admin/insta/data';
import { instaEnabled } from '@/lib/insta/flags';
import { instaDb } from '@/lib/insta/store';

import type { NextRequest } from 'next/server';
import type { DebatePayload } from '@/lib/insta/contract';

// GET /api/admin/insta/p/<id>/zip?kind=kit|canva (INSTA-1 lane C). "Télécharger le kit": a JPEG per slide and caption.txt (the fallback for Instagram's own scheduler).
// "Exporter pour Canva": a PNG per slide, the image slot of the first card TRANSPARENT, and caption.txt. A debate Story also carries sticker.txt.
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const fail = (message: string, status: number): NextResponse => NextResponse.json({ error: message }, { status, headers: { ...ADMIN_RESPONSE_HEADERS } });

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse | Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  if (!instaEnabled()) return adminNotFound();
  const db = instaDb();
  const postId = Number((await ctx.params).id);
  if (!Number.isInteger(postId)) return adminNotFound();
  const kind = req.nextUrl.searchParams.get('kind') === 'canva' ? 'canva' : 'kit';
  const post = await getPost(db, postId);
  if (!post) return adminNotFound();
  try {
    // An approved post: the kit is the very files stored at approval (the ones Meta receives), hash checked.
    if (kind === 'kit' && hasStoredMedia(post)) {
      const sticker = post.post_type === 'debate' ? `${(post.payload as DebatePayload).stickerText.a} / ${(post.payload as DebatePayload).stickerText.b}` : null;
      const stored = await makeZip(await buildStoredKitFiles(mediaHost(db), post, sticker));
      return new Response(new Uint8Array(stored), { headers: { ...ADMIN_RESPONSE_HEADERS, 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="insta-${postId}-${kind}.zip"` } });
    }
    const { photo } = await loadPhoto(db, post);
    const slides = compose(post, { mode: kind === 'canva' ? 'canva' : 'kit', photo }).slides;
    const sticker = post.post_type === 'debate' ? `${(post.payload as DebatePayload).stickerText.a} / ${(post.payload as DebatePayload).stickerText.b}` : null;
    const input = { slides, caption: post.caption, sticker };
    const zip = kind === 'canva' ? await canvaZip(input) : await kitZip(input);
    return new Response(new Uint8Array(zip), {
      headers: { ...ADMIN_RESPONSE_HEADERS, 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="insta-${postId}-${kind}.zip"` },
    });
  } catch (e) {
    if (e instanceof MediaProblem) return fail('Les fichiers approuvés manquent ou ont changé : approuvez le post de nouveau.', 409);
    if (e instanceof ComposeRefused) return fail(composeMessage(e), 422);
    if (e instanceof RenderRefused) return fail(`Rendu refusé : ${e.message}`, 422);
    console.error('[insta zip] failed:', e instanceof Error ? e.message.slice(0, 200) : 'unknown');
    return fail('Le rendu a échoué.', 500);
  }
}
export const POST = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
