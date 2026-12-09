// Test code only (INSTA-1 lane D): a fake Instagram, an in-memory insta database with the SQL defaults and the atomic claim, and invented rows.
// No network, no real database. Imported by the *.test.ts files of publish/, schedule/ and insights/.
import { fakeDb } from '../fake-db';

import type { InsightValue, MetaClient, RecentMedia, ContainerStatus } from '../meta/client';
import type { FakeDb } from '../fake-db';
import type { InstaPostRow, InstaSettingsRow, InstaSlotRow } from '../rows';
import { sha256Of } from './store-media';

import type { MediaHost } from './media';

export const FAKE_TOKEN = 'IGAAtest-token-0123456789-abcdef';
export const FAKE_USER = '17841400000000000';

export interface Clock { t: number; now(): Date; iso(): string }
export function makeClock(start = '2026-12-14T10:00:00.000Z'): Clock {
  const c = { t: Date.parse(start), now: () => new Date(c.t), iso: () => new Date(c.t).toISOString() };
  return c;
}

export const DEFAULT_SETTINGS: InstaSettingsRow = {
  id: 1, paused: false, paused_reason: null, dry_run: true, caps: { feed_per_day: 2, story_per_day: 5, min_gap_hours: 3 }, auto_types: {}, auto_from: null,
  birthday_template: 'bday-2', account: {}, quota: {}, token_set_on: null, token_ok: null, token_checked_at: null, updated_at: '2026-12-01T00:00:00.000Z', updated_by: null,
};

export interface TestDb extends FakeDb {
  clock: Clock;
  /** The private bucket of the test: seedPost stores the approved slides here, as the panel does at approval. */
  host: ReturnType<typeof fakeMediaHost>;
  /** Throws on the next write that moves a post to published (a crash between media_publish and the database write). */
  crashOnPublishedWrite: { armed: boolean };
}

const POST_DEFAULTS = (format: string, clock: Clock): Record<string, unknown> => ({
  site_id: 'kpop', status: 'draft', lane: format === 'story' ? 'story' : 'feed', template: null, color: null, payload: {}, numbers: {}, caption: '', hashtags: [], media: [],
  media_ready: false, publish_mode: 'api', asset_id: null, idea_id: null, slot_id: null, scheduled_at: null, rights: {}, options: {}, approved_by: null, approved_at: null,
  rejected_reason: null, claim_token: null, claimed_at: null, attempts: 0, next_attempt_at: null, last_error: null, ig_container_id: null, ig_child_ids: [], ig_media_id: null,
  ig_permalink: null, published_via: null, published_at: null, insights: {}, insights_at: null, created_by: null, created_at: clock.iso(), updated_at: clock.iso(),
});

export function testDb(tables: Record<string, Record<string, unknown>[]> = {}, clock: Clock = makeClock()): TestDb {
  const base = fakeDb({ insta_posts: [], insta_log: [], insta_ideas: [], insta_slots: [], insta_settings: [{ ...DEFAULT_SETTINGS }], insta_assets: [], ...tables },
    { identity: { insta_posts: 'id', insta_log: 'id', insta_ideas: 'id', insta_slots: 'id', insta_assets: 'id' } });
  const db = base as TestDb;
  db.clock = clock;
  db.host = fakeMediaHost();
  db.crashOnPublishedWrite = { armed: false };

  const origFrom = db.client.from.bind(db.client);
  (db.client as unknown as { from: (t: string) => unknown }).from = (table: string) => {
    const b = origFrom(table) as unknown as Record<string, (...a: unknown[]) => unknown>;
    const fill = (p: unknown): unknown => {
      const one = (r: Record<string, unknown>): Record<string, unknown> => {
        if (table === 'insta_posts') return { ...POST_DEFAULTS(String(r.format ?? 'carousel'), clock), ...r };
        if (table === 'insta_log') return { at: clock.iso(), ...r };
        return r;
      };
      return Array.isArray(p) ? p.map((r) => one(r as Record<string, unknown>)) : one(p as Record<string, unknown>);
    };
    const ins = b.insert as (...a: unknown[]) => unknown;
    const ups = b.upsert as (...a: unknown[]) => unknown;
    const upd = b.update as (...a: unknown[]) => unknown;
    b.insert = (p: unknown) => ins(fill(p));
    b.upsert = (p: unknown, o: unknown) => ups(fill(p), o);
    b.update = (p: unknown) => {
      if (table === 'insta_posts' && db.crashOnPublishedWrite.armed && (p as { status?: string }).status === 'published') {
        db.crashOnPublishedWrite.armed = false;
        throw new Error('simulated crash on the published write');
      }
      return upd({ ...(p as object), ...(table === 'insta_posts' ? { updated_at: clock.iso() } : {}) });
    };
    return b;
  };

  // insta_claim_post: the atomic claim of 001-insta-core.sql. Synchronous inside, so two callers cannot both get the row.
  db.rpcResult.insta_claim_post = (a) => {
    const r = (db.tables.insta_posts ?? []).find((x) => x.id === a.p_id);
    const stale = Number(a.p_stale_minutes ?? 20) * 60_000;
    if (r && r.status === 'scheduled' && (r.claim_token == null || Date.parse(String(r.claimed_at)) < clock.t - stale)) {
      r.claim_token = a.p_run;
      r.claimed_at = clock.iso();
      return r;
    }
    return null;
  };
  return db;
}

export function seedSlots(db: TestDb): InstaSlotRow[] {
  const feed: Array<[number, string, InstaSlotRow['post_type']]> = [[1, '12:00', 'article'], [2, '12:00', 'quiz'], [3, '12:00', 'kpopdle'], [4, '12:00', 'quiz'], [5, '19:00', 'explainer'], [6, '19:00', 'article'], [7, '19:00', 'quiz']];
  const rows: InstaSlotRow[] = [];
  let id = 1;
  for (const [weekday, time, type] of feed) rows.push({ id: id++, weekday, time_utc: time, lane: 'feed', post_type: type, label: null, enabled: true });
  for (let weekday = 1; weekday <= 7; weekday += 1) {
    rows.push({ id: id++, weekday, time_utc: '05:00', lane: 'story', post_type: 'kpopdle', label: null, enabled: true });
    rows.push({ id: id++, weekday, time_utc: '09:00', lane: 'story', post_type: 'birthday', label: null, enabled: true });
    rows.push({ id: id++, weekday, time_utc: '16:00', lane: 'story', post_type: 'debate', label: null, enabled: true });
  }
  db.tables.insta_slots = rows as unknown as Record<string, unknown>[];
  return rows;
}

/** Stores `slides` invented JPEGs in the test bucket and records them on the row, the way the approval does (path with the hash, SHA-256). */
export function attachApprovedMedia(db: TestDb, row: InstaPostRow, slides: number): void {
  const media: InstaPostRow['media'] = [];
  for (let i = 0; i < slides; i += 1) {
    const bytes = fakeJpeg(Number(row.id) * 10 + i + 1);
    const sha = sha256Of(bytes);
    const path = `m/${row.id}/${String(i + 1).padStart(2, '0')}-${sha.slice(0, 10)}.jpg`;
    db.host.stored.set(path, bytes);
    media.push({ path, sha256: sha, width: 1080, height: row.format === 'story' ? 1920 : 1350, kind: 'jpeg' });
  }
  row.media = media;
  row.media_ready = true;
}

/** A scheduled API post, ready: approved media stored (1 slide, 3 for a carousel, or `slides`), approved, slot at `slotAt`. Pass media or media_ready to override. */
export function seedPost(db: TestDb, over: Partial<InstaPostRow> = {}, slides?: number): InstaPostRow {
  const rows = (db.tables.insta_posts ??= []);
  const id = rows.length + 1;
  const format = over.format ?? 'single';
  const row = {
    ...POST_DEFAULTS(format, db.clock), id, dedupe_key: `test:${id}`, post_type: 'quiz', format, status: 'scheduled', caption: 'Invented quiz night #kpopquiz', hashtags: [],
    payload: { type: 'quiz', origin: { kind: 'trivia', id: 'invented' }, groupSlug: 'invented', groupName: 'INVENTED', hubPath: 'kpopquiz.org/invented-quiz', color: 'pink', coverTitle: 'ONLY TRUE INVENTED FANS', questions: [], answers: [] },
    scheduled_at: new Date(db.clock.t - 60_000).toISOString(), approved_by: 'admin-1', approved_at: db.clock.iso(), ...over,
  } as unknown as InstaPostRow;
  rows.push(row as unknown as Record<string, unknown>);
  if (over.media === undefined && over.media_ready === undefined) attachApprovedMedia(db, row, slides ?? (format === 'carousel' ? 3 : 1));
  return row;
}

// ---------- a fake Instagram ----------

export interface FakeInstagram extends MetaClient {
  calls: string[];
  containers: Map<string, { kind: string; status: ContainerStatus; caption: string | null; imageUrl: string | null; children: string[] }>;
  media: RecentMedia[];
  quota: { quotaUsage: number; quotaTotal: number };
  /** The status a new container gets (FINISHED by default). */
  newStatus: ContainerStatus;
  failNext: { publish?: Error; createImage?: Error; status?: Error };
  publishCalls(): number;
  account_: { followersCount: number | null; mediaCount: number | null; ok: boolean };
}

export function fakeInstagram(clock: Clock): FakeInstagram {
  let n = 0;
  const ig: FakeInstagram = {
    calls: [], containers: new Map(), media: [], quota: { quotaUsage: 0, quotaTotal: 50 }, newStatus: 'FINISHED', failNext: {},
    account_: { followersCount: 120, mediaCount: 3, ok: true },
    publishCalls: () => ig.calls.filter((c) => c === 'publish').length,
    async createCarouselItem(url) { ig.calls.push('createCarouselItem'); const id = `c${++n}`; ig.containers.set(id, { kind: 'item', status: ig.newStatus, caption: null, imageUrl: url, children: [] }); return id; },
    async createCarouselParent(children, caption) { ig.calls.push('createCarouselParent'); const id = `c${++n}`; ig.containers.set(id, { kind: 'carousel', status: ig.newStatus, caption, imageUrl: null, children: [...children] }); return id; },
    async createImageContainer(url, caption) {
      ig.calls.push('createImageContainer');
      if (ig.failNext.createImage) { const e = ig.failNext.createImage; delete ig.failNext.createImage; throw e; }
      const id = `c${++n}`; ig.containers.set(id, { kind: 'image', status: ig.newStatus, caption, imageUrl: url, children: [] }); return id;
    },
    async createStoryContainer(url) { ig.calls.push('createStoryContainer'); const id = `c${++n}`; ig.containers.set(id, { kind: 'story', status: ig.newStatus, caption: null, imageUrl: url, children: [] }); return id; },
    async publish(creationId) {
      ig.calls.push('publish');
      if (ig.failNext.publish) { const e = ig.failNext.publish; delete ig.failNext.publish; throw e; }
      const c = ig.containers.get(creationId);
      if (!c || c.status === 'PUBLISHED') throw new Error('fake instagram: cannot publish this container');
      c.status = 'PUBLISHED';
      const id = `m${++n}`;
      ig.media.unshift({ id, caption: c.caption, timestamp: clock.iso(), permalink: `https://www.instagram.com/p/${id}/` });
      return id;
    },
    async containerStatus(id) {
      ig.calls.push('containerStatus');
      if (ig.failNext.status) { const e = ig.failNext.status; delete ig.failNext.status; throw e; }
      const c = ig.containers.get(id);
      return c ? { status: c.status, raw: c.status } : { status: 'UNKNOWN', raw: null };
    },
    async publishingLimit() { ig.calls.push('publishingLimit'); return { ...ig.quota }; },
    async permalink(id) { ig.calls.push('permalink'); return ig.media.find((m) => m.id === id)?.permalink ?? null; },
    async recentMedia() { ig.calls.push('recentMedia'); return [...ig.media]; },
    async account() {
      ig.calls.push('account');
      if (!ig.account_.ok) throw new Error('fake instagram: token rejected');
      return { userId: FAKE_USER, username: 'invented_account', accountType: 'BUSINESS', followersCount: ig.account_.followersCount, mediaCount: ig.account_.mediaCount };
    },
    async mediaInsights(_id, metrics): Promise<InsightValue[]> { ig.calls.push('mediaInsights'); return metrics.map((m, i) => ({ name: m, value: i === 0 ? null : i * 10 })); },
    async accountInsights(metrics): Promise<InsightValue[]> { ig.calls.push('accountInsights'); return metrics.map((m, i) => ({ name: m, value: i + 1 })); },
  };
  return ig;
}

// ---------- media ----------

/** A valid-looking JPEG of invented bytes (magic number, then filler). `seed` makes slides differ. */
export function fakeJpeg(seed = 0, size = 2048): Buffer {
  const b = Buffer.alloc(size, seed & 0xff);
  b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; b[3] = 0xe0;
  return b;
}

export interface FakeRenderer { calls: number; jpegs(post?: InstaPostRow): Promise<Buffer[]> }
export function fakeRenderer(slides = 1): FakeRenderer {
  const r = { calls: 0, async jpegs() { r.calls += 1; return Array.from({ length: slides }, (_, i) => fakeJpeg(i + 1)); } };
  return r;
}

export function fakeMediaHost(): MediaHost & { stored: Map<string, Buffer> } {
  const stored = new Map<string, Buffer>();
  return { stored, async put(path, jpeg) { stored.set(path, jpeg); }, async get(path) { return stored.get(path) ?? null; }, async signedUrl(path) { return `https://storage.invalid/signed/${path}?sig=abc`; } };
}
