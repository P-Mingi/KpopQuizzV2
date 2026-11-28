// SEO-2B, A4-04 (rulebook 1.4, 5.4): the facts a group hub may state in its opening line, checked between two sources.
//
// The generations file (lib/generations/group-generations.json) holds, for every act of the directory, the debut year and the agency its
// Wikipedia article names, and the Wikidata item that article links (written by a script, never typed). hub-intro-facts.cli.ts reads that
// Wikidata item and keeps a fact only when the two agree:
//   - the debut year, when the Wikidata inception (P571) or the start of the work period (P2031) falls in the same year;
//   - the agency, when every company the Wikipedia side names is one of the record labels (P264) of the item, by name or alias;
//   - the kind of act (girl group, boy band, duo, solo artist), from the instance of (P31) of the item.
// A fact the two sources do not both give is left out (rulebook 5.4: on conflict or thin sourcing, a vaguer true sentence). Pure module: no I/O.

export type ActKind = 'girl group' | 'boy band' | 'duo' | 'solo artist' | 'group';

/** One act as the CLI writes it to hub-intro-facts.json. */
export interface IntroFacts {
  kind: ActKind;
  /** The agency as Wikipedia names it, kept only when Wikidata lists it too. */
  agency: string | null;
  /** The debut year, kept only when Wikidata gives the same year. */
  debutYear: number | null;
  wikipedia: string;
  /** The Wikidata item, copied from the generations file (script-written). */
  wikidata: string;
}

/** What the CLI reads from one Wikidata item. */
export interface WikidataAct {
  /** English labels of the instance of (P31) values. */
  instanceOf: readonly string[];
  /** Years of the inception (P571) and work period start (P2031) values. */
  years: readonly number[];
  /** Every record label (P264): its English label and aliases. */
  labels: ReadonlyArray<{ label: string; aliases: readonly string[] }>;
}

/** The words a company name may carry or drop between two sources ("Big Hit Entertainment", "Big Hit Music"). */
const GENERIC = /\b(entertainment|music|company|records?|labels?|media|creative|group|inc|co|ltd|corporation)\b/g;

/** A company name reduced to its distinctive letters, for comparing two sources. */
export function labelKey(name: string): string {
  return name.toLowerCase().replace(/&/g, ' and ').replace(GENERIC, ' ').replace(/[^a-z0-9]/g, '');
}

/** True when every company of the Wikipedia agency ("WakeOne and Swing Entertainment") is a record label of the item. */
export function agencyAgrees(agency: string, labels: WikidataAct['labels']): boolean {
  const keys = new Set(labels.flatMap((l) => [l.label, ...l.aliases]).map(labelKey).filter(Boolean));
  const parts = agency.split(/\s+and\s+/i).map(labelKey).filter(Boolean);
  return parts.length > 0 && parts.every((p) => keys.has(p));
}

/** The kind of act from its instance of (P31) labels; "group" when none is specific. */
export function actKind(instanceOf: readonly string[]): ActKind {
  const set = new Set(instanceOf.map((s) => s.toLowerCase()));
  if (set.has('human')) return 'solo artist';
  if (set.has('girl group') || set.has('female idol group')) return 'girl group';
  if (set.has('boy band') || set.has('male idol group')) return 'boy band';
  if (set.has('musical duo')) return 'duo';
  return 'group';
}

/** The checked facts of one act: what the Wikipedia side and the Wikidata item both say. */
export function agreeFacts(gen: { debutYear: number; agency: string | null; wikipedia: string; wikidata: string }, wd: WikidataAct): IntroFacts {
  return {
    kind: actKind(wd.instanceOf),
    agency: gen.agency && agencyAgrees(gen.agency, wd.labels) ? gen.agency : null,
    debutYear: wd.years.includes(gen.debutYear) ? gen.debutYear : null,
    wikipedia: gen.wikipedia,
    wikidata: gen.wikidata,
  };
}
