// The community rules (plan 9.1, 17.9): one text for the three sites. Shown in onboarding, on /community/rules, in notices and in
// the action sheet. Plain, short sentences. Codes R1 to R10 are the codes of `cm_mod_actions.rule`; S1 to S3 are a space's own.
// Lane D (CMD) owns this file; lanes B and C import it (onboarding step 1, composers link to /community/rules).

import type { RuleCode } from './types';

export interface RuleText {
  code: RuleCode;
  /** The bold lead of the rule. */
  title: string;
  /** The sentence after it. */
  body: string;
  /** "Rule R2: talk about the work, not the private life." (notice line). */
  short: string;
}

export const COMMUNITY_RULES: readonly RuleText[] = [
  { code: 'R1', title: 'Be kind.', body: 'No insults, harassment, hate or slurs. Disagree with ideas, never attack people.', short: 'be kind' },
  { code: 'R2', title: 'Talk about the work, not the private life.', body: 'No dating rumours, scandals, health, family or private life of idols, voice actors or creators. Music, stages, episodes, quizzes: yes.', short: 'talk about the work, not the private life' },
  { code: 'R3', title: 'Nothing sasaeng.', body: 'No locations, flights, hotels, unofficial schedules, private photos, or "where is X now". Official, public announcements only.', short: 'nothing sasaeng' },
  { code: 'R4', title: 'Nothing sexual about real people, nothing sexual involving minors, ever.', body: 'Keep everything fine for a 15-year-old to read.', short: 'nothing sexual about real people' },
  { code: 'R5', title: 'No fan wars.', body: 'Celebrate your fandom without putting other groups, characters or fans down. No ranking members by looks.', short: 'no fan wars' },
  { code: 'R6', title: 'Keep it here.', body: 'Do not share or ask for contact details, socials or private chats, and do not plan offline meetups. This protects the younger fans among us.', short: 'keep it here' },
  { code: 'R7', title: 'Only share what is yours to share.', body: 'No lyrics, no leaks, no pirated links, no images or files. GIFs only from the GIF button. Links only from the allowed list.', short: 'only share what is yours to share' },
  { code: 'R8', title: 'Tag spoilers.', body: 'Use spoiler tags for anything from an episode or chapter out less than 2 weeks ago, and respect the spoiler line of a post.', short: 'tag spoilers' },
  { code: 'R9', title: 'No spam.', body: 'No ads, no self-promotion, no follow-for-follow, no repeated messages.', short: 'no spam' },
  { code: 'R10', title: "Respect the moderators' calls.", body: "Moderators are volunteer fans. Report, do not fight back. You can appeal any decision.", short: "respect the moderators' calls" },
];

/** Shown under the rules (plan 9.1, "How we enforce"). */
export const HOW_WE_ENFORCE =
  'A first minor slip gets a warning; then a 24-hour mute, a 7-day mute, a 30-day space ban. Serious harm (R3 information, R4, threats, targeting a minor) means removal and a ban at once, and the owner is told. Every decision comes with the rule and the reason, and every decision can be appealed for 6 months.';

const BY_CODE = new Map<string, RuleText>(COMMUNITY_RULES.map((r) => [r.code, r]));

export function ruleText(code: RuleCode | null | undefined): RuleText | null {
  return code ? (BY_CODE.get(code) ?? null) : null;
}

/** The line of a notice: "Rule R2: talk about the work, not the private life." Space rules and the law have their own lines. */
export function ruleLine(code: RuleCode | null | undefined): string | null {
  if (!code) return null;
  if (code === 'LAW') return 'The law: this content was illegal.';
  if (code === 'S1' || code === 'S2' || code === 'S3') return `Space rule ${code}.`;
  const r = ruleText(code);
  if (!r) return null;
  const s = r.short;
  return `Rule ${code}: ${s.charAt(0)}${s.slice(1)}.`;
}

/** The anchor of a rule on /community/rules (`#r2`). */
export const ruleAnchor = (code: RuleCode): string => `#${code.toLowerCase()}`;
