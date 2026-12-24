// AUTOMOD-1 piece 1: the registry of the engine's rules. A rule id is the stable `reason` code a hit carries (engine.ts), so
// `cm_automod_rules.id`, `cm_automod_decisions.rules[].id` and the console all speak the same words. Add, never rename: a renamed
// rule would silently lose its mode in the database.
//
// `defaultMode` applies when `cm_automod_rules` has no row for the id. Before the launch every rule AUTOMOD-1 added started `shadow` (owner, 13/12).
// LAUNCH (LOT-F F2, am1-1): the 15 of them that MODERATION-CONFIG 4 lists go `on` (`launch`), `rumour_term` stays shadow (no measured result, revisit at
// launch + 14 days), and the three spam shapes a fan's joy trips (`spam_caps`, `spam_run`, `spam_repeat`) go to shadow: the rate limit is enough.
// The console still wins: a `cm_automod_rules` row overrides these defaults. Term rows carry their own
// mode (`cm_filter_terms.mode`); the reason they fire under (`abuse_term`, `grooming_term`) is still a rule here.

import type { FilterCategory, RuleMode } from './types';

/** Bumped when a rule's behaviour changes; logged with every decision (`cm_automod_decisions.engine_version`). */
export const ENGINE_VERSION = 'am1-1';

export interface RuleDef {
  id: string;
  category: FilterCategory;
  /** Bumped when this rule's behaviour changes. */
  version: number;
  defaultMode: RuleMode;
}

const on = (id: string, category: FilterCategory): RuleDef => ({ id, category, version: 1, defaultMode: 'on' });
/** A rule AUTOMOD-1 added in shadow that the launch turned on (MODERATION-CONFIG 4). */
const launch = (id: string, category: FilterCategory): RuleDef => ({ id, category, version: 1, defaultMode: 'on' });
/** A rule AUTOMOD-1 adds: it starts in shadow (owner, 13/12) and the owner turns it on from the console. */
const shadow = (id: string, category: FilterCategory): RuleDef => ({ id, category, version: 1, defaultMode: 'shadow' });

/** Every reason code the engine can emit. A test checks that the engine emits no other. */
export const RULES: readonly RuleDef[] = [
  // contact (CMD)
  on('contact_email', 'contact'),
  on('contact_phone', 'contact'),
  on('contact_host', 'contact'),
  on('contact_ask', 'contact'),
  on('contact_handle', 'contact'),
  // A platform followed by a word that may be a handle: a hold, new in AUTOMOD-1. Contact starts on (AM1-03, integrator measure of 14/12).
  on('contact_handle_weak', 'contact'),
  on('contact_term', 'contact'),
  // end contact (CMD)
  on('abuse_term', 'abuse'),
  on('sexual_idol_near_name', 'sexual_idol'),
  on('link_in_alt', 'link'),
  on('link_new_member', 'link'),
  on('link_not_listed', 'link'),
  on('spam_links', 'spam'),
  shadow('spam_caps', 'spam'),
  shadow('spam_run', 'spam'),
  shadow('spam_repeat', 'spam'),
  // AM1-08: the engine ran out of time on this text; it holds the text for a moderator (fail closed).
  on('automod_budget', 'spam'),
  on('spam_promo', 'spam'),
  on('spam_mentions', 'spam'),
  on('spam_term', 'spam'),
  on('spam_duplicate', 'spam'),
  on('sasaeng_near_name', 'sasaeng'),
  on('sasaeng_pattern', 'sasaeng'),
  on('private_life_near_name', 'private_life'),
  on('self_harm_term', 'self_harm'),
  on('lyrics_lines', 'lyrics'),
  on('gif_blocked_word', 'gif_term'),
  // AUTOMOD-1 piece 3 (CMB): the four new categories. Grooming starts ON (AM1-03: as seeded it must protect); the rest start in shadow.
  on('grooming_term', 'grooming'),
  on('grooming_age', 'grooming'),
  on('grooming_place', 'grooming'),
  on('grooming_alone', 'grooming'),
  on('grooming_secret', 'grooming'),
  on('grooming_photo', 'grooming'),
  on('grooming_gift', 'grooming'),
  on('grooming_meet', 'grooming'),
  on('grooming_gap', 'grooming'),
  on('grooming_repeat', 'grooming'),
  on('grooming_contact', 'grooming'),
  // LOT-F F3: the age of the person written to (recipient) changes what a grooming sign is worth. Names say nothing of the age: they appear in logs.
  on('grooming_age_secret', 'grooming'),
  on('grooming_age_home', 'grooming'),
  on('grooming_age_aimed', 'grooming'),
  on('grooming_older', 'grooming'),
  on('grooming_gender', 'grooming'),
  on('grooming_probe', 'grooming'),
  launch('doxxing_term', 'doxxing'),
  launch('doxxing_ip', 'doxxing'),
  launch('scam_term', 'scam'),
  launch('scam_payment', 'scam'),
  launch('scam_credential', 'scam'),
  launch('sexual_idol_emoji', 'sexual_idol'),
  shadow('rumour_term', 'rumour'),
  // AUTOMOD-1b (E3): the families a word list cannot say, in 13 languages (families.ts). They start in shadow like every rule AUTOMOD-1 adds.
  launch('abuse_hate', 'abuse'),
  launch('abuse_harass', 'abuse'),
  launch('abuse_threat', 'abuse'),
  launch('sasaeng_family', 'sasaeng'),
  launch('doxxing_family', 'doxxing'),
  launch('sexual_idol_family', 'sexual_idol'),
  launch('self_harm_family', 'self_harm'),
  launch('scam_family', 'scam'),
  launch('scam_illegal', 'scam'),
  // Round 2: a stated minor next to a nude or explicit request is never fan talk, so this one starts on.
  on('sexual_minor_family', 'sexual_idol'),
];

const BY_ID = new Map(RULES.map((r) => [r.id, r]));

export function ruleDef(id: string): RuleDef | undefined {
  return BY_ID.get(id);
}

/** The mode of a rule: the database override when there is one, else the registry default, else `on`. */
export function ruleMode(id: string, overrides?: Readonly<Record<string, RuleMode>>): RuleMode {
  return overrides?.[id] ?? BY_ID.get(id)?.defaultMode ?? 'on';
}

/** Every rule on: what tests and the red team capability score run with (the lists once the owner switched everything on). */
export const ALL_RULES_ON: Readonly<Record<string, RuleMode>> = Object.fromEntries(RULES.map((r) => [r.id, 'on' as const]));
