// COMMUNITY-1 lane B, GIFs (plan 17.2, 17.4): the KLIPY adapter. The key lives in the URL path of the provider call, so it
// is read here and nowhere else (`KLIPY_API_KEY`, server only), never logged, never in a response, never in an error text.
//
// The KLIPY docs pages did not render when the plan was written (17.2), so the response parsing is tolerant: it reads the
// `file.{hd,md,sm,xs}.{gif,webp,jpg,mp4,webm}` family of renditions and drops any item it cannot understand. K-G1 and K-G2
// (the owner's account and the written answers) decide the rest; the fixture provider covers the build until then.

import { ProviderError } from '../provider';
import { CUSTOMER_ID, PROVIDER_TIMEOUT_MS } from '../config';

import type { GifAdapter, ProviderGif, ProviderPage, ProviderQuery } from '../provider';
import type { SiteId } from '../../types';

/** The hosts KLIPY serves media from (17.6 step 3). A constant: a row with another host is refused. */
export const KLIPY_MEDIA_HOSTS: readonly string[] = ['static.klipy.com', 'media.klipy.com', 'cdn.klipy.com', 'static.klipy.co', 'media.klipy.co'];
export const KLIPY_API_BASE = 'https://api.klipy.com/api/v1';

type Fetch = typeof fetch;

/** 17.6 and 5 of cm_gif_media: https, host in the list, not an IP literal, no credentials, no non-default port. */
export function mediaUrlAllowed(raw: string, hosts: readonly string[]): boolean {
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  const host = u.hostname.toLowerCase();
  if (/^[0-9.]+$/.test(host) || host.includes(':') || host.startsWith('[')) return false;
  return hosts.some((h) => host === h);
}

interface RawFile { url?: unknown; width?: unknown; height?: unknown; size?: unknown }
type RawSet = Partial<Record<'gif' | 'webp' | 'jpg' | 'png' | 'mp4' | 'webm', RawFile>>;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

/** One raw KLIPY item to ours, or null when it lacks what a tile needs. */
export function normaliseKlipy(raw: unknown, hosts: readonly string[] = KLIPY_MEDIA_HOSTS): ProviderGif | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' || typeof r.id === 'number' ? String(r.slug ?? r.id) : null;
  if (!id || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  const file = (r.file ?? r.files) as Record<string, RawSet | undefined> | undefined;
  if (!file || typeof file !== 'object') return null;
  const pick = (sizes: string[], kinds: Array<keyof RawSet>): RawFile | null => {
    for (const s of sizes) for (const k of kinds) { const f = file[s]?.[k]; if (f && str(f.url)) return f; }
    return null;
  };
  const loop = pick(['md', 'hd', 'sm'], ['mp4']);
  const webm = pick(['md', 'hd', 'sm'], ['webm']);
  const thumbLoop = pick(['xs', 'sm', 'md'], ['mp4']) ?? loop;
  const still = pick(['md', 'sm', 'hd'], ['webp', 'jpg', 'png']);
  const thumb = pick(['sm', 'xs', 'md'], ['webp', 'jpg', 'png']) ?? still;
  if (!loop || !still || !thumb || !thumbLoop) return null;
  const w = num(loop.width) ?? num(still.width);
  const h = num(loop.height) ?? num(still.height);
  if (!w || !h) return null;
  const urls = [thumb, thumbLoop, still, loop, ...(webm ? [webm] : [])].map((f) => String(f.url));
  if (!urls.every((u) => mediaUrlAllowed(u, hosts))) return null;
  const tags = Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === 'string').slice(0, 20) : [];
  return {
    id, title: String(r.title ?? ''), tags, rating: typeof r.rating === 'string' ? r.rating.toLowerCase() : null,
    w: Math.round(w), h: Math.round(h), thumb_url: String(thumb.url), thumb_loop_url: String(thumbLoop.url), still_url: String(still.url),
    loop_url: String(loop.url), webm_url: webm ? String(webm.url) : null, loop_bytes: num(loop.size),
  };
}

export interface KlipyOptions { key: string; fetch?: Fetch; base?: string; hosts?: readonly string[] }

export function klipyAdapter(opts: KlipyOptions): GifAdapter {
  const doFetch = opts.fetch ?? fetch;
  const base = opts.base ?? KLIPY_API_BASE;
  const hosts = opts.hosts ?? KLIPY_MEDIA_HOSTS;

  async function call(path: string, params: Record<string, string>, site: SiteId): Promise<unknown> {
    const qs = new URLSearchParams({ ...params, customer_id: CUSTOMER_ID[site] });
    const url = `${base}/${encodeURIComponent(opts.key)}${path}?${qs.toString()}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        // Nothing of the viewer: no cookie, no forwarded address, no referer, a fixed agent.
        const res = await doFetch(url, { headers: { accept: 'application/json', 'user-agent': 'BunnyverseGifs/1' }, signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS), cache: 'no-store' });
        if (res.status >= 500 && attempt === 0) continue;
        if (!res.ok) throw new ProviderError('upstream', `provider answered ${res.status}`);
        return await res.json();
      } catch (e) {
        if (e instanceof ProviderError) throw e;
        const name = (e as { name?: string } | null)?.name;
        if (attempt === 0 && name !== 'TimeoutError' && name !== 'AbortError') continue;
        throw new ProviderError(name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'upstream', 'provider call failed');
      }
    }
    throw new ProviderError('upstream', 'provider call failed');
  }

  const toPage = (body: unknown): ProviderPage => {
    const b = body as { data?: { data?: unknown[]; has_next?: unknown; current_page?: unknown } } | null;
    const list = b?.data?.data;
    if (!Array.isArray(list)) throw new ProviderError('shape', 'unexpected provider answer');
    const items = list.map((x) => normaliseKlipy(x, hosts)).filter((x): x is ProviderGif => x !== null);
    const page = num(b?.data?.current_page) ?? 1;
    return { items, next: b?.data?.has_next === true ? String(page + 1) : null };
  };
  const common = (o: ProviderQuery): Record<string, string> => ({ page: o.cursor ?? '1', per_page: String(o.perPage), locale: o.locale, rating: o.rating });

  return {
    id: 'klipy',
    mediaHosts: hosts,
    async search(q, o) { return toPage(await call('/gifs/search', { ...common(o), q }, o.site)); },
    async trending(o) { return toPage(await call('/gifs/trending', common(o), o.site)); },
    async byId(id, site) {
      const body = await call('/gifs/items', { ids: id }, site);
      const first = ((body as { data?: { data?: unknown[] } } | null)?.data?.data ?? [])[0];
      return first ? normaliseKlipy(first, hosts) : null;
    },
    async report() { /* the report endpoint is asked about in K-G2; nothing is sent until it is known */ },
  };
}
