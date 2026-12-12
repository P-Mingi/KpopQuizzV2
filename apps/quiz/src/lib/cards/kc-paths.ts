// KpopCards: every address of the site in one place (bunnyverse.org/kpopcards, a site inside Bunnyverse). The pages, the top bar, the redirections
// from the old /cards addresses and the hub route map (lib/site/registry.ts CARDS_PATHS) all read it, so an address is spelled once.
export const KC = '/kpopcards';

/** The themes of "Choose your pack" and of /kpopcards/open/<theme>, in the order the shelf shows them. */
export const THEME_IDS = ['all', 'girls', 'boys', 'solo'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const kcPath = {
  lobby: KC,
  collection: `${KC}/collection`,
  group: (slug: string): string => `${KC}/collection/${encodeURIComponent(slug)}`,
  card: (num: string): string => `${KC}/c/${encodeURIComponent(num)}`,
  idol: (name: string): string => `${KC}/idol/${encodeURIComponent(name)}`,
  missions: `${KC}/missions`,
  ranking: `${KC}/ranking`,
  player: (nick: string): string => `${KC}/u/${encodeURIComponent(nick)}`,
  odds: `${KC}/odds`,
  help: `${KC}/help`,
  credits: `${KC}/credits`,
  report: `${KC}/report`,
  // CARDS-UPGRADE-1 (hour 0, upgrade-contract.ts UPGRADE_PAGES): the group pack (/open/group) and Open all of 2 to 5 packs; 1 and 5 give the same address as before.
  open: (theme: ThemeId | 'daily' | 'bonus' | 'group', packs: 1 | 2 | 3 | 4 | 5 = 1): string => `${KC}/open/${theme}${packs > 1 ? `?packs=${packs}` : ''}`,
  /** CARDS-UPGRADE-1: the landing of an invite link (NET_CARDS_INVITES; lane C's page, never indexed). */
  add: (code: string): string => `${KC}/add/${encodeURIComponent(code)}`,
  /** CARDS-UPGRADE-1: the wishlist page (NET_CARDS_COLLECTOR; lane D's page, never indexed). */
  wishlist: `${KC}/wishlist`,
} as const;

/**
 * The route patterns of the hub (the same list as CARDS_PATHS of lib/site/registry.ts; lib/cards/kc-pages.test.ts keeps the two equal) for KpopCards (lib/site/registry.ts hubRouteAllow reads this). The old /cards tree is in too: its pages only
 * redirect (permanently) to the address above, so the old links and bookmarks keep working.
 */
export const KC_ROUTE_PATTERNS: readonly string[] = [
  KC, `${KC}/open/{theme}`, `${KC}/collection`, `${KC}/collection/{group}`, `${KC}/c/{num}`, `${KC}/idol/{name}`,
  `${KC}/missions`, `${KC}/ranking`, `${KC}/u/{nickname}`, `${KC}/odds`, `${KC}/help`, `${KC}/credits`, `${KC}/report`,
  // CARDS-UPGRADE-1 (hour 0): the invite landing and the wishlist page; a flag off answers 404 from the page itself
  `${KC}/add/{code}`, `${KC}/wishlist`,
  '/cards', '/cards/**',
];

/** Where an old /cards path goes (permanent redirect). Unknown sub-paths go to the lobby. */
export function oldCardsTarget(segments: readonly string[]): string {
  const [a, b] = segments;
  if (!a) return KC;
  if (a === 'binder') return kcPath.collection;
  if (a === 'help') return kcPath.help;
  if (a === 'report') return kcPath.report;
  if (a === 'c' && b) return kcPath.card(b);
  return KC;
}
