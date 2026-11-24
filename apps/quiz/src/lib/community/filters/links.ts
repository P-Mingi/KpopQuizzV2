// R7, no links outside the list (plan 9.2). The base list is the owner's; the console adds the
// official sites. A host passes when it is a listed domain or a subdomain of one: "evil-kpopquiz.org",
// "kpopquiz.org.evil.com" and "https://kpopquiz.org@evil.com" do not.

import { siteConfig } from '@/lib/site/registry';

import { fold, spanOf } from './normalise';

import type { FilterSpan, LinkAllowEntry } from './types';
import type { SiteId } from '@/lib/site/types';

/** Plan 9.2 base list. */
export const BASE_LINK_ALLOW: readonly string[] = [
  siteConfig('kpop').domain,
  siteConfig('hub').domain,
  'youtube.com',
  'youtu.be',
  'open.spotify.com',
  'music.apple.com',
  'weverse.io',
  'wikipedia.org',
];

// TLDs a bare "name.tld" counts as a link for. Short everyday-word endings (me, to, it, is, in)
// are left out so "it.is" or "great.me" typed without a space is not a link; with a scheme, "www."
// or a path any host counts.
const BARE_TLD = 'com|net|org|io|gg|ly|app|dev|xyz|info|biz|shop|store|link|site|online|club|live|wiki|kr|jp|tv';

export interface FoundLink {
  host: string;
  span: FilterSpan;
}

const SCHEME = /\b(?:https?|ftp):\/\/[^\s<>"')\]]+/g;
const WWW = /(?<![\w./@-])www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s<>"')\]]*/g;
const WITH_PATH = /(?<![\w./@-])[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}\/[^\s<>"')\]]*/g;
const BARE = new RegExp('(?<![\\w./@-])[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.(?:' + BARE_TLD + ')(?![\\w-])(?::\\d+)?', 'g');

/** Undo the usual disguises of a dot before scanning: "[.]", "(.)", " dot " before a known TLD, the
 *  ideographic full stop between letters. */
function undisguise(s: string): string {
  return s
    .replace(/\s*[[({]\s*\.\s*[\])}]\s*/g, '.')
    .replace(new RegExp('([a-z0-9])\\s+dot\\s+(' + BARE_TLD + ')\\b', 'g'), '$1.$2')
    .replace(/([a-z0-9])。([a-z0-9])/g, '$1.$2');
}

function hostOf(raw: string): string | null {
  const s = /^[a-z][a-z0-9+.-]*:\/\//.test(raw) ? raw : 'http://' + raw;
  try {
    return new URL(s).hostname.replace(/\.$/, '').toLowerCase();
  } catch {
    return null;
  }
}

/** Every link-looking string, with its host (null host = unparseable, never allowed). */
export function extractLinks(text: string): FoundLink[] {
  const f = fold(text);
  const t = undisguise(f.text);
  // `undisguise` can shorten the text; when it did, offsets are approximate (clamped).
  const out: FoundLink[] = [];
  const seen: Array<[number, number]> = [];
  const take = (re: RegExp): void => {
    for (const m of t.matchAll(re)) {
      const s = m.index ?? 0;
      const e = s + m[0].length;
      if (seen.some(([a, b]) => s < b && a < e)) continue;
      seen.push([s, e]);
      const sp = spanOf(f, Math.min(s, f.text.length - 1), Math.min(e, f.text.length));
      out.push({ host: hostOf(m[0].replace(/[.,;:!?]+$/, '')) ?? '', span: { start: sp.start, end: sp.end, role: 'pattern' } });
    }
  };
  take(SCHEME);
  take(WWW);
  take(WITH_PATH);
  take(BARE);
  return out;
}

/** Domains of the list that apply to a site. */
export function allowedDomains(list: readonly (string | LinkAllowEntry)[] | undefined, site: SiteId): string[] {
  const src = list ?? BASE_LINK_ALLOW;
  const out: string[] = [];
  for (const e of src) {
    if (typeof e === 'string') out.push(e.toLowerCase());
    else if (e.site === 'all' || e.site === site) out.push(e.domain.toLowerCase());
  }
  return out;
}

export function hostAllowed(host: string, domains: readonly string[]): boolean {
  if (!host) return false;
  if (/^[\d.]+$/.test(host) || host.includes(':')) return false; // IP literals
  return domains.some((d) => host === d || host.endsWith('.' + d));
}

/** The links of the text that the list does not cover. */
export function disallowedLinks(text: string, domains: readonly string[]): FoundLink[] {
  return extractLinks(text).filter((l) => !hostAllowed(l.host, domains));
}
