// UX-1 T5 (prototype C, "/groups"): the "Find a group" field and the generation chips of kpopquiz.org/groups. Pure, client-safe:
// the page passes every visible group with its recorded generation and its aliases, the island narrows the list in the browser.
// The field reads the same alias key as /search (lib/search/group-match.ts, T1): "svt" finds SEVENTEEN. The chips replace the
// directory's generation line and keep its counters (lib/ux-v1/p3/model.ts directoryStats): a chip lists the groups with a quiz
// whose recorded generation is that one, so its number and its list always agree. Groups with no recorded generation are only
// under All (rulebook 5.6: never guessed).

import { compareGroupNames } from '@/lib/groups/sort-key';
import { quizzesLabel } from '@/lib/ux-v1/p3/model';

import { findGroups } from './group-match';

import type { GroupAlias } from './group-match';
import type { DirectoryStats, IndexGroup } from '@/lib/ux-v1/p3/model';

export interface FinderGroup extends IndexGroup {
  /** The rows of public.group_aliases for this group (none until the owner applies UX-1-T1-aliases.sql). */
  aliases?: GroupAlias[];
}

export interface GenChip {
  /** The recorded value ("3rd Gen"), the filter key. */
  gen: string;
  /** "3rd gen", as the prototype writes it. */
  label: string;
  /** Groups with a quiz in that generation (the directory's counter). */
  n: number;
}

export interface FinderRow {
  group: FinderGroup;
  /** "15 quizzes · Also known as SVT", "1 quiz", "No quiz yet". */
  line: string;
}

export interface FinderView {
  /** False: nothing typed and All on, the page shows Most played and the full A to Z. */
  narrowed: boolean;
  rows: FinderRow[];
  /** "1 group", "13 groups". */
  count: string;
}

/** The chips after All, one per generation the directory counts, in its order. */
export function genChips(d: DirectoryStats): GenChip[] {
  return d.gens.map((x) => ({ gen: x.gen, label: x.gen.replace(/ Gen$/, ' gen'), n: x.n }));
}

/** A row's second line: the quiz count, then the alias that matched when it is another name of the group (not its fandom). */
export function finderLine(g: FinderGroup, alias: GroupAlias | null): string {
  const count = g.quizzes > 0 ? quizzesLabel(g.quizzes) : 'No quiz yet';
  return alias && alias.kind !== 'fandom' ? `${count} · Also known as ${alias.alias}` : count;
}

/** "1 group", "13 groups". */
export function groupsCount(n: number): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'group' : 'groups'}`;
}

/**
 * What the island shows for a query and a chip (null: All). A chip keeps the groups with a quiz of that generation, A to Z; a
 * query ranks them as /search does (exact, prefix, contains, then the most quizzes), aliases included, and falls back to the one
 * closest name when nothing matches (a typo, "seventen").
 */
export function finderView(groups: readonly FinderGroup[], query: string, gen: string | null): FinderView {
  const q = query.trim();
  if (!q && !gen) return { narrowed: false, rows: [], count: groupsCount(groups.length) };
  const pool = gen ? groups.filter((g) => g.quizzes > 0 && g.generation === gen) : [...groups];
  const rows: FinderRow[] = q
    ? findGroups(pool, q, Math.max(pool.length, 1)).hits.map((h) => ({ group: h.group, line: finderLine(h.group, h.alias) }))
    : pool.sort((a, b) => compareGroupNames(a.name, b.name)).map((g) => ({ group: g, line: finderLine(g, null) }));
  return { narrowed: true, rows, count: groupsCount(rows.length) };
}
