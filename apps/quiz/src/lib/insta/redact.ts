// INSTA-1: nothing secret reaches insta_log, last_error or the console. Every detail goes through redact() before it is stored.
// The secrets to remove are passed in by the caller (lane D reads the token in lib/insta/env.ts, the only reader).

const BEARER = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi;
const TOKEN_PAIR = /(access_token|token|client_secret|authorization)(["']?\s*[:=]\s*["']?)[^&\s"',}]+/gi;
const MASK = '[redacted]';

export function redactText(text: string, secrets: readonly string[] = []): string {
  let out = text;
  for (const s of secrets) if (s.length >= 6) out = out.split(s).join(MASK);
  return out.replace(BEARER, `Bearer ${MASK}`).replace(TOKEN_PAIR, `$1$2${MASK}`);
}

/** A deep copy with every string redacted and every key named like a secret blanked. Depth limited to 6. */
export function redact<T>(value: T, secrets: readonly string[] = [], depth = 0): T {
  if (typeof value === 'string') return redactText(value, secrets) as T;
  if (depth > 6 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, secrets, depth + 1)) as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = /token|secret|password|authorization|api_?key/i.test(k) ? MASK : redact(v, secrets, depth + 1);
  }
  return out as T;
}

/** A last_error: redacted and cut to the 500 characters the column allows. */
export function errorText(err: unknown, secrets: readonly string[] = []): string {
  const raw = err instanceof Error ? err.message : String(err);
  return redactText(raw, secrets).slice(0, 500);
}
