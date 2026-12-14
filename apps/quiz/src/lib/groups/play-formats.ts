// UX-1 Q9 (prototype C, "Play BTS"): the ways to play one group, read by the hub's play row (components/group/ux-v1/play-row.tsx) and by
// the "Also for {Group}:" line of its quiz pages (components/quiz/ux-v1/also-for.tsx). A format is listed only when the game data has it,
// never from an HTTP status (prototype: no dead link): the blind test by the hub's own rule (playable songs, or a pool that fills a round),
// Name them all and Which member by the reads of the hub's "Ways to play" (lib/ux-v1/p3/growth-data.ts), the cards by the Cards block's
// own reads (lib/cards-bridge/group.ts, off with NET_CARDS_BRIDGES off). Pure: the reads are the caller's.
import { HUB_QUIZZES_ID } from '@/lib/ux-v1/p3/growth';
import { WMA_QUESTION_COUNT } from '@/lib/personality/parse';

export type PlayFormatKey = 'quizzes' | 'blindtest' | 'name-all' | 'which-member' | 'cards';

export interface PlayFormat {
  key: PlayFormatKey;
  href: string;
  /** The tile's bold line. */
  title: string;
  /** The tile's small line. */
  sub: string;
  /** The tile's accessible name: it carries the group (rulebook 8.2, "BTS blind test"). */
  label: string;
  /** A Bunnyverse page, reached through the signed-in jump (/auth/passport/out): a plain <a>, never a prefetched route. */
  external?: true;
  /** The binder section link of the Cards block is nofollow; the tile keeps it. */
  nofollow?: true;
}

export interface PlayFormatsInput {
  slug: string;
  name: string;
  /** Published quizzes of the group (the hub's count). 0 on a quiz page, which links its hub elsewhere. */
  quizzes: number;
  /** The hub's showBlindtest: playable songs, or a song pool that fills a round. */
  blindtest: boolean;
  /** Playable songs (0: not counted, the tile then reads "Songs"). */
  songs: number;
  /** Name them all, when its page exists; `members` = the roster it asks for (null: not read). */
  nameAll: { href: string; members: number | null } | null;
  /** Which member are you, when the group has its profiles. */
  whichMember: { href: string } | null;
  /** The group's cards on Bunnyverse, when the Cards bridge is on and the group has cards. */
  cards: { href: string; nofollow: boolean } | null;
}

const n = (v: number): string => v.toLocaleString('en-US');

/** Every format the group has, in the prototype's order: Quizzes, Blind test, Name them all, Which member?, Cards. */
export function playFormats(i: PlayFormatsInput): PlayFormat[] {
  const out: PlayFormat[] = [];
  if (i.quizzes > 0) {
    out.push({ key: 'quizzes', href: `#${HUB_QUIZZES_ID}`, title: 'Quizzes', sub: n(i.quizzes), label: `${i.name} quizzes, ${n(i.quizzes)}` });
  }
  if (i.blindtest) {
    const songs = i.songs > 0 ? `${n(i.songs)} ${i.songs === 1 ? 'song' : 'songs'}` : null;
    out.push({
      key: 'blindtest', href: `/blindtest/group-${i.slug}`, title: 'Blind test', sub: songs ?? 'Songs',
      label: songs ? `${i.name} blind test, ${songs}` : `${i.name} blind test`,
    });
  }
  // The hub's Ways to play lists Name them all from two members (lib/ux-v1/p3/growth.ts); a quiz page knows only that the page exists.
  if (i.nameAll && (i.nameAll.members === null || i.nameAll.members >= 2)) {
    out.push({
      key: 'name-all', href: i.nameAll.href, title: 'Name them all',
      sub: i.nameAll.members === null ? 'Members' : `${n(i.nameAll.members)} members`, label: `Name all ${i.name} members`,
    });
  }
  if (i.whichMember) {
    out.push({ key: 'which-member', href: i.whichMember.href, title: 'Which member?', sub: `${WMA_QUESTION_COUNT} questions`, label: `Which ${i.name} member are you?` });
  }
  if (i.cards) {
    out.push({
      key: 'cards', href: i.cards.href, title: 'Cards', sub: 'Bunnyverse', label: `${i.name} cards on Bunnyverse`, external: true,
      ...(i.cards.nofollow ? { nofollow: true as const } : {}),
    });
  }
  return out;
}

/** The hub's play row: two formats or more (one tile alone is the Start button's job), else none, as the hub's Ways to play. */
export function playRowFormats(i: PlayFormatsInput): PlayFormat[] {
  const all = playFormats(i);
  return all.length >= 2 ? all : [];
}

export interface AlsoForLink {
  href: string;
  text: string;
  external?: true;
  nofollow?: true;
}

/** The "Also for {Group}:" links of a quiz page: every format but the quizzes (the page links its hub as "{Group} quiz"). */
export function alsoForLinks(i: PlayFormatsInput): AlsoForLink[] {
  const TEXT: Record<Exclude<PlayFormatKey, 'quizzes'>, string> = {
    blindtest: `${i.name} blind test`,
    'name-all': 'Name them all',
    'which-member': 'Which member are you?',
    cards: 'Cards',
  };
  return playFormats({ ...i, quizzes: 0 }).flatMap((f) => (f.key === 'quizzes' ? [] : [{
    href: f.href, text: TEXT[f.key], ...(f.external ? { external: true as const } : {}), ...(f.nofollow ? { nofollow: true as const } : {}),
  }]));
}
