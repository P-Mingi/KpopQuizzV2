// COMMUNITY-1, lane C (CMC). The few checks lane C's bodies need that lane D's `shape.ts` does not have, written on its primitives (`Check<T>`), so there is one
// validator in the tree: a string that matches a pattern, a UUID, an ISO time, and the step from request text to a parsed body (size cap, JSON, strict parse).
// Listed for lane D (docs/o1/requests/CMC.md R-C-18): if shape.ts gains them, this file goes.

import { str } from './shape';

import type { Check } from './shape';

/** A string of `min` to `max` characters that matches `re`. */
export const pattern = (re: RegExp, min = 0, max = 100_000): Check<string> => {
  const len = str(min, max);
  return (v): v is string => len(v) && re.test(v);
};
export const uuid: Check<string> = pattern(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 36, 36);
export const isoTime: Check<string> = (v): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));

/** Request text to a parsed body: at most `maxBytes`, valid JSON, then the strict parser (null = `bad_shape`). */
export function parseJsonBody<T>(text: string, parser: (raw: unknown) => T | null, maxBytes = 200_000): { ok: true; v: T } | { ok: false } {
  if (Buffer.byteLength(text, 'utf8') > maxBytes) return { ok: false };
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false }; }
  const v = parser(raw);
  return v === null ? { ok: false } : { ok: true, v };
}

/** A strict `obj(...)` parser used as a field of another object (the nested object is kept as it came, already checked). */
export const nested = <T>(parser: (raw: unknown) => T | null): Check<T> => (v): v is T => parser(v) !== null;
