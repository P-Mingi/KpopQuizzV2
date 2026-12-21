// CHANTIER-1 lot T1: the variables a production build of each site cannot live without. Each of them, when it is missing or
// wrong, takes pages away without failing the build (docs/chantier/SEO_TECH_AUDIT.md 2.2, 2.4, 4.4, 4.5, 6.1):
//   kpop   NEXT_PUBLIC_UX_V1 or NEXT_PUBLIC_UX_V12 off: 14 public page families answer 404 (lib/route-allowlist.ts).
//          NEXT_PUBLIC_SITE_URL other than https://kpopquiz.org: every canonical moves (app/layout.tsx), and the sign-in
//          links, which add a path to it as it is written, break (a final slash or a space is enough).
//   hub    NET_INDEXING off: the whole site says noindex, nofollow (lib/site/indexing.ts). NET_CARDS off: the card pages answer
//          404 (lib/site/registry.ts). PRIVATE_LAUNCH unset: the Coming soon gate closes for everyone
//          (lib/private-launch/config.ts). NET_LAUNCH_DATE missing: the privacy page cannot print its date.
//   anime  NET_INDEXING off: the whole site says noindex, nofollow.
// The rules apply to a production build on Vercel only (VERCEL=1 and VERCEL_ENV=production): previews, local builds, CI and tests
// never see them. A failed production build leaves the deployment that is live in place.
//
// Two laws of this file (owner, 2026-12-20: several of these variables are stored as Secret on Vercel, their value cannot be
// read back in the dashboard):
//   1. NOTHING a variable holds is ever returned or printed, in any branch. A message names the variable and the project.
//      The only project names that can appear are the three written below.
//   2. A value is read EXACTLY as the application reads it, no kinder: a flag is on when it is the string 1 or true, with no
//      space around (lib/site/registry.ts flagOn), so a value the application treats as off never passes here.
// This module imports nothing at run time, on purpose: lib/site/registry.ts throws while it loads when the site id is not
// one it knows, and prints that value. prod-env-guard.test.ts checks that the three readers below agree with the application's.

import type { SiteId } from './types';

export type GuardEnv = Readonly<Record<string, string | undefined>>;

/** The Vercel project of each site (the names scripts/vercel-ignore-build.sh already goes by). */
export const PROJECT_SITE: Readonly<Record<string, SiteId>> = { kpopquiz: 'kpop', otakuquiz: 'anime', fandomverse: 'hub' };

/** The only value NEXT_PUBLIC_SITE_URL may have on the kpop production build, character for character. */
export const KPOP_ORIGIN = 'https://kpopquiz.org';

/** The variable that waives named rules, for a state the owner wants on purpose (a site closed again): names separated by commas. */
export const WAIVE_ENV = 'PROD_ENV_GUARD_WAIVE';

/** The variable a wrong site is reported under. It is never waived: a build of the wrong site is not a state anyone wants. */
export const SITE_ID_ENV = 'NEXT_PUBLIC_SITE_ID';

/** A flag as the application reads it (lib/site/registry.ts flagOn). */
export const guardFlagOn = (value: string | undefined): boolean => value === '1' || value === 'true';

/** NET_LAUNCH_DATE as the application reads it (lib/site/indexing.ts parseLaunchDate): a real day written YYYY-MM-DD, or null. */
export function guardLaunchDate(raw: string | undefined): string | null {
  const hit = /^(\d{4})-(\d{2})-(\d{2})$/.exec((raw ?? '').trim());
  if (!hit) return null;
  const [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${hit[1]}-${hit[2]}-${hit[3]}` : null;
}

/** The site a build resolves to, as lib/site/registry.ts resolveSiteId does, without throwing: 'unknown' and 'disagree' are its two errors. */
export function guardSiteId(env: GuardEnv): SiteId | 'unknown' | 'disagree' {
  const pub = env.NEXT_PUBLIC_SITE_ID?.trim() || '';
  const alias = env.SITE_ID?.trim() || '';
  if (pub && alias && pub !== alias) return 'disagree';
  const v = pub || alias || 'kpop';
  return v === 'kpop' || v === 'anime' || v === 'hub' ? v : 'unknown';
}

export interface GuardProblem {
  /** The variable to fix. */
  readonly name: string;
  /** What it must be and what breaks otherwise. Never a value. */
  readonly message: string;
}

export interface GuardResult {
  /** False when no rule was checked; `why` says the reason. */
  readonly applies: boolean;
  readonly why: string;
  /** The site whose rules were checked: the project's when the project is known, else the one the build resolves to. */
  readonly site: SiteId | null;
  /** The Vercel project to fix, one of the three names of PROJECT_SITE. */
  readonly project: string | null;
  /** The variables checked for this site. */
  readonly checked: readonly string[];
  readonly problems: readonly GuardProblem[];
  /** Problems the waiver silenced. */
  readonly waived: readonly GuardProblem[];
  /** How many names of the waiver match no rule of this site (a typo waives nothing). A count: the names are never returned. */
  readonly unknownWaivers: number;
  /** Things accepted that the owner should still see in the log. */
  readonly notes: readonly string[];
}

/** The Vercel project that builds a site: the name the owner looks for in the dashboard. */
export function projectOf(site: SiteId): string {
  return Object.entries(PROJECT_SITE).find(([, s]) => s === site)?.[0] ?? site;
}

function rulesOf(site: SiteId, env: GuardEnv, today: string): { checked: string[]; problems: GuardProblem[]; notes: string[] } {
  const problems: GuardProblem[] = [];
  const notes: string[] = [];
  const add = (name: string, message: string | null): void => { if (message !== null) problems.push({ name, message }); };
  const mustBeOn = (name: string, breaks: string): void => add(name, guardFlagOn(env[name]) ? null : `must be 1 (exactly, no space): ${breaks}`);
  /** NET_INDEXING must be on, except before a launch day that is still ahead (the site is not open yet): said in a note. */
  const indexing = (): void => {
    if (guardFlagOn(env.NET_INDEXING)) return;
    const launch = guardLaunchDate(env.NET_LAUNCH_DATE);
    if (launch !== null && launch > today) { notes.push('NET_INDEXING is off and accepted: NET_LAUNCH_DATE is a day still ahead, the site is not open yet'); return; }
    add('NET_INDEXING', 'must be 1 (exactly, no space): without it every page of the site says noindex, nofollow');
  };
  if (site === 'kpop') {
    mustBeOn('NEXT_PUBLIC_UX_V1', 'without it the pages of the redesign answer 404 (/guess-the-kpop-song, /creators, /live, /join, /community and more)');
    mustBeOn('NEXT_PUBLIC_UX_V12', 'without it /name-all/[group], /personality/[group] and their short addresses answer 404');
    add('NEXT_PUBLIC_SITE_URL', env.NEXT_PUBLIC_SITE_URL === KPOP_ORIGIN ? null
      : `must be exactly ${KPOP_ORIGIN}, with no final slash and no space: another address moves every canonical, and the sign-in links are built from it as written`);
    return { checked: ['NEXT_PUBLIC_UX_V1', 'NEXT_PUBLIC_UX_V12', 'NEXT_PUBLIC_SITE_URL'], problems, notes };
  }
  if (site === 'hub') {
    indexing();
    mustBeOn('NET_CARDS', 'without it /kpopcards and /cards answer 404');
    add('PRIVATE_LAUNCH', (env.PRIVATE_LAUNCH ?? '').trim() !== '' ? null : 'must be set (0 opens the site): unset, a production build closes the site behind Coming soon for everyone');
    add('NET_LAUNCH_DATE', guardLaunchDate(env.NET_LAUNCH_DATE) !== null ? null : 'must be the launch day written YYYY-MM-DD, a real date: the privacy page prints it');
    return { checked: ['NET_INDEXING', 'NET_CARDS', 'PRIVATE_LAUNCH', 'NET_LAUNCH_DATE'], problems, notes };
  }
  indexing();
  return { checked: ['NET_INDEXING'], problems, notes };
}

/** The check of one build. `today` is the day in UTC, YYYY-MM-DD. Never throws. */
export function prodEnvGuard(env: GuardEnv, today: string): GuardResult {
  const none = (why: string): GuardResult => ({ applies: false, why, site: null, project: null, checked: [], problems: [], waived: [], unknownWaivers: 0, notes: [] });
  if (!(env.VERCEL === '1' && env.VERCEL_ENV === 'production')) return none('not a production build on Vercel');
  const named = (env.VERCEL_PROJECT_NAME ?? '').trim().toLowerCase();
  if (named !== '' && !Object.hasOwn(PROJECT_SITE, named)) return none('a Vercel project that has no rule here');
  const built = guardSiteId(env);
  const expected: SiteId | null = named !== '' ? PROJECT_SITE[named]! : built === 'unknown' || built === 'disagree' ? null : built;
  const sitePhrase = `${SITE_ID_ENV} (or its alias SITE_ID)`;
  const idProblem: GuardProblem | null =
    built === 'disagree' ? { name: SITE_ID_ENV, message: `and SITE_ID name two different sites: set ${expected ? `both to ${expected}, or one only` : 'one of kpop, anime, hub'}` }
    : built === 'unknown' ? { name: SITE_ID_ENV, message: `must be ${expected ?? 'kpop, anime or hub'}: ${sitePhrase} names no site the application knows, the build cannot start` }
    : expected !== null && built !== expected ? { name: SITE_ID_ENV, message: `must be ${expected} on this project: as it is set, this build would be the ${built} site` }
    : null;
  if (expected === null) {
    return { applies: true, why: 'production build of a site that cannot be told', site: null, project: null, checked: [SITE_ID_ENV], problems: [idProblem!], waived: [], unknownWaivers: 0, notes: [] };
  }
  const project = named !== '' ? named : projectOf(expected);
  const { checked, problems: found, notes } = rulesOf(expected, env, today);
  const waiver = (env[WAIVE_ENV] ?? '').split(',').map((s) => s.trim()).filter((s) => s !== '');
  const known = new Set(checked);
  return {
    applies: true,
    why: `production build of the ${expected} site (Vercel project ${project})`,
    site: expected,
    project,
    checked,
    problems: [...(idProblem ? [idProblem] : []), ...found.filter((p) => !waiver.includes(p.name))],
    waived: found.filter((p) => waiver.includes(p.name)),
    unknownWaivers: waiver.filter((w) => !known.has(w)).length,
    notes,
  };
}

export interface GuardReport {
  /** The exit code of the build step: 1 fails the build. */
  readonly exit: 0 | 1;
  readonly lines: readonly { readonly level: 'log' | 'warn' | 'error'; readonly text: string }[];
}

/** What scripts/prod-env-guard.mts prints and how it exits. Every line is built from the fixed texts above: no content of a variable is in it. */
export function prodEnvGuardReport(env: GuardEnv, today: string): GuardReport {
  const result = prodEnvGuard(env, today);
  if (!result.applies) return { exit: 0, lines: [{ level: 'log', text: `prod-env-guard: nothing to check (${result.why})` }] };
  const lines: { level: 'log' | 'warn' | 'error'; text: string }[] = [];
  for (const w of result.waived) lines.push({ level: 'warn', text: `prod-env-guard: WAIVED by ${WAIVE_ENV}: ${w.name} ${w.message}` });
  if (result.unknownWaivers > 0) lines.push({ level: 'warn', text: `prod-env-guard: ${result.unknownWaivers} name(s) in ${WAIVE_ENV} match no rule of this site: they waive nothing` });
  for (const n of result.notes) lines.push({ level: 'warn', text: `prod-env-guard: ${n}` });
  if (result.problems.length === 0) {
    lines.push({ level: 'log', text: `prod-env-guard: OK, ${result.why}: ${result.checked.join(', ')}` });
    return { exit: 0, lines };
  }
  const where = result.project ? `the Production environment of the Vercel project ${result.project}` : 'the Production environment of this Vercel project';
  lines.push({ level: 'error', text: `prod-env-guard: FAIL, ${result.why}: ${result.problems.length} variable(s) to fix in ${where}:` });
  for (const p of result.problems) lines.push({ level: 'error', text: `  ${p.name} ${p.message}` });
  lines.push({ level: 'error', text: `The deployment that is live stays as it is. Fix the variable and redeploy. A value stored as Secret cannot be read back: write it again. A state wanted on purpose: ${WAIVE_ENV}=<names, comma separated> (never ${SITE_ID_ENV}).` });
  return { exit: 1, lines };
}
