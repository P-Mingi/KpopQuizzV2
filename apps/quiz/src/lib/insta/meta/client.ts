// INSTA-1 lane D: the Meta client, "Instagram API with Instagram Login" (I3 section 3), host graph.instagram.com.
// Plain functions over an injected fetch: no network in tests, no import of the token (the caller passes `auth`, a function that returns the
// Authorization header value, taken from lib/insta/env.ts). The token travels ONLY in that header, never in a URL or a form field, so no URL
// in any log carries it. Every error message goes through redact().
//
// Write calls (container creation, media_publish) throw MetaWriteBlocked when the client was built with allowWrites: false, which is how a
// dry run, the kit mode and the pause stay out of Meta even if a caller forgets a check.
//
// The only endpoints used are media, media_publish, content_publishing_limit, insights, the container status and the account read (a source gate checks the rest).
import { redactText } from '../redact';

export type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
}>;

export interface MetaClientOptions {
  fetch: FetchLike;
  userId: string;
  /** Returns the Authorization header value, or null when there is no token. */
  auth: () => string | null;
  /** Values removed from every error text (the token, the account id). */
  secrets?: () => readonly string[];
  /** 'v23.0' for example. */
  version: string;
  allowWrites: boolean;
  baseUrl?: string;
  timeoutMs?: number;
}

/** A Meta (or network) failure, with Meta's codes. The message is already redacted. */
export class MetaError extends Error {
  constructor(message: string, readonly info: { httpStatus: number; code: number | null; subcode: number | null; transient: boolean; type: string | null }) {
    super(message);
    this.name = 'MetaError';
  }
}

export class MetaWriteBlocked extends Error {
  constructor(what: string) {
    super(`meta write blocked (${what}): this client is read-only`);
    this.name = 'MetaWriteBlocked';
  }
}

export type ContainerStatus = 'EXPIRED' | 'ERROR' | 'FINISHED' | 'IN_PROGRESS' | 'PUBLISHED';
const STATUSES: readonly string[] = ['EXPIRED', 'ERROR', 'FINISHED', 'IN_PROGRESS', 'PUBLISHED'];

export interface PublishingLimit {
  quotaUsage: number;
  quotaTotal: number;
}

export interface RecentMedia {
  id: string;
  caption: string | null;
  timestamp: string | null;
  permalink: string | null;
}

export interface AccountInfo {
  userId: string | null;
  username: string | null;
  accountType: string | null;
  followersCount: number | null;
  mediaCount: number | null;
}

export interface InsightValue {
  name: string;
  /** null when Meta returned an empty set: never 0. */
  value: number | null;
}

export interface MetaClient {
  /** A child image of a carousel. */
  createCarouselItem(imageUrl: string): Promise<string>;
  createCarouselParent(children: readonly string[], caption: string): Promise<string>;
  createImageContainer(imageUrl: string, caption: string): Promise<string>;
  createStoryContainer(imageUrl: string): Promise<string>;
  publish(creationId: string): Promise<string>;
  containerStatus(containerId: string): Promise<{ status: ContainerStatus | 'UNKNOWN'; raw: string | null }>;
  publishingLimit(): Promise<PublishingLimit>;
  permalink(mediaId: string): Promise<string | null>;
  recentMedia(limit?: number): Promise<RecentMedia[]>;
  account(): Promise<AccountInfo>;
  mediaInsights(mediaId: string, metrics: readonly string[]): Promise<InsightValue[]>;
  accountInsights(metrics: readonly string[]): Promise<InsightValue[]>;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

export function createMetaClient(o: MetaClientOptions): MetaClient {
  const base = (o.baseUrl ?? 'https://graph.instagram.com').replace(/\/+$/, '');
  const root = `${base}/${o.version}`;
  const timeoutMs = o.timeoutMs ?? 20_000;
  const secrets = (): readonly string[] => o.secrets?.() ?? [];
  const safe = (t: string): string => redactText(t, secrets()).slice(0, 300);

  async function call(method: 'GET' | 'POST', path: string, params: Record<string, string> = {}): Promise<Record<string, unknown>> {
    const header = o.auth();
    if (header === null) throw new MetaError('no token', { httpStatus: 0, code: null, subcode: null, transient: false, type: 'no_token' });
    const headers: Record<string, string> = { authorization: header };
    let url = `${root}/${path}`;
    let body: string | undefined;
    const usp = new URLSearchParams(params);
    if (method === 'GET') {
      if ([...usp.keys()].length > 0) url += `?${usp.toString()}`;
    } else {
      body = usp.toString();
      headers['content-type'] = 'application/x-www-form-urlencoded';
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      const init: Parameters<FetchLike>[1] = { method, headers, signal: ctl.signal };
      if (body !== undefined) init.body = body;
      res = await o.fetch(url, init);
    } catch (err) {
      throw new MetaError(safe(`network: ${err instanceof Error ? err.message : String(err)}`), { httpStatus: 0, code: null, subcode: null, transient: true, type: 'network' });
    } finally {
      clearTimeout(timer);
    }
    const text = await res.text().catch(() => '');
    let json: Record<string, unknown> = {};
    try {
      const parsed: unknown = text === '' ? {} : JSON.parse(text);
      if (parsed && typeof parsed === 'object') json = parsed as Record<string, unknown>;
    } catch {
      if (res.ok) throw new MetaError('meta answered something that is not JSON', { httpStatus: res.status, code: null, subcode: null, transient: true, type: 'bad_json' });
    }
    const e = json.error as Record<string, unknown> | undefined;
    if (!res.ok || e) {
      const code = num(e?.code);
      const subcode = num(e?.error_subcode);
      const transient = e?.is_transient === true || res.status >= 500 || res.status === 429 || code === 1 || code === 2 || code === 4 || code === 17 || code === 341;
      throw new MetaError(safe(`meta ${res.status}${code !== null ? ` code ${code}` : ''}${subcode !== null ? `/${subcode}` : ''}: ${str(e?.message) ?? 'error'}`), {
        httpStatus: res.status, code, subcode, transient, type: str(e?.type),
      });
    }
    return json;
  }

  const writeCall = (what: string, path: string, params: Record<string, string>): Promise<Record<string, unknown>> => {
    if (!o.allowWrites) return Promise.reject(new MetaWriteBlocked(what));
    return call('POST', path, params);
  };
  const needId = (j: Record<string, unknown>, what: string): string => {
    const id = str(j.id);
    if (id === null) throw new MetaError(`meta answered no id for ${what}`, { httpStatus: 200, code: null, subcode: null, transient: false, type: 'no_id' });
    return id;
  };
  const mediaPath = `${o.userId}/media`;

  return {
    async createCarouselItem(imageUrl) {
      return needId(await writeCall('carousel item', mediaPath, { image_url: imageUrl, is_carousel_item: 'true' }), 'carousel item');
    },
    async createCarouselParent(children, caption) {
      return needId(await writeCall('carousel', mediaPath, { media_type: 'CAROUSEL', children: children.join(','), caption }), 'carousel');
    },
    async createImageContainer(imageUrl, caption) {
      return needId(await writeCall('image', mediaPath, { image_url: imageUrl, caption }), 'image');
    },
    async createStoryContainer(imageUrl) {
      return needId(await writeCall('story', mediaPath, { media_type: 'STORIES', image_url: imageUrl }), 'story');
    },
    async publish(creationId) {
      return needId(await writeCall('media_publish', `${o.userId}/media_publish`, { creation_id: creationId }), 'media_publish');
    },
    async containerStatus(containerId) {
      const j = await call('GET', containerId, { fields: 'status_code' });
      const raw = str(j.status_code);
      return { status: raw !== null && STATUSES.includes(raw) ? (raw as ContainerStatus) : 'UNKNOWN', raw };
    },
    async publishingLimit() {
      const j = await call('GET', `${o.userId}/content_publishing_limit`, { fields: 'quota_usage,config' });
      const row = (Array.isArray(j.data) ? j.data[0] : j.data) as Record<string, unknown> | undefined;
      const usage = num(row?.quota_usage);
      const total = num((row?.config as Record<string, unknown> | undefined)?.quota_total);
      if (usage === null || total === null) throw new MetaError('meta answered no publishing quota', { httpStatus: 200, code: null, subcode: null, transient: true, type: 'no_quota' });
      return { quotaUsage: usage, quotaTotal: total };
    },
    async permalink(mediaId) {
      return str((await call('GET', mediaId, { fields: 'permalink' })).permalink);
    },
    async recentMedia(limit = 10) {
      const j = await call('GET', `${o.userId}/media`, { fields: 'id,caption,timestamp,permalink', limit: String(Math.min(Math.max(limit, 1), 25)) });
      return (Array.isArray(j.data) ? (j.data as Record<string, unknown>[]) : []).map((m) => ({
        id: String(m.id ?? ''), caption: str(m.caption), timestamp: str(m.timestamp), permalink: str(m.permalink),
      })).filter((m) => m.id !== '');
    },
    async account() {
      const j = await call('GET', 'me', { fields: 'user_id,username,account_type,followers_count,media_count' });
      return { userId: str(j.user_id) ?? str(j.id), username: str(j.username), accountType: str(j.account_type), followersCount: num(j.followers_count), mediaCount: num(j.media_count) };
    },
    async mediaInsights(mediaId, metrics) {
      const j = await call('GET', `${mediaId}/insights`, { metric: metrics.join(',') });
      return insightList(j);
    },
    async accountInsights(metrics) {
      const j = await call('GET', `${o.userId}/insights`, { metric: metrics.join(','), period: 'day', metric_type: 'total_value' });
      return insightList(j);
    },
  };
}

function insightList(j: Record<string, unknown>): InsightValue[] {
  const data = Array.isArray(j.data) ? (j.data as Record<string, unknown>[]) : [];
  return data.map((m) => {
    const name = String(m.name ?? '');
    const tv = m.total_value as Record<string, unknown> | undefined;
    const values = Array.isArray(m.values) ? (m.values as Record<string, unknown>[]) : [];
    return { name, value: num(tv?.value) ?? num(values[0]?.value) };
  }).filter((m) => m.name !== '');
}

/** The real fetch, as the crons pass it in. */
export const realFetch: FetchLike = (url, init) => fetch(url, init as RequestInit);
