// CM-2 (D5): "nobody is on duty" replaces "outside the day hours of Paris" as the engine's `night`. The state is `cm_coverage()` of the database
// (a moderator clicked "I'm on duty" or opened the queue in the last 15 minutes). Pure: the server reads the state and passes it in; nothing is read here.
// Anything that is not a clear `staffed: true` is read as unstaffed, so an unreadable state keeps P0 and P1 flags held (never "always staffed").

/** What `cm_coverage()` answers. Only `staffed` is read by the engine; the other two are for the console. */
export interface Coverage {
  staffed: boolean;
  mode: string;
  last_seen_at: string | null;
}

/** The answer of `cm_coverage()`, or null when it is missing, malformed or not an object. */
export function parseCoverage(raw: unknown): Coverage | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const x = raw as Record<string, unknown>;
  if (typeof x.staffed !== 'boolean') return null;
  return {
    staffed: x.staffed,
    mode: typeof x.mode === 'string' ? x.mode : 'presence',
    last_seen_at: typeof x.last_seen_at === 'string' ? x.last_seen_at : null,
  };
}

/** The engine's `night` flag: true unless a moderator is clearly on duty. Null (unreadable) is unstaffed. */
export function unstaffed(coverage: Coverage | null): boolean {
  return coverage?.staffed !== true;
}
