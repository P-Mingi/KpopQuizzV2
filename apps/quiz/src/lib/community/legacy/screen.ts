// AUTOMOD-1 piece 9 (MOD10): screens a legacy post or comment (verse_threads, verse_essays, verse_discussions) with the community engine,
// before C08 copies it into the new tables. Pure: no database, no network. The owner-run script `screen-run.ts` reads the rows and writes
// the answers into `cm_legacy_screen`; C08 skips what is not `pass`.
//
// verdict:  'pass'  the text is clean, import it
//           'hold'  import only after a moderator looked at it (the engine said hold, flag or care)
//           'block' do not import (the engine said block)
// category: the engine category of the winning hit, null on a pass
// reason:   the stable rule code (`FilterHit.reason`, for example `contact_email`), never the text and never the word that matched

import { filterText } from '../filters';

import type { FilterContext, FilterTermSet } from '../filters';

export type LegacySource = 'verse_threads' | 'verse_essays' | 'verse_discussions';
export type LegacyVerdict = 'pass' | 'hold' | 'block';
export interface LegacyScreen { verdict: LegacyVerdict; category: string | null; reason: string | null }

/** The lists the engine needs. The runner loads them from the database; a test passes its own. */
export interface LegacyLists { terms: FilterTermSet; linkAllow?: FilterContext['linkAllow']; site?: FilterContext['site'] }

const PASS: LegacyScreen = { verdict: 'pass', category: null, reason: null };

/** Plain text of a TipTap document (the `content` of a blog), words joined by a space. */
export function docText(doc: unknown): string {
  const out: string[] = [];
  const walk = (n: unknown): void => {
    if (!n || typeof n !== 'object') return;
    const o = n as { text?: unknown; content?: unknown };
    if (typeof o.text === 'string') out.push(o.text);
    if (Array.isArray(o.content)) for (const c of o.content) walk(c);
  };
  walk(doc);
  return out.join(' ');
}

/**
 * Screens one legacy text. Older posts had no filter, so everything the engine knows is applied as a post by a member: a block stays a
 * block, a hold, flag or care becomes `hold`. The texts of other lines (shadow rows) do not count: only what would act today.
 */
// No cap here: a batch over stored posts has no live latency to protect, and a hold for slowness would wrongly hold an old post.
export function screenLegacy(text: string, lists: LegacyLists, channel: 'board' | 'comment' = 'board'): LegacyScreen {
  if (!text.trim()) return PASS;
  const r = filterText(text, { site: lists.site ?? 'kpop', channel, tier: 'member', terms: lists.terms, names: [], ...(lists.linkAllow ? { linkAllow: lists.linkAllow } : {}), night: false });
  if (r.verdict === 'pass') return PASS;
  const hit = r.hits[0];
  return { verdict: r.verdict === 'block' ? 'block' : 'hold', category: r.category ?? hit?.category ?? null, reason: r.reason ?? hit?.reason ?? null };
}

/** A thread or blog: its title and, for a blog, its document. A comment: its body. The strictest answer wins. */
// No cap here: a batch over stored posts has no live latency to protect, and a hold for slowness would wrongly hold an old post.
export function screenLegacyItem(source: LegacySource, row: { title?: string | null; body?: string | null; content?: unknown }, lists: LegacyLists): LegacyScreen {
  const parts: Array<{ text: string; channel: 'board' | 'comment' }> = [];
  if (source === 'verse_discussions') parts.push({ text: row.body ?? '', channel: 'comment' });
  else {
    parts.push({ text: row.title ?? '', channel: 'board' });
    if (source === 'verse_essays') parts.push({ text: docText(row.content), channel: 'board' });
  }
  let worst: LegacyScreen = PASS;
  for (const p of parts) {
    const s = screenLegacy(p.text, lists, p.channel);
    if (s.verdict === 'block') return s;
    if (s.verdict === 'hold' && worst.verdict === 'pass') worst = s;
  }
  return worst;
}
