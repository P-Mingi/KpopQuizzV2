// ADSENSE-2 A4: how the Team accounts of the anime site (oq_creator_N and otakuquiz_team) are signed: "OtakuQuiz Team, <desk>", the desk of the
// series of the quiz. Computed here (the owner's desks.json, copied as data), nothing stored. These accounts have no public
// profile to link and nobody to follow. Null for everyone else and on the kpop build.

import { REGISTRY, SITE_ID } from '@/lib/site/registry';

const FALLBACK_DESK = 'Anime mix desk';

const DESKS: Readonly<Record<string, readonly string[]>> = {
  'Shonen action desk': ['naruto', 'one-piece', 'bleach', 'my-hero-academia', 'demon-slayer', 'jujutsu-kaisen', 'hunter-x-hunter', 'dragon-ball', 'black-clover', 'fairy-tail', 'one-punch-man', 'chainsaw-man', 'dandadan', 'kaiju-no-8', 'kagurabachi', 'sakamoto-days', 'mob-psycho-100', 'jojo', 'soul-eater', 'yu-yu-hakusho', 'rurouni-kenshin', 'katekyo-hitman-reborn', 'gintama', 'bobobo-bo-bo-bobo', 'tokyo-revengers', 'great-teacher-onizuka', 'fullmetal-alchemist'],
  'Dark and mystery desk': ['death-note', 'attack-on-titan', 'tokyo-ghoul', 'detective-conan', 'steins-gate', 'hellsing', 'blood-plus', 'wolfs-rain', 'vinland-saga'],
  'Fantasy and webtoon desk': ['frieren', 'solo-leveling', 'tower-of-god', 'omniscient-readers-viewpoint', 're-zero', 'that-time-i-got-reincarnated-as-a-slime', 'sword-art-online', 'slayers', 'dot-hack-sign', 'haibane-renmei', 'apothecary-diaries', 'dr-stone', 'kyo-kara-maoh'],
  'Romance and shojo desk': ['sailor-moon', 'fruits-basket', 'ouran-high-school-host-club', 'kaguya-sama-love-is-war', 'oshi-no-ko', 'violet-evergarden', 'fushigi-yugi', 'inuyasha', 'ranma', 'to-love-ru', 'saikano', 'bocchi-the-rock', 'spy-x-family', 'the-aquatope-on-white-sand'],
  'Sports desk': ['haikyu', 'blue-lock', 'slam-dunk', 'prince-of-tennis'],
  'Mecha and sci-fi desk': ['evangelion', 'gundam', 'code-geass', 'cowboy-bebop', 'ghost-in-the-shell', 'zoids', 'tenchi-muyo', 'star-blazers', 'eureka-seven', 'trigun', 'robotech', 'martian-successor-nadesico', 'banner-of-the-stars', 'last-exile', 'flcl', 'megaman-nt-warrior'],
  'Classics and games desk': ['yu-gi-oh', 'beyblade', 'pokemon', 'speed-racer', 'studio-ghibli'],
  'Anime mix desk': ['anime-mix'],
};

const DESK_OF = new Map(Object.entries(DESKS).flatMap(([desk, series]) => series.map((s) => [s, desk] as const)));

/** True for one of the Team accounts of the anime site, by its handle. */
export function isDeskAccount(username: string | null | undefined): boolean {
  return SITE_ID !== 'kpop' && /^(oq_creator_[0-9]+|otakuquiz_team)$/.test(username ?? '');
}

/** The byline of a Team quiz of this series, or null when the account is not a Team account of the anime site. */
export function deskByline(username: string | null | undefined, seriesSlug: string | null | undefined): string | null {
  return isDeskAccount(username) ? `${REGISTRY.anime.brand.name} Team, ${DESK_OF.get(seriesSlug ?? '') ?? FALLBACK_DESK}` : null;
}
