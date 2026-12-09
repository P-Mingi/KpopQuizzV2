// KpopCards (lot 5): the idol page /kpopcards/idol/<name>. An idol page opens when the player owns a card of that idol ("unlocked by a card"); the address is the
// slug of the stage name. Pure helpers over the slim catalog: find the idol, list its editions.
import { RARITIES } from './rules';

import type { Rarity } from './types';
import type { SlimCard, SlimCatalog } from './ui-types';

export const slugOf = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export interface IdolInfo { entity: string; name: string; group: string | null; debutYear: number | null; cards: SlimCard[]; editions: Partial<Record<Rarity, SlimCard>> }

/** The idol whose stage name has this slug (the first, when two idols share a name), with its cards by edition. null: no such idol in the catalog. */
export function findIdol(cat: Partial<Pick<SlimCatalog, 'retired'>> & Pick<SlimCatalog, 'cards'>, slug: string, has?: (n: number) => boolean): IdolInfo | null {
  const s = slugOf(slug);
  // Owner decision 2026-11-18: the cards the player owns that are out of packs belong to the idol's page (all of them when no player is asked: only to find the idol).
  const all = [...cat.cards, ...(cat.retired ?? []).filter((c) => !has || has(c.n))];
  const first = all.find((c) => c.kind === 'idol' && slugOf(c.name) === s);
  if (!first) return null;
  const cards = all.filter((c) => c.entity === first.entity).sort((a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity));
  const editions: Partial<Record<Rarity, SlimCard>> = {};
  for (const c of cards) editions[c.rarity] ??= c;
  return { entity: first.entity, name: first.name, group: first.group, debutYear: first.debutYear, cards, editions };
}

/** Unlocked once the player owns any card of the idol. */
export const idolUnlocked = (info: IdolInfo, has: (n: number) => boolean): boolean => info.cards.some((c) => has(c.n));

/** The quiz base of kpopquiz.org (the same one as lib/kpopcards/model.ts QUIZ_BASE; this file stays free of server code). */
const QUIZ = 'https://kpopquiz.org';
const quizId = (entity: string, name: string): string => { const id = entity.replace(/^[a-z]+:/, ''); return /^[a-z0-9-]+$/.test(id) ? id : slugOf(name); };

export interface IdolQuizLink { title: string; url: string; /** The button "Know {group}? Take the quiz". */ cta: string }

/** The quiz links of an idol page, from the public catalog alone (so a visitor who is not signed in sees them too): the idol's own page on kpopquiz.org,
 *  then its group's, and the contextual button of the page ("Know TWICE? Take the quiz"; a soloist gets its own). */
export function idolQuizLinks(cat: Pick<SlimCatalog, 'cards'>, info: IdolInfo): { links: IdolQuizLink[]; cta: { text: string; url: string } } {
  const own = { title: `${info.name} quizzes on kpopquiz.org`, url: `${QUIZ}/${quizId(info.entity, info.name)}`, cta: `Know ${info.name}? Take the quiz` };
  const links: IdolQuizLink[] = [own];
  if (!info.group) return { links, cta: { text: own.cta, url: own.url } };
  const g = cat.cards.find((c) => c.kind === 'group' && c.name === info.group);
  const url = `${QUIZ}/${g ? quizId(g.entity, g.name) : slugOf(info.group)}`;
  const grp = { title: `${info.group} quizzes on kpopquiz.org`, url, cta: `Know ${info.group}? Take the quiz` };
  links.push(grp);
  return { links, cta: { text: grp.cta, url } };
}

/** CARDS-WEEK1 point 7: the idol of an opening seen for the first time, for the "New to you: meet {name}" link. A row counts when it is a new idol card and the
 *  player owned no other card of that idol before this opening: the cards of the opening itself are left out of the count, so the answer is the same whether
 *  `owned` already holds them or not. null for a demo pack or when no idol is new. */
export function meetIdol(
  rows: readonly { isNew: boolean; card: Pick<SlimCard, 'n' | 'kind' | 'entity' | 'name'> }[],
  cards: readonly Pick<SlimCard, 'n' | 'entity'>[],
  owned: { has(n: number): boolean },
  demo: boolean,
): { name: string; href: string } | null {
  if (demo) return null;
  const fresh = new Set(rows.filter((r) => r.isNew).map((r) => r.card.n));
  for (const r of rows) {
    if (!r.isNew || r.card.kind !== 'idol') continue;
    if (cards.some((c) => c.entity === r.card.entity && owned.has(c.n) && !fresh.has(c.n))) continue;
    return { name: r.card.name, href: `/kpopcards/idol/${slugOf(r.card.name)}` };
  }
  return null;
}
