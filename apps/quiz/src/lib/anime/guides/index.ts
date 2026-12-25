// ADSENSE-2 lot C: the 20 written series guides, one JSON file each (content/anime-guides), bundled at build time: no
// database read and no file read at render time. `published` is the day the guide goes live in production, set at merge
// time and never changed after. The slug list is GUIDE_SERIES (lib/anime/release/pages.ts), and a test holds the two equal.

import apothecaryDiaries from '@/content/anime-guides/apothecary-diaries.json';
import attackOnTitan from '@/content/anime-guides/attack-on-titan.json';
import bleach from '@/content/anime-guides/bleach.json';
import blueLock from '@/content/anime-guides/blue-lock.json';
import chainsawMan from '@/content/anime-guides/chainsaw-man.json';
import deathNote from '@/content/anime-guides/death-note.json';
import demonSlayer from '@/content/anime-guides/demon-slayer.json';
import dragonBall from '@/content/anime-guides/dragon-ball.json';
import frieren from '@/content/anime-guides/frieren.json';
import fullmetalAlchemist from '@/content/anime-guides/fullmetal-alchemist.json';
import haikyu from '@/content/anime-guides/haikyu.json';
import hunterXHunter from '@/content/anime-guides/hunter-x-hunter.json';
import jojo from '@/content/anime-guides/jojo.json';
import jujutsuKaisen from '@/content/anime-guides/jujutsu-kaisen.json';
import myHeroAcademia from '@/content/anime-guides/my-hero-academia.json';
import naruto from '@/content/anime-guides/naruto.json';
import onePiece from '@/content/anime-guides/one-piece.json';
import soloLeveling from '@/content/anime-guides/solo-leveling.json';
import spyXFamily from '@/content/anime-guides/spy-x-family.json';
import tokyoRevengers from '@/content/anime-guides/tokyo-revengers.json';

export interface GuideParagraph { readonly text: string; readonly sources: readonly string[] }
export interface GuideSection { readonly heading: string; readonly paragraphs: readonly GuideParagraph[] }
export interface GuideQuiz { readonly url: string; readonly title: string }
export interface Guide {
  readonly published: string;
  readonly slug: string;
  readonly title: string;
  readonly sections: readonly GuideSection[];
  readonly quizzes: readonly GuideQuiz[];
}

export const GUIDES: readonly Guide[] = [
  apothecaryDiaries,
  attackOnTitan,
  bleach,
  blueLock,
  chainsawMan,
  deathNote,
  demonSlayer,
  dragonBall,
  frieren,
  fullmetalAlchemist,
  haikyu,
  hunterXHunter,
  jojo,
  jujutsuKaisen,
  myHeroAcademia,
  naruto,
  onePiece,
  soloLeveling,
  spyXFamily,
  tokyoRevengers,
];

const BY_SLUG: ReadonlyMap<string, Guide> = new Map(GUIDES.map((g) => [g.slug, g]));

export function guideFor(seriesSlug: string): Guide | null {
  return BY_SLUG.get(seriesSlug) ?? null;
}
