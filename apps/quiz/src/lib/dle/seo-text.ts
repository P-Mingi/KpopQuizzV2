// SEO-LAUNCH-1 lane D: the words of the question sections and the opening sentences of a game page (RAPPORT agent 2 section 3 and 4), in the two languages. Pure, no I/O. Every time
// comes from the calendar of the game (day.ts), never typed. The answer of the day is never here: only what the page says about the rules, the reset and who makes the game.
import { gameCopy } from './copy';
import { YESTERDAY_GRACE_HOURS } from './day';
import { dleGame } from './games';
import { gameLabel } from './seo';
import { MAILBOX } from '../site/registry';

import type { DleGameId } from './games';
import type { DleLocale } from './types';

/** `link`: the words the answer begins with that the page links (rule 8.1: "Bunnyverse" of "Who makes ...?" goes to /about). The text of `a` stays plain. */
export interface DleQuestion { readonly q: string; readonly a: string; readonly link?: { readonly text: string; readonly href: string } }

/** The page about the maker of the games. It exists in English only, so the French answer links to it too. */
export const ABOUT_HREF = '/about';

const hhmm = (): string => `${String(YESTERDAY_GRACE_HOURS).padStart(2, '0')}:00 UTC`;

/**
 * The paragraph that opens "How to play": the secondary queries of the cluster the page owns, in plain sentences (one URL per cluster, rule 1). "A Wordle-style game" is written once, on
 * the page of Kpopdle, and never in a title, an H1 or a meta description.
 */
export function gameIntro(game: DleGameId, locale: DleLocale): string {
  const g = dleGame(game);
  const fr = locale === 'fr';
  if (game === 'kpopdle-idol') {
    return fr
      ? 'Kpopdle est un jeu kpop quotidien pour deviner une idol K-pop : chaque jour, tu cherches l\'idol du jour, la même pour tout le monde, avec des essais illimités. Une case compare un indice à la fois avec la réponse. Reviens le lendemain pour une nouvelle idol.'
      : 'Kpopdle is a daily kpop game and a K-pop idol guessing game: you guess the idol of the day, the same idol for everyone, with unlimited guesses. A Wordle-style game, it answers each guess with cells that compare one clue at a time. Come back the next day for a new idol.';
  }
  if (g.series) {
    const n = g.series.name;
    return fr
      ? `Otakudle ${n} est un jeu pour deviner un personnage de ${n} : chaque jour, tu cherches le personnage ${n} du jour, le même pour tout le monde, avec des essais illimités. Seuls des personnages de ${n} sont dans le jeu, et chaque case compare un indice à la fois avec la réponse.`
      : `Otakudle ${n} is a ${n} character guessing game: every day you guess the ${n} character of the day, the same character for everyone, with unlimited guesses. Only ${n} characters are in the game, and each guess answers with cells that compare one clue at a time.`;
  }
  return fr
    ? 'Otakudle est un jeu d\'anime quotidien pour deviner un personnage : chaque jour, tu cherches le personnage d\'anime du jour, le même pour tout le monde, avec des essais illimités. Le jeu a deux étapes : d\'abord l\'anime, puis le personnage parmi ceux de cet anime. Chaque essai répond par des cases qui comparent un indice à la fois, et aucun indice ne spoile l\'histoire.'
    : 'Otakudle is a daily anime game and an anime character guessing game: you guess the anime character of the day, the same character for everyone, with unlimited guesses. The game has two steps: first the anime, then the character among the characters of that anime. Each guess answers with cells that compare one clue at a time, and no clue spoils the story.';
}

/**
 * The questions of a game page, each answered in its first sentence (rule 3.2). No FAQPage markup goes with them. ADS-HUB AH2 (owner, 2026-12-22): three more,
 * an example game (made up, no real answer named), the hints and the streak, every value read from the game (its hints, their thresholds, the device history).
 * Pictures: the idol photos of Kpopdle are licensed and credited (lib/dle/idol-pictures.ts fails closed on a missing author or a licence that is not free). The anime character pictures
 * are not: since L38 (owner, 2026-11-23) they include official artwork that belongs to the studios, so the anime pages say whose they are and how to ask for a removal, never "licensed".
 */
export function gameQuestions(game: DleGameId, locale: DleLocale): readonly DleQuestion[] {
  const g = dleGame(game);
  const fr = locale === 'fr';
  const label = gameLabel(game);
  const kpop = g.universe === 'kpop';
  const sources = fr
    ? (kpop ? 'Les données viennent de Wikidata, de MusicBrainz et de sites officiels, et chaque photo est sous licence, et créditée quand sa licence le demande.'
      : g.series ? `Chaque colonne indique sa source dans le tableau de Comment jouer. Les images des personnages appartiennent à leurs ayants droit : pour en faire retirer une, écris à ${MAILBOX}.`
      : `Les données viennent de Wikidata et de Wikipedia. Les images des personnages appartiennent à leurs ayants droit : pour en faire retirer une, écris à ${MAILBOX}.`)
    : (kpop ? 'The data comes from Wikidata, MusicBrainz and official sites, and every photo is licensed, and credited where its licence asks for it.'
      : g.series ? `Each column lists its source in the table under How to play. Character pictures belong to their rights holders. To have one removed, write to ${MAILBOX}.`
      : `The data comes from Wikidata and Wikipedia. Character pictures belong to their rights holders. To have one removed, write to ${MAILBOX}.`);
  const grace = hhmm();
  const extra = moreQuestions(game, locale);
  if (fr) {
    return [
      { q: `Quand ${label} se réinitialise-t-il ?`, a: `${label} se réinitialise à minuit UTC. ${kpop ? 'Une nouvelle idol s\'ouvre' : 'Un nouveau personnage s\'ouvre'} à ce moment pour tout le monde, et la page affiche le compte à rebours.` },
      { q: 'Peut-on jouer les jours passés ?', a: `Non. ${label} n'a pas d'archive : chaque jour a ${kpop ? 'une idol' : 'un personnage'}, et seul ${kpop ? 'celle' : 'celui'} du jour se joue. Une partie commencée avant minuit UTC peut encore se finir jusqu'à ${grace}. À partir de ${grace}, la page montre ${kpop ? 'l\'idol' : 'le personnage'} d'hier${kpop ? '' : ', fermé par défaut pour ne rien spoiler'}.` },
      ...extra,
      { q: `Qui fait ${label} ?`, a: `Bunnyverse fait ${label}. C'est un jeu de fans non officiel, sans lien avec ${kpop ? 'les artistes ni leurs agences' : 'les studios ni les éditeurs des séries'}. ${sources}`, link: { text: 'Bunnyverse', href: ABOUT_HREF } },
    ];
  }
  return [
    { q: `When does ${label} reset?`, a: `${label} resets at midnight UTC. A new ${kpop ? 'idol' : 'character'} opens at that moment for everyone, and the page counts down to it.` },
    { q: 'Can I play past days?', a: `No. ${label} has no archive: each day has one ${kpop ? 'idol' : 'character'}, and only the ${kpop ? 'idol' : 'character'} of the day can be played. A game you started before midnight UTC can still be finished until ${grace}. From ${grace}, the page shows yesterday's ${kpop ? 'idol' : 'character'}${kpop ? '' : ', closed by default so it spoils nothing'}.` },
    ...extra,
    { q: `Who makes ${label}?`, a: `Bunnyverse makes ${label}. It is an unofficial fan game, with no tie to ${kpop ? 'the artists or their agencies' : 'the studios or publishers of the series'}. ${sources}`, link: { text: 'Bunnyverse', href: ABOUT_HREF } },
  ];
}

/** The hint labels of a game, in order, each with the number of mistakes that opens it. A hint that falls back on a second clue names both. The labels keep
 * their own case (kq-guardian: "Japanese", "Devil Fruit"); only the second label of a French pair is lowered, French nouns take no capital there. */
function hintSteps(game: DleGameId, locale: DleLocale): { label: string; after: number }[] {
  const labels = gameCopy(game, locale).hints as Readonly<Record<string, string>>;
  const fr = locale === 'fr';
  const second = (s: string): string => (fr ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  return dleGame(game).hints.map((h) => {
    const alt = (h as { or?: readonly string[] }).or;
    const label = alt && alt.length > 1 ? alt.map((k, i) => (i === 0 ? (labels[k] ?? k) : second(labels[k] ?? k))).join(fr ? ' ou ' : ' or ') : (labels[h.key] ?? h.key);
    return { label, after: h.after };
  });
}

/** ADS-HUB AH2: the example game, the hints and the streak of a game page. */
function moreQuestions(game: DleGameId, locale: DleLocale): DleQuestion[] {
  const g = dleGame(game);
  const fr = locale === 'fr';
  const label = gameLabel(game);
  const kpop = g.universe === 'kpop';
  const hs = hintSteps(game, locale);
  const hintsA = hs.length === 0
    ? (fr ? `${label} n'a pas d'indice : seules les cases guident la partie.` : `${label} has no hints: only the cells guide the game.`)
    : fr
      ? `Les indices s'ouvrent avec les erreurs, jamais avant. ${hs.map((h) => `Après ${h.after} erreurs : ${h.label}.`).join(' ')} Tant qu'un indice est fermé, sa carte affiche le nombre d'essais qui reste avant qu'il s'ouvre.`
      : `Hints open with mistakes, never before. ${hs.map((h) => `After ${h.after} mistakes: ${h.label}.`).join(' ')} While a hint is closed, its card shows how many guesses are left before it opens.`;
  const example = kpop
    ? (fr
      ? `Voici une partie inventée. Ton premier essai est une idol qui a débuté trois ans avant l'idol du jour : la case Début est grise, avec une flèche qui dit que la réponse est plus récente. Ton deuxième essai a débuté un an avant la réponse : la case devient jaune, car un an d'écart compte comme proche. Quand tu tapes l'idol du jour, toutes les cases sont pleines, la partie s'arrête et le résultat montre le nombre d'essais, avec un texte à partager qui ne dit pas la réponse.`
      : `Here is a made-up game. Your first guess is an idol who debuted three years before the idol of the day: the Debut cell is grey, with an arrow that says the answer is more recent. Your second guess debuted one year before the answer, so the cell turns yellow, because one year apart counts as close. When you type the idol of the day, every cell is full, the game ends and the result shows how many guesses it took, with a text to share that does not give the answer.`)
    : g.series
      ? (fr
        ? `Voici une partie inventée. Ton premier essai est un personnage de ${g.series.name} : chaque case compare une colonne du tableau de Comment jouer avec le personnage du jour, pleine si c'est juste, jaune si c'est proche selon ce tableau, grise si c'est faux. Tu gardes les cases pleines comme pistes et tu changes ce qui est gris. Quand tu tapes le personnage du jour, toutes les cases sont pleines et le résultat montre le nombre d'essais, avec un texte à partager qui ne dit pas la réponse.`
        : `Here is a made-up game. Your first guess is a ${g.series.name} character: each cell compares one column of the table under How to play with the character of the day, full when right, yellow when close as that table says, grey when wrong. You keep the full cells as leads and change what is grey. When you type the character of the day, every cell is full and the result shows how many guesses it took, with a text to share that does not give the answer.`)
      : (fr
        ? `Voici une partie inventée. Ton premier essai est un personnage d'une série commencée cinq ans après celle de la réponse : la case Année de la série est grise. Ton deuxième essai vient d'une série qui partage un genre avec la réponse : la case Thèmes devient jaune. Dès qu'un essai est un personnage du bon anime, l'étape 2 s'ouvre et tu cherches le personnage parmi ceux de cet anime. Le résultat montre le total d'essais des deux étapes, avec un texte à partager qui ne dit pas la réponse.`
        : `Here is a made-up game. Your first guess is a character from a series that began five years after the series of the answer: the Series year cell is grey. Your second guess comes from a series that shares one genre with the answer, so the Genres cell turns yellow. As soon as a guess is a character of the right anime, step 2 opens and you look for the character among the characters of that anime. The result shows the total of guesses over both steps, with a text to share that does not give the answer.`);
  const streak = fr
    ? `Oui, sur cet appareil. Chaque partie finie d'un jeu ${kpop ? 'K-pop' : 'anime'} garde ta série de jours, même un abandon. Il ne faut pas de compte : tes parties et tes statistiques restent sur cet appareil, et les réglages permettent de les transférer vers un autre.`
    : `Yes, on this device. Every finished game of the ${kpop ? 'K-pop' : 'anime'} games keeps your streak of days, a give-up too. No account is needed: your plays and statistics stay on this device, and the settings can move them to another one.`;
  return fr
    ? [
      { q: `À quoi ressemble une partie de ${label} ?`, a: example },
      { q: `Comment marchent les indices de ${label} ?`, a: hintsA },
      { q: `${label} garde-t-il ma série ?`, a: streak },
    ]
    : [
      { q: `What does a game of ${label} look like?`, a: example },
      { q: `How do the hints of ${label} work?`, a: hintsA },
      { q: `Does ${label} keep my streak?`, a: streak },
    ];
}

/** ADS-HUB AH2: the visible sections of /daily under the rules of each game: the reset, the streaks, the account. Every time from day.ts. */
export function dailySections(locale: DleLocale): readonly DleQuestion[] {
  const grace = hhmm();
  return locale === 'fr'
    ? [
      { q: 'Quand les jeux du jour changent-ils ?', a: `Tous les jeux du jour changent à minuit UTC, en même temps pour tout le monde : une nouvelle idol pour Kpopdle, un nouveau personnage pour Otakudle et pour chaque jeu de série. Le compte à rebours en haut de la page montre le temps qui reste. Une partie commencée avant minuit UTC peut encore se finir jusqu'à ${grace}, puis la page montre les réponses d'hier.` },
      { q: 'Comment marchent les séries ?', a: 'Il y a une série de jours pour les jeux K-pop et une pour les jeux anime. Chaque jour où tu finis au moins une partie de cet univers, gagnée ou abandonnée, la série avance d\'un jour. Un jour sans partie finie la remet à zéro. La colonne Ta journée montre tes séries dès que tu en as une.' },
      { q: 'Faut-il un compte ?', a: 'Non. Les jeux du jour se jouent sans compte et sans inscription. Tes parties, ta série et tes statistiques restent sur cet appareil, et les réglages de chaque jeu permettent de les transférer vers un autre appareil.' },
    ]
    : [
      { q: 'When do the daily games change?', a: `Every daily game changes at midnight UTC, at the same moment for everyone: a new idol for Kpopdle, a new character for Otakudle and for each series game. The countdown at the top of the page shows the time left. A game started before midnight UTC can still be finished until ${grace}, then the page shows yesterday's answers.` },
      { q: 'How do streaks work?', a: 'There is one streak of days for the K-pop games and one for the anime games. Each day you finish at least one game of that universe, won or given up, the streak grows by a day. A day with no finished game sets it back to zero. The Your day column shows your streaks once you have one.' },
      { q: 'Do I need an account?', a: 'No. The daily games are played with no account and no sign-up. Your plays, your streak and your statistics stay on this device, and the settings of each game can move them to another device.' },
    ];
}
