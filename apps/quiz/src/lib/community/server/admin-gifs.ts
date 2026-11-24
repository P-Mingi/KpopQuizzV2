// The GIFs tab of the owner console (plan 17.8): blocked GIFs and blocked search words, unblock, and the owner's view of a blocked still.
// `/api/admin/community/gifs` (GET list, POST add a word, DELETE unblock a GIF or lift a word) and `/gifs/[id]/still`. The route files run
// `requireAdmin('api')` first. The list is read from the two tables with the service role (no RPC returns the rows: request to lane A),
// through a port a test replaces. Flag NET_COMMUNITY_GIFS needed.

import { NextResponse } from 'next/server';

import { gifsOn } from '../flags';
import { filterGifQuery } from '../filters';
import { loadFilterData, loadSpaceNames } from '../filters/load';

import { cmService } from './rpc';
import { fail, json, notFound, sameSiteOrigin } from './route-kit';
import { bool, int, obj, opt, str } from './shape';

import type { NextRequest } from 'next/server';

/** The types of a still the owner may see (F14): never SVG. */
const STILL_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png']);

const addWord = obj({ term: str(1, 50) });
const lift = obj({ block: opt(int(1)), term: opt(str(1, 50)), on: opt(bool) });
const testBody = obj({ q: str(1, 50), space: opt(int(1)) });

/** GET, POST, DELETE `/api/admin/community/gifs` (after the admin gate). */
export async function adminGifs(method: string, req: NextRequest, actor: string): Promise<NextResponse> {
  try {
    if (!gifsOn()) return json({ error: 'flag_off' }, 404);
    if (method !== 'GET' && !sameSiteOrigin(req)) return json({ error: 'bad_origin' }, 403);
    const svc = cmService();
    if (method === 'GET') {
      // D3: `cm_gif_block_list` returns the active blocks and words with title, still and creator.
      const { blocks } = await svc.call('cm_gif_block_list', { p_actor: actor });
      const gifs = blocks
        .filter((b) => b.kind === 'gif')
        .map((b) => ({ id: b.id, provider: b.provider, gif_id: b.gif_id, alt: b.title, rule: b.rule, reason: b.reason, at: b.created_at, places_removed: b.places_removed, blocked_by: b.created_by?.handle ?? null, has_still: !!b.still_url }));
      const terms = blocks.filter((b) => b.kind === 'term').map((b) => ({ id: b.id, term: b.term, at: b.created_at, added_by: b.created_by?.handle ?? null }));
      return json({ gifs, terms, blocklist: await svc.call('cm_gif_blocklist', {}) });
    }
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return json({ error: 'bad_shape' }, 400);
    }
    if (method === 'POST') {
      const t = obj({ test: opt(bool), q: opt(str(1, 50)), term: opt(str(1, 50)), space: opt(int(1)) })(raw);
      if (!t) return json({ error: 'bad_shape' }, 400);
      if (t.test) {
        // "Test a GIF search": the engine of the search route, nothing saved.
        const x = testBody({ q: t.q, ...(t.space ? { space: t.space } : {}) });
        if (!x) return json({ error: 'bad_shape' }, 400);
        const data = await loadFilterData();
        const names = await loadSpaceNames({ site_id: 'kpop', kind: 'lounge', group_id: null });
        const blocked = (await svc.call('cm_gif_blocklist', {})).terms;
        const res = filterGifQuery(x.q, { site: 'kpop', terms: data.terms, names: names.names, titles: names.titles, blockedWords: blocked });
        return json({ result: { verdict: res.verdict, category: res.category, rule: res.rule, care: res.care, message: res.message } });
      }
      const x = addWord({ term: t.term });
      if (!x) return json({ error: 'bad_shape' }, 400);
      return json(await svc.call('cm_gif_term_upsert', { p_actor: actor, p_term: x.term, p_on: true }));
    }
    if (method === 'DELETE') {
      const x = lift(raw);
      if (!x || (x.block === undefined && x.term === undefined)) return json({ error: 'bad_shape' }, 400);
      if (x.block !== undefined) return json(await svc.call('cm_gif_unblock', { p_actor: actor, p_block: x.block }));
      return json(await svc.call('cm_gif_term_upsert', { p_actor: actor, p_term: x.term!, p_on: false }));
    }
    return notFound();
  } catch (e) {
    return fail(e);
  }
}

/** GET `/api/admin/community/gifs/[id]/still`: the still of a blocked GIF (by block id), so a wrong block can be judged. No cache. */
export async function adminGifStill(id: string, actor: string): Promise<NextResponse> {
  try {
    if (!gifsOn()) return json({ error: 'flag_off' }, 404);
    const bid = Number(id);
    const block = (await cmService().call('cm_gif_block_list', { p_actor: actor })).blocks.find((b) => b.id === bid && b.kind === 'gif');
    if (!block?.still_url) return notFound();
    let u: URL;
    try {
      u = new URL(block.still_url);
    } catch {
      return notFound();
    }
    if (u.protocol !== 'https:' || /^[\d.]+$/.test(u.hostname) || u.hostname.includes(':')) return notFound();
    // No cookie, no referer, no forwarded address: the provider learns nothing about the owner.
    const res = await fetch(u, { headers: {}, redirect: 'error', signal: AbortSignal.timeout(5000) });
    if (!res.ok || !res.body) return notFound();
    // F14: webp, jpeg and png only (never SVG), nosniff, and the sandbox CSP of the media route.
    const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (!STILL_TYPES.has(type)) return notFound();
    return new NextResponse(res.body, { status: 200, headers: { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
  } catch {
    return notFound();
  }
}
