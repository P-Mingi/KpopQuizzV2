// COMMUNITY-1, lane C (CMC). A small strict body validator for the community routes (no new dependency: the repo has no zod).
// `obj` refuses any key it does not list (a URL or a `src` sent with a GIF is `bad_shape`, never ignored).

export type Res<T> = { ok: true; v: T } | { ok: false };
export interface P<T> { parse(v: unknown): Res<T>; optional?: boolean }

const ok = <T>(v: T): Res<T> => ({ ok: true, v });
const bad: Res<never> = { ok: false };

export const str = (o: { min?: number; max?: number; re?: RegExp } = {}): P<string> => ({
  parse: (v) => (typeof v === 'string' && v.length >= (o.min ?? 0) && v.length <= (o.max ?? 100000) && (!o.re || o.re.test(v)) ? ok(v) : bad),
});
export const int = (o: { min?: number; max?: number } = {}): P<number> => ({
  parse: (v) => (typeof v === 'number' && Number.isInteger(v) && v >= (o.min ?? -2147483648) && v <= (o.max ?? 9007199254740991) ? ok(v) : bad),
});
export const bool: P<boolean> = { parse: (v) => (typeof v === 'boolean' ? ok(v) : bad) };
export const lit = <T extends string | number | boolean>(x: T): P<T> => ({ parse: (v) => (v === x ? ok(x) : bad) });
export const oneOf = <T extends string>(vals: readonly T[]): P<T> => ({ parse: (v) => (typeof v === 'string' && (vals as readonly string[]).includes(v) ? ok(v as T) : bad) });
export const uuid: P<string> = str({ re: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i });
export const iso: P<string> = { parse: (v) => (typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? ok(v) : bad) };

export const opt = <T>(p: P<T>): P<T | undefined> => ({ parse: (v) => (v === undefined ? ok(undefined) : p.parse(v)), optional: true });
export const nullable = <T>(p: P<T>): P<T | null> => ({ parse: (v) => (v === null ? ok(null) : p.parse(v)) });
export const arr = <T>(p: P<T>, o: { min?: number; max?: number } = {}): P<T[]> => ({
  parse: (v) => {
    if (!Array.isArray(v) || v.length < (o.min ?? 0) || v.length > (o.max ?? 1000)) return bad;
    const out: T[] = [];
    for (const x of v) { const r = p.parse(x); if (!r.ok) return bad; out.push(r.v); }
    return ok(out);
  },
});
/** Any JSON value the callee validates itself (a post document goes to `validateDoc`). */
export const json: P<unknown> = { parse: (v) => ok(v) };

type Infer<S> = { [K in keyof S as S[K] extends P<infer T> ? (undefined extends T ? never : K) : never]: S[K] extends P<infer T> ? T : never }
  & { [K in keyof S as S[K] extends P<infer T> ? (undefined extends T ? K : never) : never]?: S[K] extends P<infer T> ? Exclude<T, undefined> : never };

export const obj = <S extends Record<string, P<unknown>>>(shape: S): P<Infer<S>> => ({
  parse: (v) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return bad;
    const src = v as Record<string, unknown>;
    for (const k of Object.keys(src)) if (!(k in shape)) return bad;
    const out: Record<string, unknown> = {};
    for (const [k, p] of Object.entries(shape)) {
      if (src[k] === undefined) { if (!p.optional) return bad; continue; }
      const r = p.parse(src[k]);
      if (!r.ok) return bad;
      out[k] = r.v;
    }
    return ok(out as Infer<S>);
  },
});

/** Parses JSON text of at most `maxBytes`. */
export function parseBody<T>(text: string, p: P<T>, maxBytes = 200_000): Res<T> {
  if (Buffer.byteLength(text, 'utf8') > maxBytes) return bad;
  let v: unknown;
  try { v = JSON.parse(text); } catch { return bad; }
  return p.parse(v);
}
