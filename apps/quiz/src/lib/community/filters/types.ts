// COMMUNITY-1, lane D (CMD). The filter engine contract: every type the write routes, the
// RPC layer (lane A), the composer (lane B) and the owner console (lane D) share. Pure types,
// no runtime. Plan 9.2 (owner rules to filters), 11.9 (moderation hooks), 17.4 steps 4 and 7.
//
// Names here are frozen once committed: lane A mirrors `FilterCategory` and `FilterRule` in
// CONTRACT.md and in the `cm_filter_*` tables. Add, never rename.

import type { SiteId } from '@/lib/site/types';
import type { BannedTerm } from '@/lib/verse/banned-match';

/** What the route does with the text. */
export type FilterVerdictKind =
  | 'pass' //  publish as written
  | 'block' // refuse, nothing stored (one `cm_filter_hits` row, no text)
  | 'hold' //  store hidden from everyone but the author, staff decide (`p_hold` = category)
  | 'flag' //  publish and put it in the staff queue
  | 'care'; //  publish, show the author the private care card, P0 flag to staff

/** The nine categories of plan 9.2, plus the GIF blocked search words (17.4 step 4), plus the four of AUTOMOD-1
 *  (grooming R6, doxxing R2, scam R9, rumour R2). */
export type FilterCategory =
  | 'abuse'
  | 'sexual_idol'
  | 'private_life'
  | 'sasaeng'
  | 'contact'
  | 'self_harm'
  | 'lyrics'
  | 'link'
  | 'spam'
  | 'gif_term'
  | 'grooming'
  | 'doxxing'
  | 'scam'
  | 'rumour';

/** The community rule a hit is filed under (plan 9.1). Self-harm care has no rule. */
export type FilterRule = 'R1' | 'R2' | 'R3' | 'R4' | 'R6' | 'R7' | 'R9';

/** Queue priority of plan 9.4. `null` = no queue item. */
export type QueuePriority = 'P0' | 'P1' | 'P2' | 'P3';

/** The surface a text is written on. `board` = a post (title and body), `comment` = a comment
 *  or reply, `chat` and `event` = a chat room and an event room, `mod` = the staff room,
 *  `gif_alt` = the alt text of a GIF (no link, no mention). `cm_filter_hits.channel_kind`
 *  takes the same words, plus `gif_search` for a query and `gif_meta` for a result. */
export type FilterChannelKind = 'chat' | 'event' | 'board' | 'comment' | 'mod' | 'gif_alt' | 'gif_search' | 'gif_meta' | 'dm';

/** LOT-F F3: the age band of a person, as the server reads it (`cm_profiles.age_band`). `minor` = 15 to 17, `adult` = 18 and over, `unknown` = no band or a read that failed:
 *  the engine treats `unknown` as `minor`. The band only steers the engine: it is never in a result, a message, a span or a log. */
export type AgeBandKind = 'minor' | 'adult' | 'unknown';

/** The limit tier of plan 6.3 (new member, member, trusted, staff). */
export type Tier = 'new' | 'member' | 'trusted' | 'staff';

/** The kinds of term rows (`cm_filter_terms.category`). `lyrics` and `link` have no word list. */
export type FilterTermCategory = 'abuse' | 'sexual_idol' | 'private_life' | 'sasaeng' | 'contact' | 'self_harm' | 'spam' | 'grooming' | 'doxxing' | 'scam' | 'rumour';

/** AUTOMOD-1 piece 1: the mode of a rule (`cm_automod_rules`, keyed by the hit's `reason`) or of a term row (`cm_filter_terms.mode`).
 *  `on` = applies; `shadow` = logged as "would have" in `FilterResult.shadow`, never changes the verdict; `off` = ignored. */
export type RuleMode = 'on' | 'shadow' | 'off';

/** One row of `cm_filter_terms` (`cm_filter_upsert`: term, lang, category, action, near_name). */
export interface FilterTermRow {
  term: string;
  /** `all` or a language code (EN, FR, ES, ID, PT, KO). Informational: matching is language blind. */
  lang: string;
  category: FilterTermCategory;
  action: Exclude<FilterVerdictKind, 'pass'>;
  /** Fires only within 8 tokens of an entity name of the space. */
  nearName: boolean;
  /** AUTOMOD-1: `cm_filter_terms.mode`. Omitted = `on`. The loader never passes `off` rows. */
  mode?: RuleMode;
}

/** Everything the lists contain. `abuse` is the `verse_banned_terms` table (the 175 terms, plus
 *  the community's own abuse rows); `rows` is `cm_filter_terms`. There is no hidden default:
 *  the caller passes the set it loaded (or `DEFAULT_FILTER_TERMS` in tests and fixtures). */
export interface FilterTermSet {
  abuse: readonly BannedTerm[];
  rows: readonly FilterTermRow[];
  /** AUTOMOD-1: abuse terms whose `cm_filter_terms` row is in shadow mode (never in `abuse`). */
  abuseShadow?: readonly BannedTerm[];
}

/** One row of `cm_link_allow`. `site: 'all'` = every site. */
export interface LinkAllowEntry {
  domain: string;
  site: 'all' | SiteId;
}

/** Entity names of the space (group, members' stage names, series, characters). In a Lounge:
 *  every group name and stage name of the site. Compile once with `compileNames` and reuse. */
export type FilterNames = readonly string[] | CompiledNames;

/** Opaque: the output of `compileNames`. */
export interface CompiledNames {
  readonly kind: 'compiled-names';
  readonly size: number;
}

export interface FilterContext {
  site: SiteId;
  channel: FilterChannelKind;
  tier: Tier;
  terms: FilterTermSet;
  names: FilterNames;
  /** Song and show titles of the space. Words of a title never count as a watched word
   *  ("Hotel Del Luna"), and a title in the text arms the lyrics heuristic. */
  titles?: readonly string[];
  /** Text near the item (the parent post, the previous messages) for the lyrics heuristic. */
  nearbyText?: string;
  /** Base list when omitted. Entries for another site are ignored. */
  linkAllow?: readonly (string | LinkAllowEntry)[];
  /** `duplicateKey()` of the author's texts of the last 60 s (any room). */
  recentKeys?: readonly string[];
  /** AUTOMOD-1: the author's previous texts in the same room, oldest first, at most 5 within 10 minutes. A grooming or contact
   *  attempt split over several messages is judged with them; they are never judged themselves again. */
  recentTexts?: readonly string[];
  /** AUTOMOD-1 piece 1: rule modes by rule id (`FilterHit.reason`). A missing id takes `RULES` default (rules.ts). */
  ruleModes?: Readonly<Record<string, RuleMode>>;
  /** LOT-F F3: the age band of the person this text is written to (the replied-to person, or the only person mentioned; always given in a DM).
   *  Omitted in public chat = today's behaviour, no age rule. In a DM an omitted or `unknown` recipient counts as `minor`. Never leaves the engine. */
  recipient?: AgeBandKind;
  /** LOT-F F3: the age band of the author. Only used to let two 15 to 17 year olds ask each other's age in public (a flag, no more), and to protect a minor author in a DM. Never leaves the engine. */
  author?: AgeBandKind;
  /** AUTOMOD-1 piece 5 (MOD2): outside the moderators' day window. A stored flag of P0 to P2 becomes a hold. */
  night?: boolean;
  /** AM1-08: the clock the time cap reads, in milliseconds (default `performance.now`). Tests inject a fake one: never wall time. */
  now?: () => number;
  /** AM1-08: the time cap in milliseconds. No value = no cap (the call site passes `filterBudgetMs(channel, length)`). Past it the engine stops and holds the text (`automod_budget`). */
  budgetMs?: number;
  /** AM1-08: pause the cap during the first runs of a stage (V8 compiling its regexes). Default: on with the real clock, off with an injected `now`. */
  coldPause?: boolean;
}

/** The context of a GIF query or of a GIF result (17.4 steps 4 and 7). */
export interface GifFilterContext {
  site: SiteId;
  terms: FilterTermSet;
  names: FilterNames;
  titles?: readonly string[];
  /** Blocked search words of `cm_gif_blocks` (kind `term`). */
  blockedWords?: readonly string[];
}

/** What the provider returns about a GIF (title and tags are untrusted text). */
export interface GifMetaInput {
  title?: string | null;
  tags?: readonly string[] | null;
  alt?: string | null;
}

/** A stretch of the original text, UTF-16 offsets, end exclusive. */
export interface FilterSpan {
  start: number;
  end: number;
  /** `term` = the watched word, `name` = the entity name it sat near, `pattern` = an email, a
   *  number, a link, a run of characters. */
  role: 'term' | 'name' | 'pattern';
}

/** "3 hits in 24 h raise a P1 flag" (contact), "repeat: P2" (spam). The RPC counts. */
export interface FilterRepeat {
  hits: number;
  hours: number;
  priority: QueuePriority;
}

/** One category that fired. */
export interface FilterHit {
  verdict: Exclude<FilterVerdictKind, 'pass'>;
  category: FilterCategory;
  rule: FilterRule | null;
  priority: QueuePriority | null;
  spans: readonly FilterSpan[];
  /** The list term that matched (staff only, never shown to the fan), else null. */
  term: string | null;
  /** A stable code for logs and `cm_filter_hits.reason`, e.g. `contact_email`. */
  reason: string;
  /** What the author reads. Null when the author sees nothing (flag, care card is separate). */
  message: string | null;
  repeat: FilterRepeat | null;
  /** AUTOMOD-1: `shadow` = a rule or row in shadow mode fired; the hit is in `FilterResult.shadow`, never in `hits`. Omitted = `on`. */
  mode?: 'on' | 'shadow';
}

/** AUTOMOD-1 piece 4: a refused text a human must still see (grooming with contact): the server files a P0 report with the
 *  text as evidence, under legal hold, although nothing is published. */
export interface FilterEscalation {
  priority: 'P0';
  category: FilterCategory;
  reason: string;
}

/** The answer of `filterText`, `filterGifQuery` and `filterGifMeta`. The top-level fields are
 *  those of the winning hit (block, then hold, then care, then flag); on `pass` they are null. */
export interface FilterResult {
  verdict: FilterVerdictKind;
  category: FilterCategory | null;
  rule: FilterRule | null;
  priority: QueuePriority | null;
  spans: readonly FilterSpan[];
  term: string | null;
  reason: string | null;
  message: string | null;
  repeat: FilterRepeat | null;
  /** True when a self-harm term fired, whatever the winning verdict: show the care card. */
  care: boolean;
  /** Every category that fired, in precedence order. `hits[0]` is the winner. */
  hits: readonly FilterHit[];
  /** AUTOMOD-1: the hits of rules and rows in shadow mode (logged as "would have", no effect). Omitted = none. */
  shadow?: readonly FilterHit[];
  /** AUTOMOD-1: set when a block must still reach a human (`FilterEscalation`). Omitted = none. */
  escalate?: FilterEscalation | null;
}
