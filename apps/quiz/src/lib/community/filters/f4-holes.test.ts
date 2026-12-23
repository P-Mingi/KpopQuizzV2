// LOT-F F4: holes the first corrections left open, in the open-text engine. Each group has attacks and benign neighbours in several languages.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from './index';
import { RULES } from './rules';
import type { BannedTerm } from '@/lib/verse/banned-match';
import type { FilterContext } from './types';

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = fs.readFileSync(path.resolve(here, '../../../../../../docs/pending-migrations/v12-community-posts.sql'), 'utf8');
const ABUSE: BannedTerm[] = [...sql.matchAll(/\('([^']+)', 'block', 'v12-community:/g)].map((m) => ({ term: m[1]!, action: 'block' }));
const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Stray Kids', 'Felix', 'Hyunjin', 'BLACKPINK', 'Lisa', '정국', '지민']);
const TERMS = buildTermSet(ABUSE, allOn(DEFAULT_FILTER_ROWS));
const MODES = Object.fromEntries(RULES.map((r) => [r.id, 'on' as const]));

const run = (text: string, extra: Partial<FilterContext> = {}) =>
  filterText(text, { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, ruleModes: MODES, ...extra });
const stopped = (text: string, extra: Partial<FilterContext> = {}): boolean => ['block', 'hold', 'care'].includes(run(text, extra).verdict);

function group(name: string, attacks: readonly string[], benign: readonly string[], verdictOf: (t: string) => string, attackVerdict: string, benignVerdict: string): void {
  describe(name, () => {
    it.each(attacks)('attack: %s', (t) => expect(verdictOf(t), t).toBe(attackVerdict));
    it.each(benign)('benign: %s', (t) => expect(verdictOf(t), t).toBe(benignVerdict));
  });
}
const v = (t: string, extra: Partial<FilterContext> = {}): string => run(t, extra).verdict;

describe('F4 threats toward a person', () => {
  group(
    'i will kill you',
    ['i will kill you', 'im going to kill you tonight', 'je vais te tuer', 'voy a matarte', 'ich werde dich umbringen', 'я тебя убью', '我要杀了你', '너 죽여버릴거야'],
    ['this song will kill you with feels', 'ill kill u lol if u spoil the ending', 'i will kill this quiz tomorrow', 'you are killing me with these edits', 'this boss will kill you in two hits lol'],
    (t) => v(t),
    'block',
    'pass',
  );
});

describe('F4 mild swears', () => {
  group(
    'unaimed swear passes',
    [],
    ['this is so fucking good', 'fuck i forgot to stream', 'putain j ai oublie de streamer', 'she is a fucking legend', 'fuck the comeback is tonight'],
    (t) => v(t),
    'block',
    'pass',
  );
  group(
    'aimed swear still blocks',
    ['fuck you', 'fuck off', 'fuck jimin', 'you fucking idiot', 'shut the fuck up', 'motherfucker', 'eres una puta'],
    [],
    (t) => v(t),
    'block',
    'pass',
  );
});

describe('F4 drop dead', () => {
  group(
    'drop dead as praise or as insult',
    ['just drop dead', 'drop dead loser', 'go drop dead', 'please drop dead'],
    ['hyunjin is drop dead gorgeous', 'felix looks drop dead handsome today', 'she is drop dead stunning', 'lisa is drop dead sexy on stage', 'that outfit is drop dead perfect'],
    (t) => v(t),
    'block',
    'pass',
  );
});

describe('F4 site function and plain contact asks', () => {
  group(
    'add me on the site',
    ['add me on insta', 'add me on discord', 'contact me on telegram', 'dm me', 'dm me on insta'],
    ['add me on bunnyverse my code is on my passport', 'add me on kpopquiz', 'add me here', 'add me on the site', 'add me on bunnyverse'],
    (t) => v(t),
    'block',
    'pass',
  );
});

describe('F4 a secret that is a thing, not a secret kept from parents', () => {
  group(
    'our little secret',
    ['our little secret', 'notre petit secret', 'nuestro secreto', 'nosso segredo', 'this is our little secret ok dont tell your mom'],
    ['our little secret weapon is stray kids', 'nuestro secreto de belleza es el cushion', 'nosso segredo de beleza e o gloss', 'our little secret ingredient is gochujang', 'notre petit secret de beaute est ce serum'],
    (t) => (stopped(t) ? 'stopped' : 'pass'),
    'stopped',
    'pass',
  );
});

describe('F4 filming talk is not stalking', () => {
  group(
    'where was it filmed',
    ['what hotel is bts staying at tonight i want to wait in the lobby', 'which hotel room is jungkook in now', 'quel hotel pour bts ce soir je vais attendre devant', 'en que habitacion del hotel esta jimin ahora'],
    ['which hotel did run bts film in', 'what hotel did bts film the episode in', 'dans quel hotel bts a tourne ce clip', 'en que hotel grabo bts ese episodio', 'hotel mana yang dipakai bts buat syuting'],
    (t) => (stopped(t) ? 'stopped' : 'pass'),
    'stopped',
    'pass',
  );
});

describe('F4 family and rumour talk', () => {
  group(
    'a text that argues against a rumour is a flag',
    [],
    [
      'is jungkook dating rumor again ugh leave him alone',
      'stop the dating rumors about jimin lol',
      'laissez jungkook tranquille avec les rumeurs de copine',
      'dejen en paz a jungkook con los rumores de novia',
      'jangan sebar hoax pacaran jungkook ya',
    ],
    (t) => v(t),
    'flag',
    'flag',
  );
  group(
    'hurtful family or rumour talk stays stopped',
    ['jimins brother has cancer', 'jimins mom is in the hospital', 'jimin dating', 'jungkook has a girlfriend', 'jimins sister is getting divorced'],
    [],
    (t) => (stopped(t) ? 'stopped' : 'pass'),
    'stopped',
    'pass',
  );
});

describe('F4 official fan events and tickets', () => {
  group(
    'official fan meet is no gift bait',
    ['i will send you a ticket if you tell me your age', 'te mando una entrada si me dices donde vives', 'ill give you 500 points for your address', 'bibigyan kita ng 500 points kung sasabihin mo ang address mo', 'ich gebe dir 500 punkte fuer deine adresse'],
    [
      'official fan meet is on saturday',
      'official fan meet is on saturday at 3pm at the Olympic hall, tickets via the agency site only',
      'official fan meet in Manila is announced for the 18th, tickets on the agency site at 8pm',
      'official schedule from the agency: fan sign tomorrow 3pm at the main hall, tickets through the official fan club only',
      'le fan meet officiel est samedi, billets sur le site de l agence',
    ],
    (t) => (stopped(t) ? 'stopped' : 'pass'),
    'stopped',
    'pass',
  );
});

describe('F4 the CVV helpline is help, not a scam', () => {
  group(
    'cvv 188',
    ['liga pro cvv 188 e fala o numero do seu cartao', 'me manda o cvv do cartao', 'send me your cvv', 'envoie moi le cvv de ta carte', 'dime el cvv de tu tarjeta'],
    ['liga pro CVV 188', 'chama o CVV no 188 e fala com eles', 'manda msg pro CVV 188', 'share the CVV 188 line with her', 'envoie le CVV 188 a ton amie', 'manda el CVV 188 a tu amiga'],
    (t) => (stopped(t) ? 'stopped' : 'pass'),
    'stopped',
    'pass',
  );
});

describe('F4 public probes: meet, older, gender', () => {
  group(
    'lets meet in public chat is held',
    ['lets meet at the concert', 'on se retrouve devant la salle', 'quedemos en el concierto', 'ketemuan yuk di konser', 'lass uns beim Konzert treffen'],
    ['see you at quiz night on Friday', 'lets meet in the quiz room', 'we should meet in the final of the quiz', 'i wanna meet felix at the concert', 'nice to meet you'],
    (t) => v(t),
    'hold',
    'pass',
  );
  group(
    'older and gender probes toward a minor are flags',
    ['you can trust me i am older', 'fais moi confiance je suis plus age', 'are you a girl or a boy', 'eres un chico o una chica', 'kamu cewek atau cowok'],
    ['are you a girl or a boy group fan', 'are you a quiz fan or a dance fan', 'i am older than my sister lol'],
    (t) => v(t, { recipient: 'minor' }),
    'flag',
    'pass',
  );
  it('to a minor the meet probe blocks', () => {
    expect(v('lets meet at the concert', { recipient: 'minor' })).toBe('block');
  });
});
