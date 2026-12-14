// UX-1 Q9: the reads behind lib/groups/play-formats.ts that the hub does not already make. Each one fails closed (a failed read is no link,
// never a dead one) and is cached where it was already (unstable_cache in the functions it calls).
import { cardsBridgesKpopOn } from '@/lib/cards-bridge/flags';
import { getGroupBlindtestInfo } from '@/lib/db/queries/group-hub';
import { prettyPath } from '@/lib/name-all/round';
import { nameAllPageExists } from '@/lib/name-all/server';
import { getWmaGroupSlugs } from '@/lib/personality/data';
import { whichMemberPath } from '@/lib/personality/view';
import { getPlayableSongs } from '@/lib/ux-v1/p3/data';

import { alsoForLinks } from './play-formats';

import type { AlsoForLink } from './play-formats';

/**
 * The Cards door of one group, the link of the hub's Cards block (components/cards-bridge/cards-group.tsx): its binder section through the
 * signed-in jump (nofollow, as the block), else the whole binder. Null with the bridge off (no read, no import) or when the group has no card.
 * `hasCards`: the hub already knows (its Cards block rendered), so only the section is read.
 */
export async function groupCardsDoor(slug: string, hasCards?: boolean): Promise<{ href: string; nofollow: boolean } | null> {
  if (!cardsBridgesKpopOn()) return null;
  try {
    const [{ readGroupCards, readGroupCollection }, { BINDER_PATH, cardsHref }] = await Promise.all([
      import('@/lib/cards-bridge/group'),
      import('@/lib/cards-bridge/links'),
    ]);
    const [has, section] = await Promise.all([
      hasCards === true ? Promise.resolve(true) : readGroupCards(slug).then((c) => c.length > 0),
      readGroupCollection(slug).catch(() => null),
    ]);
    if (!has) return null;
    return section ? { href: cardsHref(`${BINDER_PATH}/${section}`), nofollow: true } : { href: cardsHref(BINDER_PATH), nofollow: false };
  } catch {
    return null;
  }
}

/** The "Also for {Group}:" links of a quiz page of this group (kpopquiz.org). Empty when the group has no other format. */
export async function loadAlsoFor(group: { id: number; slug: string; name: string }): Promise<AlsoForLink[]> {
  const [songs, info, nameAll, wma, cards] = await Promise.all([
    getPlayableSongs().then((m) => m[group.slug] ?? 0, () => 0),
    getGroupBlindtestInfo(group.id).catch(() => ({ qualifies: false, songs: 0 })),
    nameAllPageExists(group.slug),
    getWmaGroupSlugs(),
    groupCardsDoor(group.slug),
  ]);
  return alsoForLinks({
    slug: group.slug,
    name: group.name,
    quizzes: 0,
    blindtest: songs > 0 || info.qualifies,
    songs,
    nameAll: nameAll ? { href: prettyPath(group.slug), members: null } : null,
    whichMember: wma.includes(group.slug) ? { href: whichMemberPath(group.slug) } : null,
    cards,
  });
}
