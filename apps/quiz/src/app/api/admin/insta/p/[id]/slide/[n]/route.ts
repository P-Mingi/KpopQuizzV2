import { NextResponse } from 'next/server';

import { ADMIN_RESPONSE_HEADERS, adminNotFound, requireAdmin } from '@/lib/admin/guard';
import { compose, composeMessage, ComposeRefused } from '@/lib/insta/compose';
import { renderCanvaPng, renderJpeg, renderPng, RenderRefused } from '@/lib/insta/render/render';
import { SLOT_HOLES } from '@/lib/insta/render/slots';
import { getPost } from '@/lib/insta/store';

import { loadPhoto } from '@/app/(site)/admin/insta/data';
import { instaEnabled } from '@/lib/insta/flags';
import { instaDb } from '@/lib/insta/store';

import type { NextRequest } from 'next/server';

// GET /api/admin/insta/p/<id>/slide/<n>?mode=preview|kit|canva (INSTA-1 lane C). One slide of a post, drawn by lane B's renderer from the stored payload.
//   preview (default): PNG, the image slot shows the photo, or the dashed placeholder
//   kit:               JPEG for the native scheduler (needs the photo of the slot when the card has one)
//   canva:             PNG with the image slot TRANSPARENT
// Admin only, flag on, same 404 for every refusal. A refusal of the renderer is a 422 with one French sentence.
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const fail = (message: string, status: number): NextResponse => NextResponse.json({ error: message }, { status, headers: { ...ADMIN_RESPONSE_HEADERS } });

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string; n: string }> }): Promise<NextResponse | Response> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  if (!instaEnabled()) return adminNotFound();
  const db = instaDb();
  const { id, n } = await ctx.params;
  const postId = Number(id);
  const index = Number(n) - 1;
  if (!Number.isInteger(postId) || !Number.isInteger(index) || index < 0) return adminNotFound();
  const mode = req.nextUrl.searchParams.get('mode') === 'kit' ? 'kit' : req.nextUrl.searchParams.get('mode') === 'canva' ? 'canva' : 'preview';

  const post = await getPost(db, postId);
  if (!post) return adminNotFound();
  try {
    const { photo } = await loadPhoto(db, post);
    const slides = compose(post, { mode, photo }).slides;
    const slide = slides[index];
    if (!slide) return adminNotFound();
    const spec = slide.spec;
    const bytes = mode === 'kit' ? await renderJpeg(spec) : mode === 'canva' && SLOT_HOLES[spec.template] ? await renderCanvaPng(spec) : await renderPng(spec);
    const ext = mode === 'kit' ? 'jpg' : 'png';
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...ADMIN_RESPONSE_HEADERS,
        'Content-Type': mode === 'kit' ? 'image/jpeg' : 'image/png',
        ...(req.nextUrl.searchParams.get('download') === '1' ? { 'Content-Disposition': `attachment; filename="post-${postId}-slide-${index + 1}.${ext}"` } : {}),
      },
    });
  } catch (e) {
    if (e instanceof ComposeRefused) return fail(composeMessage(e), 422);
    if (e instanceof RenderRefused) return fail(`Rendu refusé : ${e.message}`, 422);
    console.error('[insta slide] failed:', e instanceof Error ? e.message.slice(0, 200) : 'unknown');
    return fail('Le rendu a échoué.', 500);
  }
}
export const POST = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
