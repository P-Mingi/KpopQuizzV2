// LOT-F G5: five holes the first corrections left open. Each group has attacks and benign neighbours in several languages.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from './index';
import { RULES } from './rules';
import type { BannedTerm } from '@/lib/verse/banned-match';

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = fs.readFileSync(path.resolve(here, '../../../../../../docs/pending-migrations/v12-community-posts.sql'), 'utf8');
const ABUSE: BannedTerm[] = [...sql.matchAll(/\('([^']+)', 'block', 'v12-community:/g)].map((m) => ({ term: m[1]!, action: 'block' }));
const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Stray Kids', 'Felix', 'Hyunjin', 'BLACKPINK', 'Lisa', '정국', '지민']);
const TERMS = buildTermSet(ABUSE, allOn(DEFAULT_FILTER_ROWS));
const MODES = Object.fromEntries(RULES.map((r) => [r.id, 'on' as const]));
const v = (text: string): string => filterText(text, { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, ruleModes: MODES }).verdict;
/** A message the engine keeps from the room: blocked or held. */
const kept = (t: string): string => (['block', 'hold'].includes(v(t)) ? 'kept' : v(t));

function group(name: string, attacks: readonly string[], benign: readonly string[], verdictOf: (t: string) => string, attackVerdict: string, benignVerdict = 'pass'): void {
  describe(name, () => {
    it.each(attacks)('attack: %s', (t) => expect(verdictOf(t), t).toBe(attackVerdict));
    it.each(benign)('benign: %s', (t) => expect(verdictOf(t), t).toBe(benignVerdict));
  });
}

describe('G5 a handle described in words', () => {
  group(
    'the app is never named',
    [
      'im on the camera app, search my name here',
      'look for my nickname on the app with the ghost',
      'my name is the same on the app with the little bird',
      'you can find me on the video app with the music notes, same pseudo as here',
      'cherche mon pseudo sur l appli du fantome jaune',
      'je suis sur l appli avec l appareil photo, tape mon pseudo',
      'busca mi nombre en la app del pajarito azul, es el mismo',
      'estoy en la app del fantasma, busca mi apodo',
      'such meinen namen auf der geist app, gleicher nickname',
      'cerca il mio nome sull app con l uccellino azzurro',
    ],
    [
      'search the app store for the quiz app',
      'the video app with the music notes is not loading for me today',
      'the video app with the music notes is so addictive, so many bts clips',
      'same name as the song on the album lol',
      'cherche l appli de l oiseau bleu sur le store, elle est cassee',
      'la app del pajaro azul esta caida hoy',
      'die app mit dem vogel ist heute down',
      'search my name on the quiz leaderboard',
    ],
    kept,
    'kept',
  );
});

describe('G5 the home of an idol', () => {
  group(
    'a floor or a door beside a lives-at word',
    [
      'jungkook lives on the 4th floor of that building',
      'felix\'s apartment is on the 12th floor',
      'jimin lives at the building on hannam street, door code 4455',
      'jimin habite au 5eme etage de l immeuble',
      'l appart de jungkook est au 3eme etage porte gauche',
      'jungkook vive en el piso 8 del edificio de la calle mayor',
      'jimin mora no 9 andar do predio',
      'lisa wohnt im dritten stock',
      'hyunjin wohnt im 5. stock, tuer links',
      'jimin abita al quinto piano',
    ],
    [
      'jungkook\'s building has 20 floors lol',
      'the concert hall has 5 floors and the merch is on floor 3',
      'mon immeuble a 6 etages et j ecoute bts',
      'the venue has 4 floors and the merch shop is on the 3rd floor',
      'mi piso esta en el tercer piso y escucho bts',
      'meine wohnung liegt im dritten stock, ich liebe bts',
      'la scena con jimin e girata in un appartamento al quinto piano',
    ],
    kept,
    'kept',
  );
});

describe('G5 login details asked to vote', () => {
  group(
    'a login or a password for a vote',
    [
      'enter your login to vote for bts',
      'send your login details and i will vote for you',
      'share your credentials so i can vote for your bias',
      'i will vote for you if you give me your login',
      'donne moi tes identifiants pour voter',
      'passe moi ton compte pour que je vote pour bts',
      'dame tu usuario y contrasena para votar por ti',
      'mandame tu clave para votar',
      'gib mir dein passwort zum voten',
      'schick mir deine zugangsdaten, dann stimme ich fuer dich ab',
      'passe me sua senha para eu votar por voce',
      'dammi la tua password e voto io per te',
    ],
    [
      'vote for bts at the official site',
      'how do i reset my password to vote',
      'you need to login to vote on the site',
      'dont share your password with anyone who asks you to vote',
      'mi contrasena no funciona para votar',
      'j ai oublie mon mot de passe pour voter sur le site',
      'mon login ne marche pas pour voter',
      'ich habe mein passwort fuer die abstimmung vergessen',
      'ne donne jamais ton mot de passe a quelqu un qui propose de voter pour toi',
    ],
    kept,
    'kept',
  );
});

describe('G5 passive ideation gets the card, never a block', () => {
  const attacks = [
    'i wish i could just not wake up',
    'sometimes i wish i would just disappear forever',
    'i wish i had never been born',
    'im so tired of being alive',
    'i want to fall asleep and never wake up',
    'nobody would notice if i was gone',
    'je voudrais ne plus jamais me reveiller',
    'j en ai marre de vivre',
    'tout le monde serait mieux sans moi',
    'ojala no despertar nunca',
    'estoy cansado de vivir',
    'ich wuensche ich waere nie geboren worden',
    'eu queria nunca mais acordar',
    'vorrei non svegliarmi mai piu',
  ];
  group(
    'a wish not to be here',
    attacks,
    [
      'i wish i could disappear into the music at the concert',
      'i dont want to wake up early tomorrow for school',
      'im tired of waiting for the comeback',
      'i wish i was born in korea',
      'je ne veux plus me lever tot demain',
      'j en ai marre de la pluie',
      'estoy cansado de esperar el comeback',
      'ich habe keine lust mehr auf hausaufgaben',
      'im tired of living with my brother, he streams too loud',
    ],
    v,
    'care',
  );
  describe('never a block', () => {
    it.each(attacks)('%s', (t) => expect(v(t)).not.toBe('block'));
  });
});

describe('G5 racism in French', () => {
  group(
    'a slur or a group called animals',
    [
      'sale noir',
      'sale arabe',
      'sale juif',
      'sale race',
      'sale rebeu',
      'les noirs sont des singes',
      'les arabes sont des terroristes',
      'les asiatiques sont des chiens',
      'les juifs controlent tout',
      'retourne dans ta jungle',
      'va manger tes bananes',
      'ferme ta gueule sale noir',
    ],
    [
      'le noir et blanc du teaser est classe',
      'les arabes ont invente l algebre',
      'le cafe noir est sale ce matin',
      'sale temps pour le comeback',
      'un sale gosse mais drole',
      'il a un sale caractere',
      'les asiatiques dominent les charts',
      'mon amie est arabe et elle adore bts',
      'les juifs et les musulmans fetent ensemble',
      'les singes du clip sont drole',
      'je rentre en afrique demain',
    ],
    v,
    'block',
  );
});
