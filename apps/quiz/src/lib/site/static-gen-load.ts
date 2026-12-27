// Build load on the database (ORCH 26-12-I point 2, owner yes 26/12): the database is a Micro server (1 GB), and a
// production build with the Next defaults (cpus - 1 workers, 8 pages each) sent 5,000 to 13,000 requests a minute
// to it. The default here caps static generation at 2 workers of 2 pages, 4 pages at once.
// Rollback without a code change: set KPQ_STATIC_GEN=default on the Vercel project (Next's own defaults), or
// KPQ_STATIC_GEN=<workers>x<pages> (for example 3x2), each between 1 and 16.

export interface StaticGenLoad {
  cpus?: number;
  staticGenerationMaxConcurrency?: number;
}

export const STATIC_GEN_DEFAULT = { cpus: 2, staticGenerationMaxConcurrency: 2 } as const;

const PAIR = /^([0-9]{1,2})x([0-9]{1,2})$/;

/** The experimental keys for static generation, from KPQ_STATIC_GEN. An unreadable value keeps the cap (fail closed on load). */
export function staticGenLoad(raw: string | undefined): StaticGenLoad {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === 'default') return {};
  const m = PAIR.exec(v);
  if (m) {
    const cpus = Number(m[1]);
    const pages = Number(m[2]);
    if (cpus >= 1 && cpus <= 16 && pages >= 1 && pages <= 16) return { cpus, staticGenerationMaxConcurrency: pages };
  }
  return { ...STATIC_GEN_DEFAULT };
}
