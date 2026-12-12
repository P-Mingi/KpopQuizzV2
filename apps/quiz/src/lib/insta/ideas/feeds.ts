// INSTA-1 lane C: the feed reader for article ideas. THREE feeds only (lot prompt, E1-EVENT-SOURCES.md): YG Life RSS, hello82 Atom and the GDELT DOC API.
// Soompi stays excluded until the owner decides (its domain is dropped even when GDELT returns it). We keep a title, a link and a date: never the text, the excerpt or the picture of the source.
// The fetch is injected: tests never touch the network.
import type { InstaIdeaRow } from '../rows';

export type IdeaSource = InstaIdeaRow['source'];

export interface IdeaItem {
  readonly source: IdeaSource;
  readonly source_title: string;
  readonly source_url: string;
  readonly source_date: string | null;
}

export interface FetchedText { readonly ok: boolean; readonly status: number; text(): Promise<string> }
export type FetchText = (url: string, init: { headers: Record<string, string>; signal?: AbortSignal }) => Promise<FetchedText>;

export const USER_AGENT = 'kpopVerse-ideas/1.0 (+https://kpopquiz.org)';

export const GDELT_URL =
  'https://api.gdeltproject.org/api/v2/doc/doc?query=' +
  encodeURIComponent('(kpop OR "k-pop") sourcelang:english') +
  '&mode=artlist&format=json&maxrecords=40&timespan=2d&sort=datedesc';

export const FEEDS: ReadonlyArray<{ source: IdeaSource; url: string; kind: 'rss' | 'atom' | 'gdelt'; label: string }> = [
  { source: 'yg_life_rss', url: 'https://cms.yg-life.com/feed/', kind: 'rss', label: 'YG Life' },
  { source: 'hello82_atom', url: 'https://hello82.com/blogs/announcements.atom', kind: 'atom', label: 'hello82' },
  { source: 'gdelt', url: GDELT_URL, kind: 'gdelt', label: 'GDELT' },
];

/** Outlets the owner has not cleared. Matched on the host and its subdomains. */
export const EXCLUDED_HOSTS: readonly string[] = ['soompi.com'];

const MAX_TITLE = 200;
const MAX_ITEMS_PER_FEED = 40;
const MAX_AGE_DAYS = 30;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"' };

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => safeCode(Number.parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => safeCode(Number.parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m);
}
const safeCode = (n: number): string => (Number.isInteger(n) && n > 31 && n < 0x110000 ? String.fromCodePoint(n) : ' ');

/** Plain one-line text: CDATA opened, tags removed, entities decoded, spaces collapsed. */
export function cleanText(raw: string): string {
  const noCdata = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return decodeEntities(noCdata.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

/** https only, no fragment, no tracking parameters; the form two reads of the same article agree on. */
export function normalizeLink(raw: string): string | null {
  let u: URL;
  try { u = new URL(decodeEntities(raw).trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  u.hash = '';
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$|mc_)/i.test(k)) u.searchParams.delete(k);
  return u.toString();
}

const hostOf = (url: string): string => new URL(url).hostname.replace(/^www\./, '').toLowerCase();
export const isExcludedHost = (url: string): boolean => EXCLUDED_HOSTS.some((h) => hostOf(url) === h || hostOf(url).endsWith(`.${h}`));

function isoOrNull(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = Date.parse(raw.trim());
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function block(xml: string, tag: string): string[] {
  return [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'gi'))].map((m) => m[1]!);
}
function first(xml: string, tag: string): string | null {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(xml);
  return m ? m[1]! : null;
}

export function parseRss(xml: string): IdeaItem[] {
  const out: IdeaItem[] = [];
  for (const item of block(xml, 'item')) {
    const title = first(item, 'title');
    const link = first(item, 'link');
    if (title === null || link === null) continue;
    const it = make('yg_life_rss', title, cleanText(link), first(item, 'pubDate') ?? first(item, 'dc:date'));
    if (it) out.push(it);
  }
  return out;
}

export function parseAtom(xml: string): IdeaItem[] {
  const out: IdeaItem[] = [];
  for (const entry of block(xml, 'entry')) {
    const title = first(entry, 'title');
    const links = [...entry.matchAll(/<link\b([^>]*)>/gi)].map((m) => m[1]!);
    const alt = links.find((a) => /rel=["']alternate["']/i.test(a)) ?? links.find((a) => !/rel=/i.test(a)) ?? links[0];
    const href = alt ? /href=["']([^"']+)["']/i.exec(alt)?.[1] : undefined;
    if (title === null || !href) continue;
    const it = make('hello82_atom', title, href, first(entry, 'published') ?? first(entry, 'updated'));
    if (it) out.push(it);
  }
  return out;
}

/** GDELT seendate is "20261208T123000Z". */
function gdeltDate(s: unknown): string | null {
  const m = typeof s === 'string' ? /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(s) : null;
  return m ? isoOrNull(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`) : null;
}

export function parseGdelt(json: string): IdeaItem[] {
  let data: unknown;
  try { data = JSON.parse(json); } catch { return []; }
  const list = (data as { articles?: unknown }).articles;
  if (!Array.isArray(list)) return [];
  const out: IdeaItem[] = [];
  for (const a of list as Array<Record<string, unknown>>) {
    if (typeof a.url !== 'string' || typeof a.title !== 'string') continue;
    if (typeof a.language === 'string' && a.language.toLowerCase() !== 'english') continue;
    const it = make('gdelt', a.title, a.url, null, gdeltDate(a.seendate));
    if (it) out.push(it);
  }
  return out;
}

function make(source: IdeaSource, rawTitle: string, rawLink: string, rawDate: string | null, isoDate: string | null = null): IdeaItem | null {
  const url = normalizeLink(rawLink);
  const title = cleanText(rawTitle).slice(0, MAX_TITLE);
  if (!url || title === '' || isExcludedHost(url)) return null;
  return { source, source_title: title, source_url: url, source_date: isoDate ?? isoOrNull(rawDate) };
}

/** Parses one feed body. Never throws: a body it cannot read gives an empty list. */
export function parseFeed(kind: 'rss' | 'atom' | 'gdelt', body: string): IdeaItem[] {
  return kind === 'rss' ? parseRss(body) : kind === 'atom' ? parseAtom(body) : parseGdelt(body);
}

/** Drops the old, keeps the newest 40 of a feed, and removes a link seen twice (dedupe by link, across feeds too). */
export function pickItems(items: readonly IdeaItem[], now: Date, seen: Set<string> = new Set()): IdeaItem[] {
  const cutoff = now.getTime() - MAX_AGE_DAYS * 86400000;
  const fresh = items.filter((i) => i.source_date === null || Date.parse(i.source_date) >= cutoff);
  fresh.sort((a, b) => (b.source_date ?? '').localeCompare(a.source_date ?? ''));
  const out: IdeaItem[] = [];
  for (const i of fresh) {
    if (seen.has(i.source_url)) continue;
    seen.add(i.source_url);
    out.push(i);
    if (out.length >= MAX_ITEMS_PER_FEED) break;
  }
  return out;
}

/** The label the panel shows for the origin of an idea. GDELT asks for a citation and a link. */
export function sourceLabel(source: IdeaSource): string {
  return FEEDS.find((f) => f.source === source)?.label ?? source;
}
