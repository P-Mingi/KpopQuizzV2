// INSTA-1 lane D: the alerts. They are insta_log lines with outcome 'fail' and detail.alert = a code; the panel (lane C) shows them and the banner
// reads the token ones. No message leaves the site (no mail, no webhook): the owner reads the panel. Codes only, never a caption, a URL or a token.
import { logRun } from '../store';

import type { LogKind } from '../contract';
import type { Db } from '../store';

export const ALERT_CODES = [
  'publish_failed', 'missed_slot', 'media_missing', 'media_hash_mismatch', 'rights_refused', 'caption_refused', 'quota_low', 'container_error',
  'token_age_45', 'token_age_52', 'token_expired', 'token_check_failed', 'token_date_missing',
] as const;
export type AlertCode = (typeof ALERT_CODES)[number];

export async function recordAlert(db: Db, a: { runId: string; kind: LogKind; code: AlertCode; postId?: number | null; detail?: Record<string, unknown> }, secrets: readonly string[] = []): Promise<void> {
  await logRun(db, { runId: a.runId, kind: a.kind, outcome: 'fail', postId: a.postId ?? null, detail: { ...(a.detail ?? {}), alert: a.code } }, secrets);
}

// ---------- the token (I3 6.4) ----------

/** Meta's dashboard tokens last 60 days. */
export const TOKEN_LIFETIME_DAYS = 60;
export const TOKEN_WARN_DAY = 45;
export const TOKEN_RED_DAY = 52;

export interface TokenAge {
  /** Days since the token was generated (J+N), null when the date is unknown. */
  days: number | null;
  daysLeft: number | null;
  level: 'unknown' | 'ok' | 'warn' | 'red' | 'expired';
}

export function tokenAge(setOn: string | null, now: Date): TokenAge {
  if (!setOn) return { days: null, daysLeft: null, level: 'unknown' };
  const t = Date.parse(`${setOn.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(t)) return { days: null, daysLeft: null, level: 'unknown' };
  const days = Math.floor((now.getTime() - t) / 86_400_000);
  const daysLeft = TOKEN_LIFETIME_DAYS - days;
  const level = days >= TOKEN_LIFETIME_DAYS ? 'expired' : days >= TOKEN_RED_DAY ? 'red' : days >= TOKEN_WARN_DAY ? 'warn' : 'ok';
  return { days, daysLeft, level };
}

/** The alert a token state calls for, or null. token_ok false (the account read failed) is an alert at any age. */
export function tokenAlertCode(age: TokenAge, tokenOk: boolean | null): AlertCode | null {
  if (tokenOk === false) return age.level === 'expired' ? 'token_expired' : 'token_check_failed';
  if (age.level === 'expired') return 'token_expired';
  if (age.level === 'red') return 'token_age_52';
  if (age.level === 'warn') return 'token_age_45';
  if (age.level === 'unknown') return 'token_date_missing';
  return null;
}
