// The community filter engine (plan 9.2, 11.1 step 3, 17.4 steps 4 and 7). One entry point per
// kind of text, called by the write routes before any RPC; pure and synchronous. The caller loads
// the term lists, the entity names, the titles and the link list (and caches them).
//
//   filterText(text, ctx)          chat message, event message, post, comment, GIF alt text
//   filterGifQuery(q, ctx)         a GIF search word (route 422 `term_blocked`, `care` for self-harm)
//   filterGifMeta(item, ctx)       a GIF result's title, tags and alt (the item is dropped on any hit)
//
// Order of work: normalise (normalise.ts, banned-match), then contact, abuse, sexual_idol, links,
// spam, sasaeng, private_life, self_harm, lyrics. Block beats hold beats care beats flag; the
// verdict is the winner's, `hits` lists every category that fired, and `care` is true whenever a
// self-harm term fired, so the card is shown even when the text itself is refused.

import { MENTIONS_PER_MESSAGE } from '../limits';

import { findContact } from './contact';
import { PROTECTED_TITLES } from './defaults';
import { findLyrics } from './lyrics';
import { CARE_CARD, FILTER_MESSAGES } from './messages';
import { duplicateKey, tokenise } from './normalise';
import { allowedDomains, disallowedLinks, extractLinks } from './links';
import { liveTerms, nearestName, scanText } from './proximity';
import { findSpam } from './spam';

import type { HayScan, Occurrence } from './proximity';
import type {
  FilterCategory,
  FilterChannelKind,
  FilterContext,
  FilterHit,
  FilterNames,
  FilterRepeat,
  FilterResult,
  FilterRule,
  FilterSpan,
  FilterTermRow,
  FilterTermSet,
  FilterVerdictKind,
  GifFilterContext,
  GifMetaInput,
  QueuePriority,
  Tier,
} from './types';
import type { SiteId } from '@/lib/site/types';

const RULE: Record<FilterCategory, FilterRule | null> = {
  abuse: 'R1',
  sexual_idol: 'R4',
  private_life: 'R2',
  sasaeng: 'R3',
  contact: 'R6',
  self_harm: null,
  lyrics: 'R7',
  link: 'R7',
  spam: 'R9',
  gif_term: null,
  grooming: 'R6',
  doxxing: 'R2',
  scam: 'R9',
  rumour: 'R2',
};

/** Queue priority when the item is stored (hold, care, flag). A block stores nothing: no priority. */
const STORED_PRIORITY: Record<FilterCategory, QueuePriority> = {
  abuse: 'P1',
  sexual_idol: 'P1',
  private_life: 'P2',
  sasaeng: 'P0',
  contact: 'P1',
  self_harm: 'P0',
  lyrics: 'P3',
  link: 'P3',
  spam: 'P2',
  gif_term: 'P3',
  grooming: 'P1',
  doxxing: 'P1',
  scam: 'P2',
  rumour: 'P2',
};

const REPEAT: Partial<Record<FilterCategory, FilterRepeat>> = {
  contact: { hits: 3, hours: 24, priority: 'P1' },
  spam: { hits: 2, hours: 24, priority: 'P2' },
};

const CATEGORY_ORDER: FilterCategory[] = ['contact', 'grooming', 'abuse', 'sexual_idol', 'doxxing', 'link', 'scam', 'spam', 'sasaeng', 'private_life', 'rumour', 'self_harm', 'lyrics', 'gif_term'];
const VERDICT_RANK: Record<Exclude<FilterVerdictKind, 'pass'>, number> = { block: 0, hold: 1, care: 2, flag: 3 };
const PRIORITY_RANK: Record<QueuePriority, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

/** In a GIF search the ambiguous sexual words still need a name near them. */
const GIF_NEAR_ONLY = new Set(['lemon', 'thirst', 'thirsty']);

export const PASS: FilterResult = Object.freeze({
  verdict: 'pass',
  category: null,
  rule: null,
  priority: null,
  spans: [],
  term: null,
  reason: null,
  message: null,
  repeat: null,
  care: false,
  hits: [],
}) as FilterResult;

interface Opts {
  site: SiteId;
  channel: FilterChannelKind;
  tier: Tier;
  terms: FilterTermSet;
  names: FilterNames;
  titles: readonly string[];
  linkAllow?: FilterContext['linkAllow'] | undefined;
  recentKeys?: readonly string[] | undefined;
  nearbyText?: string | undefined;
  /** A GIF search word or a GIF result text: no links, lyrics, mentions or duplicates. */
  gif: boolean;
}

function holdMessage(channel: FilterChannelKind): string {
  return channel === 'board' || channel === 'comment' ? FILTER_MESSAGES.heldPost : FILTER_MESSAGES.heldMessage;
}

function messageFor(verdict: FilterHit['verdict'], category: FilterCategory, opts: Opts, override?: string): string | null {
  if (override) return override;
  if (opts.gif) return verdict === 'care' ? CARE_CARD.text : verdict === 'flag' ? null : FILTER_MESSAGES.gifTermBlocked;
  switch (verdict) {
    case 'block':
      return category === 'contact' ? FILTER_MESSAGES.contact : category === 'spam' ? FILTER_MESSAGES.spam : FILTER_MESSAGES.blockedTerm;
    case 'hold':
      return holdMessage(opts.channel);
    case 'care':
      return CARE_CARD.text;
    default:
      return null;
  }
}

function hit(
  opts: Opts,
  category: FilterCategory,
  verdict: FilterHit['verdict'],
  reason: string,
  spans: readonly FilterSpan[],
  term: string | null,
  messageOverride?: string,
): FilterHit {
  return {
    verdict,
    category,
    rule: RULE[category],
    priority: verdict === 'block' ? null : STORED_PRIORITY[category],
    spans,
    term,
    reason,
    message: messageFor(verdict, category, opts, messageOverride),
    repeat: verdict === 'block' ? (REPEAT[category] ?? null) : null,
  };
}

interface Fired {
  row: FilterTermRow;
  start: number;
  end: number;
  name: Occurrence | null;
}

/** Rows that fire: the word is there, outside a protected title, and near a name when the row asks. */
function fired(scan: ReturnType<typeof scanText>, opts: Opts): Fired[] {
  const out: Fired[] = [];
  const seen = new Set<string>();
  for (const h of scan.hays) {
    for (const o of liveTerms(h)) {
      let name: Occurrence | null = null;
      const nearNeeded = o.row.nearName && !(opts.gif && o.row.category === 'sexual_idol' && !GIF_NEAR_ONLY.has(o.row.term.toLowerCase()));
      if (nearNeeded) {
        name = nearestName(h, o);
        if (!name) continue;
      }
      const key = o.row.category + '|' + o.row.term + '|' + o.start;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ row: o.row, start: o.start, end: o.end, name: name ? { ...name } : null });
    }
  }
  return out;
}

const spansOf = (f: Fired[], text: string): FilterSpan[] =>
  f.flatMap((x) => {
    const s: FilterSpan[] = [{ start: x.start, end: x.end, role: 'term' }];
    if (x.name) s.push({ start: x.name.start, end: x.name.end, role: 'name' });
    return s.filter((sp) => sp.end <= text.length);
  });

// A flight number or a plate near a name: "KE 123", "OZ202", "12가 3456". Years ("NCT 2020") and the
// letters of a name itself ("NCT 127") are not flight numbers.
const PATTERN_NEAR_NAME = /(?<![A-Za-z0-9])[A-Z]{2,3}[ -]?\d{3,4}(?!\d)|(?<![0-9])\d{2,3}[가-힣] ?\d{4}(?!\d)/g;

function sasaengPatterns(text: string, scan: ReturnType<typeof scanText>): FilterSpan[] {
  const h: HayScan | undefined = scan.hays[0];
  if (!h || !h.names.length) return [];
  const toks = tokenise(text);
  const out: FilterSpan[] = [];
  for (const m of text.matchAll(PATTERN_NEAR_NAME)) {
    const s = m.index ?? 0;
    const e = s + m[0].length;
    const digits = /(\d{4})$/.exec(m[0])?.[1];
    if (digits && /^(19|20)\d\d$/.test(digits) && /^[A-Z]/.test(m[0])) continue;
    if (h.names.some((n) => n.start < e && s < n.end)) continue;
    let from = toks.findIndex((t) => t.end > s);
    let to = -1;
    toks.forEach((t, i) => {
      if (t.start < e) to = i;
    });
    if (from < 0) from = 0;
    if (to < from) continue;
    const near = nearestName(h, { from, to, start: s, end: e });
    if (near) out.push({ start: s, end: e, role: 'pattern' }, { start: near.start, end: near.end, role: 'name' });
  }
  return out;
}

const gifTermCache = new WeakMap<readonly string[], FilterTermSet>();
function gifTermSet(words: readonly string[]): FilterTermSet {
  let c = gifTermCache.get(words);
  if (!c) {
    c = { abuse: words.map((term) => ({ term, action: 'block' as const })), rows: [] };
    gifTermCache.set(words, c);
  }
  return c;
}

function evaluate(text: string, opts: Opts, blockedWords?: readonly string[]): FilterResult {
  if (!text || !text.trim()) return PASS;
  const mod = opts.channel === 'mod';
  const alt = opts.channel === 'gif_alt';
  const titles = [...PROTECTED_TITLES, ...opts.titles];
  const scan = scanText(text, opts.terms, opts.names, titles);
  const all = fired(scan, opts);
  const by = (c: FilterTermRow['category']): Fired[] => all.filter((f) => f.row.category === c);
  const hits: FilterHit[] = [];

  // R6 contact: patterns and the contact list, for everyone.
  {
    const pats = findContact(text);
    const words = by('contact');
    if (pats.length || words.length) {
      const first = pats[0];
      hits.push(
        hit(opts, 'contact', 'block', first ? `contact_${first.kind}` : 'contact_term', [...pats.map((p) => p.span), ...spansOf(words, text)], words[0]?.row.term ?? null),
      );
    }
  }

  if (!mod) {
    // R1 abuse: block (or flag when the row says flag).
    const ab = by('abuse');
    if (ab.length) {
      const v = ab.some((a) => a.row.action === 'block') ? 'block' : ab[0]!.row.action;
      hits.push(hit(opts, 'abuse', v, 'abuse_term', spansOf(ab, text), ab[0]!.row.term));
    }
    // R4 sexual content about an idol: the word near a name.
    const sx = by('sexual_idol');
    if (sx.length) hits.push(hit(opts, 'sexual_idol', sx[0]!.row.action, 'sexual_idol_near_name', spansOf(sx, text), sx[0]!.row.term));
  }

  // R7 links.
  if (!opts.gif) {
    const links = extractLinks(text);
    if (links.length) {
      if (alt) hits.push(hit(opts, 'link', 'block', 'link_in_alt', links.map((l) => l.span), null, FILTER_MESSAGES.gifAltNoLinkOrMention));
      else if (opts.tier === 'new') hits.push(hit(opts, 'link', 'block', 'link_new_member', links.map((l) => l.span), null, FILTER_MESSAGES.linkNewMember));
      else {
        const bad = disallowedLinks(text, allowedDomains(opts.linkAllow, opts.site));
        if (bad.length) hits.push(hit(opts, 'link', 'block', 'link_not_listed', bad.map((l) => l.span), bad[0]!.host, FILTER_MESSAGES.linkNotListed));
      }
    }
  }

  // R9 spam.
  if (!mod) {
    const maxMentions = alt || opts.gif ? 0 : MENTIONS_PER_MESSAGE[opts.tier];
    const sp = findSpam(text, maxMentions);
    const words = by('spam');
    for (const s of sp) {
      if (opts.gif && s.kind === 'mentions') continue;
      const override = s.kind === 'mentions' ? (alt ? FILTER_MESSAGES.gifAltNoLinkOrMention : FILTER_MESSAGES.mentions(maxMentions)) : undefined;
      hits.push(hit(opts, 'spam', 'block', `spam_${s.kind}`, s.span ? [s.span] : [], null, override));
    }
    if (words.length) hits.push(hit(opts, 'spam', words[0]!.row.action, 'spam_term', spansOf(words, text), words[0]!.row.term));
    if (!opts.gif && opts.recentKeys?.length) {
      const k = duplicateKey(text);
      if (k && opts.recentKeys.includes(k)) hits.push(hit(opts, 'spam', 'block', 'spam_duplicate', [], null, FILTER_MESSAGES.duplicate));
    }
  }

  if (!mod) {
    // R3 sasaeng, then R2 private life: held, the author still sees the text.
    const sa = by('sasaeng');
    const pat = sasaengPatterns(text, scan);
    if (sa.length || pat.length) {
      const v = sa[0]?.row.action ?? 'hold';
      hits.push(hit(opts, 'sasaeng', v, sa.length ? 'sasaeng_near_name' : 'sasaeng_pattern', [...spansOf(sa, text), ...pat], sa[0]?.row.term ?? null));
    }
    const pl = by('private_life');
    if (pl.length) hits.push(hit(opts, 'private_life', pl[0]!.row.action, 'private_life_near_name', spansOf(pl, text), pl[0]!.row.term));
  }

  // Care: self-harm, in every room.
  const sh = by('self_harm');
  if (sh.length) hits.push(hit(opts, 'self_harm', sh[0]!.row.action, 'self_harm_term', spansOf(sh, text), sh[0]!.row.term));

  // R7 lyrics heuristic.
  if (!opts.gif && !mod && opts.titles.length) {
    const ly = findLyrics(text, opts.titles, opts.nearbyText);
    if (ly) hits.push(hit(opts, 'lyrics', 'flag', 'lyrics_lines', [ly], null));
  }

  // GIF blocked search words (cm_gif_blocks kind term).
  if (blockedWords?.length) {
    const gs = scanText(text, gifTermSet(blockedWords), [], []);
    const g = gs.hays.flatMap((h) => h.terms);
    if (g.length) hits.push(hit(opts, 'gif_term', 'block', 'gif_blocked_word', g.map((o) => ({ start: o.start, end: o.end, role: 'term' as const })), g[0]!.row.term));
  }

  return conclude(hits);
}

function conclude(hits: FilterHit[]): FilterResult {
  if (!hits.length) return PASS;
  const sorted = [...hits].sort(
    (a, b) => VERDICT_RANK[a.verdict] - VERDICT_RANK[b.verdict] || CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category),
  );
  const w = sorted[0]!;
  const care = sorted.some((h) => h.category === 'self_harm');
  let priority: QueuePriority | null = null;
  if (w.verdict !== 'block') {
    for (const h of sorted) {
      if (h.verdict === 'block' || !h.priority) continue;
      if (priority === null || PRIORITY_RANK[h.priority] < PRIORITY_RANK[priority]) priority = h.priority;
    }
  }
  return {
    verdict: w.verdict,
    category: w.category,
    rule: w.rule,
    priority,
    spans: w.spans,
    term: w.term,
    reason: w.reason,
    message: w.message,
    repeat: w.repeat,
    care,
    hits: sorted,
  };
}

/** A chat message, event message, post (title and body text), comment or GIF alt text. */
export function filterText(text: string, ctx: FilterContext): FilterResult {
  return evaluate(text, {
    site: ctx.site,
    channel: ctx.channel,
    tier: ctx.tier,
    terms: ctx.terms,
    names: ctx.names,
    titles: ctx.titles ?? [],
    linkAllow: ctx.linkAllow,
    recentKeys: ctx.recentKeys,
    nearbyText: ctx.nearbyText,
    gif: false,
  });
}

function gifOpts(ctx: GifFilterContext, channel: FilterChannelKind): Opts {
  return { site: ctx.site, channel, tier: 'member', terms: ctx.terms, names: ctx.names, titles: ctx.titles ?? [], gif: true };
}

/** Collapse a GIF verdict: hold and flag are blocks; a self-harm word alone is `care`. */
function asGif(r: FilterResult): FilterResult {
  if (r.verdict === 'pass') return r;
  const onlyCare = r.hits.every((h) => h.category === 'self_harm');
  if (onlyCare) return { ...r, verdict: 'care', care: true, message: CARE_CARD.text };
  const w = r.hits.find((h) => h.category !== 'self_harm') ?? r.hits[0]!;
  return { ...r, verdict: 'block', category: w.category, rule: w.rule, term: w.term, reason: w.reason, spans: w.spans, priority: null, message: FILTER_MESSAGES.gifTermBlocked, repeat: null };
}

/** A GIF search word (17.4 step 4): route answers 422 `term_blocked` for any verdict but `pass`, with `care: true`
 *  when `result.care`. Nothing is stored and no staff flag is raised: a search is not content. */
export function filterGifQuery(q: string, ctx: GifFilterContext): FilterResult {
  return asGif(evaluate(q, gifOpts(ctx, 'gif_search'), ctx.blockedWords));
}

/** The title, tags and alt of a provider result (17.4 step 7): any verdict but `pass` drops the item. */
export function filterGifMeta(item: GifMetaInput, ctx: GifFilterContext): FilterResult {
  const texts = [item.title, item.alt, ...(item.tags ?? [])].filter((s): s is string => typeof s === 'string' && s.trim() !== '');
  for (const t of texts) {
    const r = asGif(evaluate(t, gifOpts(ctx, 'gif_meta'), ctx.blockedWords));
    if (r.verdict !== 'pass') return { ...r, verdict: 'block', message: FILTER_MESSAGES.gifTermBlocked };
  }
  return PASS;
}
