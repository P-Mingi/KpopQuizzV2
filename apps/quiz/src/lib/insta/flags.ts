// INSTA-1: the switches of the Instagram lot. All read at call time on the server, all off (or safe) by default.
// Documented in docs/o1/contracts/flags-env.md, section "INSTA-1". The Instagram token is NOT read here: lane D reads it in lib/insta/env.ts only.
import { SITE_ID, flagOn } from '@/lib/site/registry';

import type { SiteId } from '@/lib/site/types';

/** INSTA_ENABLED: the panel and the crons. kpopquiz.org only. */
export function instaEnabledFrom(value: string | undefined, site: SiteId): boolean {
  return site === 'kpop' && flagOn(value);
}
export const instaEnabled = (): boolean => instaEnabledFrom(process.env.INSTA_ENABLED, SITE_ID);

/** BIRTHDAYS_IMPORT: the weekly birthday import. Needs INSTA_ENABLED too. */
export function birthdaysImportOn(): boolean {
  return instaEnabled() && flagOn(process.env.BIRTHDAYS_IMPORT);
}

/** INSTA_MODE: 'kit' (default, Meta never called) or 'api'. Anything else is 'kit'. */
export function instaMode(value: string | undefined = process.env.INSTA_MODE): 'kit' | 'api' {
  return value === 'api' ? 'api' : 'kit';
}

/** INSTA_DRY_RUN: on unless the value is exactly '0'. The settings row can force a dry run too (insta_settings.dry_run): either one is enough. */
export function dryRunEnv(value: string | undefined = process.env.INSTA_DRY_RUN): boolean {
  return value !== '0';
}
export function dryRun(settingsDryRun: boolean, value: string | undefined = process.env.INSTA_DRY_RUN): boolean {
  return dryRunEnv(value) || settingsDryRun;
}

/** INSTA_AI_DRAFTS: the AI title and summary drafts for articles (the owner's decision of 2026-12-07 turns it on at the merge). */
export const aiDraftsOn = (): boolean => flagOn(process.env.INSTA_AI_DRAFTS);

/** INSTA_AI_MONTHLY_CAP in USD, 5 by default. A missing, negative or non-numeric value gives 5. */
export function aiMonthlyCap(value: string | undefined = process.env.INSTA_AI_MONTHLY_CAP): number {
  const n = value === undefined || value.trim() === '' ? NaN : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 5;
}

/** INSTA_HANDLE: the account name, chosen by the owner. The visuals say "kpopVerse", never the handle. */
export const instaHandle = (): string | null => {
  const v = (process.env.INSTA_HANDLE ?? '').trim().replace(/^@/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : null;
};
