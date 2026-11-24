// A tiny strict validator for route bodies (the repo has no zod, and no new dependency is allowed). `obj(spec)` returns a parser:
// every key of the spec is checked, a key outside the spec makes the body invalid (strict), `null` means `400 bad_shape`.
// Lane D (CMD).

export type Check<T> = (v: unknown) => v is T;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const str = (min = 0, max = 100_000): Check<string> => (v): v is string => typeof v === 'string' && v.length >= min && v.length <= max;
export const int = (min = -Infinity, max = Infinity): Check<number> => (v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
export const bool: Check<boolean> = (v): v is boolean => typeof v === 'boolean';
export const lit = <T extends string | number | boolean>(...vals: T[]): Check<T> => (v): v is T => vals.includes(v as T);
export const arr = <T>(item: Check<T>, min = 0, max = 1000): Check<T[]> => (v): v is T[] => Array.isArray(v) && v.length >= min && v.length <= max && v.every(item);
export const opt = <T>(c: Check<T>): Check<T | undefined> => (v): v is T | undefined => v === undefined || c(v);
export const nullable = <T>(c: Check<T>): Check<T | null> => (v): v is T | null => v === null || c(v);
export const any: Check<unknown> = (_v): _v is unknown => true;

type Spec = Record<string, Check<unknown>>;
type Out<S extends Spec> = { [K in keyof S]: S[K] extends Check<infer T> ? T : never };

/** A strict object parser. Optional keys use `opt(...)` and may be missing. */
export function obj<S extends Spec>(spec: S): (raw: unknown) => Out<S> | null {
  return (raw: unknown): Out<S> | null => {
    if (!isObj(raw)) return null;
    for (const k of Object.keys(raw)) if (!(k in spec)) return null;
    for (const [k, c] of Object.entries(spec)) if (!c(raw[k])) return null;
    return raw as Out<S>;
  };
}
