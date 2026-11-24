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
import type { CmGifBlockRow, CmGifMediaRow } from '../contract.types';

export interface GifAdminReader {
  blocks(): Promise<CmGifBlockRow[]>;
  media(provider: string, gifId: string): Promise<Pick<CmGifMediaRow, 'title' | 'tags' | 'still_url' | 'w' | 'h'> | null>;
  creatorHandle(id: string): Promise<string | null>;
}

let reader: GifAdminReader | null = null;
export function useGifAdminReader(r: GifAdminReader | null): void {
  reader = r;
}

async function defaultReader(): Promise<GifAdminReader> {
  const { createServiceRoleClient } = await import('@/lib/supabase/server');
  const db = createServiceRoleClient();
  return {
    async blocks() {
      const { data } = await db.from('cm_gif_blocks').select('*').order('created_at', { ascending: false }).limit(500);
      return (data ?? []) as CmGifBlockRow[];
    },
    async media(provider, gifId) {
      const { data } = await db.from('cm_gif_media').select('title, tags, still_url, w, h').eq('provider', provider).eq('gif_id', gifId).maybeSingle();
      return (data as Pick<CmGifMediaRow, 'title' | 'tags' | 'still_url' | 'w' | 'h'> | null) ?? null;
    },
    async creatorHandle(id) {
      const { data } = await db.from('profiles').select('handle').eq('id', id).maybeSingle();
      return (data as { handle?: string } | null)?.handle ?? null;
    },
  };
}
const rd = async (): Promise<GifAdminReader> => reader ?? (await defaultReader());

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
      const r = await rd();
      const rows = await r.blocks();
      const gifs = await Promise.all(
        rows
          .filter((b) => b.kind === 'gif' && b.lifted_at === null)
          .map(async (b) => {
            const m = b.provider && b.gif_id ? await r.media(b.provider, b.gif_id) : null;
            return {
              id: b.id, provider: b.provider, gif_id: b.gif_id, alt: m?.title ?? null, rule: b.rule, reason: b.reason, at: b.created_at, places_removed: b.places_removed,
              blocked_by: await r.creatorHandle(b.created_by), has_still: !!m?.still_url,
            };
          }),
      );
      const terms = await Promise.all(rows.filter((b) => b.kind === 'term' && b.lifted_at === null).map(async (b) => ({ id: b.id, term: b.term, at: b.created_at, added_by: await r.creatorHandle(b.created_by) })));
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
export async function adminGifStill(id: string): Promise<NextResponse> {
  try {
    if (!gifsOn()) return json({ error: 'flag_off' }, 404);
    const r = await rd();
    const bid = Number(id);
    const block = (await r.blocks()).find((b) => b.id === bid && b.kind === 'gif');
    if (!block?.provider || !block.gif_id) return notFound();
    const m = await r.media(block.provider, block.gif_id);
    if (!m?.still_url) return notFound();
    let u: URL;
    try {
      u = new URL(m.still_url);
    } catch {
      return notFound();
    }
    if (u.protocol !== 'https:' || /^[\d.]+$/.test(u.hostname) || u.hostname.includes(':')) return notFound();
    // No cookie, no referer, no forwarded address: the provider learns nothing about the owner.
    const res = await fetch(u, { headers: {}, redirect: 'error', signal: AbortSignal.timeout(5000) });
    if (!res.ok || !res.body) return notFound();
    const type = res.headers.get('content-type') ?? 'image/webp';
    if (!/^image\//.test(type)) return notFound();
    return new NextResponse(res.body, { status: 200, headers: { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
  } catch {
    return notFound();
  }
}
