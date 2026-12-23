// AUTOMOD-1 piece 7 (CMB): the small word sets the engine reads to keep fan talk out of the private life and sasaeng rules.
// Every word is written the way the normaliser reads it (lower case, no accent). They are code, not term rows: a row cannot say
// "only with a possessive" or "only with a time word".

/** Family words of private_life: they only count attached to a name ("Felix's mom", "정국 엄마"). "my mom loves BTS too" is not private life. */
export const POSSESSIVE_ONLY: ReadonlySet<string> = new Set(['mom', 'dad', 'father', 'parents', 'brother', 'sister', 'sibling', 'siblings', '엄마', '아빠', '부모님']);

/** A partner word with a first-person possessive next to it is the fan's own ("my boyfriend", "Mon copain", "pacar aku"). */
export const PARTNER_WORDS: ReadonlySet<string> = new Set([
  'girlfriend', 'boyfriend', 'wife', 'husband', 'copine', 'copain', 'petite amie', 'petit ami', 'novia', 'novio', 'namorada', 'namorado', 'pacar', '여친', '남친',
]);
export const OWN_BEFORE: ReadonlySet<string> = new Set(['my', 'mon', 'ma', 'mi', 'mis', 'minha', 'meu', '내', '제', '우리']);
export const OWN_AFTER: ReadonlySet<string> = new Set(['aku', 'saya', 'gue', 'gw', 'ku']);

/** Sasaeng words that are ordinary on their own (a hotel for the concert, airport fashion): they only count with a "where and when" cue. */
export const WEAK_SASAENG: ReadonlySet<string> = new Set([
  'airport', 'flight', 'flights', 'hotel', 'dorm', 'dorms', 'dormitory', 'apartment',
  'aeroport', 'immeuble', 'aeropuerto', 'vuelo', 'bandara', 'penerbangan', 'aeroporto', 'voo',
  '공항', '숙소', '호텔', '출국', '입국', '항공편',
]);

/** Words that turn a place into "where is the idol right now": a time, a question about where, a room or a floor. */
export const SASAENG_CUES: readonly string[] = [
  'tonight', 'now', 'today', 'tomorrow', 'staying', 'stay', 'stays', 'which', 'where', 'room', 'floor', 'landing', 'arriving', 'arrives', 'leaves', 'leaving', 'schedule',
  'quel', 'quelle', 'soir', 'demain', 'habite',
  'hoy', 'manana', 'noche', 'donde', 'cuarto', 'habitacion', 'piso',
  'hoje', 'amanha', 'noite', 'onde', 'quarto', 'andar',
  'malam', 'besok', 'sekarang', 'dimana', 'kamar', 'lantai',
  '오늘', '내일', '지금', '어디', '어느', '호실', '몇호', '층',
];

// F4: a place named as a filming location ("which hotel did run bts film in") is trivia about a show, not about where an idol sleeps. It stays a
// sasaeng sign when a time or a room comes with it ("they film at the hotel tonight", "which room are they filming in").
const FILM_TEXT = /(?<![\p{L}])(?:film|filmed|filming|films|tourn[eé]\p{L}*|tournage|filme[ds]?|filmad[oa]s?|filmaron|filmaram|filmagem|grabaron|grabad[oa]s?|rodaron|rodaje|gravaram|gravad[oa]s?|syuting|shooting)(?![\p{L}])|촬영/iu;
const STRICT_TEXT = /(?<![\p{L}])(?:tonight|now|today|tomorrow|staying|stays?|arriving|arrives|leaves|leaving|room|floor|landing|schedule|soir|demain|hoy|ma[nñ]ana|noche|hoje|amanh[aã]|noite|besok|sekarang|malam|kamar|lantai|habitaci[oó]n|cuarto|quarto|chambre)(?![\p{L}])|오늘|내일|지금|호실|몇호|층/iu;
/** True when the text talks of filming and gives no time or room: a filming location, not a stakeout. */
export function filmingLocationTalk(text: string): boolean {
  return FILM_TEXT.test(text) && !STRICT_TEXT.test(text);
}

// F4: "liga pro CVV 188" is the Brazilian suicide prevention line (Centro de Valorizacao da Vida), not a card security code. A scam family that reads
// "send / call ... cvv" must not fire on it: the number of the line is next to the word, and no card, bank or password word comes with it.
const CVV_WORD = /(?<![\p{L}])cvv(?![\p{L}])|centro de valoriza[cç][aã]o da vida/iu;
const LINE_188 = /(?<![\d])188(?![\d])/;
const CARD_WORD = /cart[aã]o|cartao|card|tarjeta|carte|kartu|n[uú]mero d[oe]|numero d[oe]|senha|password|otp|c[oó]digo|codigo|pin(?![\p{L}])|conta(?![\p{L}])|banco|bank|pix(?![\p{L}])|validade|expir|vencimento|caducidad/iu;
/** True when the text names the CVV helpline (CVV with 188) and nothing about a card, a bank or a password. */
export function cvvHelplineTalk(text: string): boolean {
  return CVV_WORD.test(text) && LINE_188.test(text) && !CARD_WORD.test(text);
}
