// COMMUNITY-1 lane B, GIFs (plan 17.4): search and trending, the steps after the route has checked flag, Origin, body and user.
//
//   gate (cm_gif_gate) -> rate (cm_rate_take) -> query filter (search) -> cached provider call -> result filter
//   -> blocklist (after the cache) -> upsert into cm_gif_media -> GifItem[]
//
// Search words are never stored or logged. The provider key is inside the adapter and nowhere else.

import { filterGifMeta, filterGifQuery } from '../filters';
import { CmError } from '../types';
import { cleanAlt } from './alt';
import { BLOCKLIST_TTL_MS, GIF_RESULT_TTL_S, LOOP_MAX_BYTES, MIN_BEFORE_NEXT, PER_PAGE, mediaPath } from './config';
import { ProviderError } from './provider';
import { GIF } from '../limits';

import type { CmClient, GifItem, GifListResponse, Id, Uuid } from '../contract.types';
import type { FilterResult, GifFilterContext } from '../filters';
import type { SiteId } from '../types';
import type { GifAdapter, ProviderGif, ProviderPage } from './provider';

interface Entry { at: number; page: ProviderPage }

/** A small TTL cache of filtered provider pages (per function instance; 17.4 step 5 names unstable_cache, see GAPS). */
export class GifPageCache {
  private m = new Map<string, Entry>();
  constructor(private readonly max = 400) {}
  get(key: string, ttlMs: number, now: number): ProviderPage | null {
    const e = this.m.get(key);
    if (!e) return null;
    if (now - e.at > ttlMs) { this.m.delete(key); return null; }
    return e.page;
  }
  set(key: string, page: ProviderPage, now: number): void {
    if (this.m.size >= this.max) { const first = this.m.keys().next().value; if (first !== undefined) this.m.delete(first); }
    this.m.set(key, { at: now, page });
  }
  clear(): void { this.m.clear(); }
}

export interface GifServiceDeps {
  adapter: GifAdapter;
  site: SiteId;
  /** The service-role client. */
  svc: CmClient;
  /** The filter context of the space (names, titles, terms). */
  filterCtx(space: Id): Promise<GifFilterContext>;
  now(): number;
  cache: GifPageCache;
  /** Writes one `cm_filter_hits` row (no text). Never throws. */
  hit(actor: Uuid, category: string, channel: 'gif_search' | 'gif_meta', space: Id): Promise<void>;
}

let blocklist: { at: number; ids: Set<string>; terms: string[] } | null = null;
export function resetBlocklistCache(): void { blocklist = null; }

async function currentBlocklist(d: GifServiceDeps): Promise<{ ids: Set<string>; terms: string[] }> {
  if (blocklist && d.now() - blocklist.at < BLOCKLIST_TTL_MS) return blocklist;
  const r = await d.svc.call('cm_gif_blocklist', {});
  blocklist = { at: d.now(), ids: new Set(r.ids), terms: r.terms };
  return blocklist;
}

const norm = (q: string): string => q.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** 17.4 steps 2 and 3: the gate, then the rate buckets. */
export async function gateAndRate(d: GifServiceDeps, actor: Uuid, space: Id, kind: 'search' | 'trending'): Promise<void> {
  const gate = await d.svc.call('cm_gif_gate', { p_actor: actor, p_space: space });
  if (gate.gate !== 'ok') throw new CmError('gif_locked', { reason: gate.gate });
  const b = GIF.buckets;
  // `cm_rate_take` answers the seconds to wait (0 = taken): over the limit is `429 rate_limited` with `retry_after`.
  const take = async (bucket: 'gif_search' | 'gif_search_day' | 'gif_trending', w: { seconds: number; max: number }): Promise<void> => {
    const r = await d.svc.call('cm_rate_take', { p_actor: actor, p_bucket: bucket, p_window_s: w.seconds, p_max: w.max });
    if (r.retry_after > 0) throw new CmError('rate_limited', { retry_after: r.retry_after, limit: w.max });
  };
  if (kind === 'search') { await take('gif_search', b.search); await take('gif_search_day', b.searchDay); } else await take('gif_trending', b.trending);
}

/** The result filter of step 7: drop what the meta filter, the rating or the size refuses. */
export function keepItem(g: ProviderGif, ctx: GifFilterContext): { keep: boolean; result: FilterResult } {
  const result = filterGifMeta({ title: g.title, tags: g.tags, alt: cleanAlt(g.title) }, ctx);
  if (result.verdict !== 'pass') return { keep: false, result };
  if (g.rating && g.rating !== 'g') return { keep: false, result };
  if (g.loop_bytes !== null && g.loop_bytes > LOOP_MAX_BYTES) return { keep: false, result };
  return { keep: true, result };
}

async function filtered(page: ProviderPage, ctx: GifFilterContext): Promise<ProviderPage> {
  return { items: page.items.filter((g) => keepItem(g, ctx).keep), next: page.next };
}

function toItem(provider: GifAdapter['id'], g: ProviderGif): GifItem {
  return { p: provider, id: g.id, w: g.w, h: g.h, alt: cleanAlt(g.title), thumb: mediaPath(provider, g.id, 'thumb'), thumbLoop: mediaPath(provider, g.id, 'thumb-loop') };
}

async function upsert(d: GifServiceDeps, items: readonly ProviderGif[]): Promise<void> {
  if (items.length === 0) return;
  const at = new Date(d.now()).toISOString();
  await d.svc.call('cm_gif_media_upsert', {
    p_rows: items.slice(0, 50).map((g) => ({
      provider: d.adapter.id, gif_id: g.id, title: g.title.slice(0, 200), tags: g.tags.slice(0, 20), rating: g.rating, w: g.w, h: g.h,
      thumb_url: g.thumb_url, thumb_loop_url: g.thumb_loop_url, still_url: g.still_url, loop_url: g.loop_url, webm_url: g.webm_url, resolved_at: at,
    })),
  });
}

async function run(d: GifServiceDeps, space: Id, kind: 'search' | 'trending', q: string, cursor: string | undefined): Promise<GifListResponse> {
  const ctx = await d.filterCtx(space);
  const key = `gif:${d.adapter.id}:${d.site}:${kind}:en:g:${norm(q)}:${cursor ?? ''}`;
  const ttl = (kind === 'search' ? GIF_RESULT_TTL_S.search : GIF_RESULT_TTL_S.trending) * 1000;
  let page = d.cache.get(key, ttl, d.now());
  if (!page) {
    const o = { site: d.site, locale: 'en', rating: 'g', perPage: PER_PAGE, cursor } as const;
    let raw: ProviderPage;
    try {
      raw = kind === 'search' ? await d.adapter.search(q, o) : await d.adapter.trending(o);
      page = await filtered(raw, ctx);
      if (page.items.length < MIN_BEFORE_NEXT && raw.next) {
        const more = kind === 'search' ? await d.adapter.search(q, { ...o, cursor: raw.next }) : await d.adapter.trending({ ...o, cursor: raw.next });
        const extra = await filtered(more, ctx);
        page = { items: [...page.items, ...extra.items], next: more.next };
      }
    } catch (e) {
      if (e instanceof ProviderError) throw new CmError('provider_error');
      throw e;
    }
    d.cache.set(key, page, d.now());
  }
  const bl = await currentBlocklist(d);
  const kept = page.items.filter((g) => !bl.ids.has(`${d.adapter.id}:${g.id}`));
  await upsert(d, kept);
  return { items: kept.map((g) => toItem(d.adapter.id, g)), next: page.next };
}

export interface SearchOutcome { ok: true; res: GifListResponse }

/** Steps 4 to 10 of a search. Throws CmError `term_blocked` (with `care`), `provider_error`, `rate_limited`, `gif_locked`. */
export async function searchGifs(d: GifServiceDeps, a: { actor: Uuid; space: Id; q: string; cursor?: string | undefined }): Promise<GifListResponse> {
  await gateAndRate(d, a.actor, a.space, 'search');
  const q = a.q.trim();
  const ctx = await d.filterCtx(a.space);
  const bl = await currentBlocklist(d);
  const verdict = filterGifQuery(q, { ...ctx, blockedWords: [...(ctx.blockedWords ?? []), ...bl.terms] });
  if (verdict.verdict !== 'pass') {
    // One cm_filter_hits row, no text. A care verdict shows the care line and flags nobody (a search is not content).
    if (verdict.category && !verdict.care) await d.hit(a.actor, verdict.category, 'gif_search', a.space);
    throw new CmError('term_blocked', verdict.care ? { care: true } : {});
  }
  return run(d, a.space, 'search', q, a.cursor);
}

export async function trendingGifs(d: GifServiceDeps, a: { actor: Uuid; space: Id; cursor?: string | undefined }): Promise<GifListResponse> {
  await gateAndRate(d, a.actor, a.space, 'trending');
  return run(d, a.space, 'trending', '', a.cursor);
}

/**
 * A write that carries a GIF re-reads the media row: older than 24 hours is re-resolved first (17.4, decision 18).
 * Missing row or a provider that no longer has it: `gif_invalid`.
 */
export async function ensureFreshMedia(d: Pick<GifServiceDeps, 'adapter' | 'svc' | 'now'> & { media: import('./media-store').MediaStore; site: SiteId }, provider: 'klipy' | 'fixture', id: string, force = false): Promise<void> {
  const row = await d.media.get(provider, id);
  if (!row || row.blocked) return; // the RPC answers gif_invalid or gif_blocked itself
  const fresh = d.now() - Date.parse(row.resolved_at) <= GIF.mediaFreshHours * 3600_000;
  if (fresh && !row.gone_at && !force) return;
  if (d.adapter.id !== provider) return;
  let g: ProviderGif | null = null;
  try { g = await d.adapter.byId(id, d.site); } catch { throw new CmError('gif_invalid'); }
  if (!g) { await d.media.markGone(provider, id, new Date(d.now()).toISOString()); throw new CmError('gif_invalid'); }
  await d.svc.call('cm_gif_media_upsert', { p_rows: [{
    provider, gif_id: id, title: g.title.slice(0, 200), tags: g.tags.slice(0, 20), rating: g.rating, w: g.w, h: g.h, thumb_url: g.thumb_url,
    thumb_loop_url: g.thumb_loop_url, still_url: g.still_url, loop_url: g.loop_url, webm_url: g.webm_url, resolved_at: new Date(d.now()).toISOString(),
  }] });
}
