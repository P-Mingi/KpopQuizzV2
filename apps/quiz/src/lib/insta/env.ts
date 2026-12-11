// INSTA-1 lane D: the ONLY module that reads INSTA_ACCESS_TOKEN and INSTA_IG_USER_ID (a grep gate checks it). The token is set by the owner in Vercel
// (Sensitive, Production only). It is never logged, never returned, never put in a URL: it travels in an Authorization header. Every error text built
// from a Meta answer goes through redact() with `instaSecrets()` so even an echoed token is removed.
//
// Plain (non secret) settings are read here too, so the other lane D modules never touch process.env themselves.

const TOKEN_KEY = 'INSTA_ACCESS_TOKEN';
const USER_KEY = 'INSTA_IG_USER_ID';

function clean(v: string | undefined): string | null {
  const t = (v ?? '').trim();
  return t === '' ? null : t;
}

/** True when the token is set. Never returns it. */
export function hasInstaToken(): boolean {
  return clean(process.env[TOKEN_KEY]) !== null;
}

/** The Instagram professional account id, digits only (it is an id, not a secret, but only this module reads it). null when unset or malformed. */
export function instaIgUserId(): string | null {
  const v = clean(process.env[USER_KEY]);
  return v !== null && /^[0-9]{5,30}$/.test(v) ? v : null;
}

/** The header Meta gets. Only the Meta client calls this. null when no token is set. */
export function instaAuthHeader(): string | null {
  const t = clean(process.env[TOKEN_KEY]);
  return t === null ? null : `Bearer ${t}`;
}

/** The values redact() must remove from any text (the token and the account id). Empty strings are never returned. */
export function instaSecrets(): string[] {
  return [clean(process.env[TOKEN_KEY]), clean(process.env[USER_KEY])].filter((s): s is string => s !== null);
}

/** INSTA_GRAPH_VERSION: the Graph API version in the path. Default v23.0 (the dashboard shows the current one; the owner may set another). */
export function instaGraphVersion(): string {
  const v = clean(process.env.INSTA_GRAPH_VERSION);
  return v !== null && /^v[0-9]{1,2}\.[0-9]$/.test(v) ? v : 'v23.0';
}

/** INSTA_TOKEN_SET_ON: the day (YYYY-MM-DD) the owner generated the token. Plain. null when unset or not a date. */
export function instaTokenSetOnEnv(): string | null {
  const v = clean(process.env.INSTA_TOKEN_SET_ON);
  return v !== null && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : null;
}

/** VERCEL_ENV === 'production': preview builds never call Meta. */
export function isProductionDeploy(): boolean {
  return process.env.VERCEL_ENV === 'production';
}
