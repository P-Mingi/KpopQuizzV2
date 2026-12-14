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
