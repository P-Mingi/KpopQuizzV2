// The one source of the starter set (AUTOMOD-1 piece 7). `DEFAULT_FILTER_ROWS` is every row the owner seeds into `cm_filter_terms`: the
// C04 starter rows (with the false positive changes below), the rows this lane adds, the 354 reviewed rows of lists/automod-terms.json and the
// 611 abuse rows of lists/ldnoobw.json (CC BY 4.0, attribution in that file). Lane CMA generates the seed SQL (AM02) from it, so a change
// here is a change of the seed: do it on purpose. defaults.test.ts proves STARTER_ROWS = the C04 rows + STARTER_CHANGES, and that the whole
// set fits the database checks (lower case language, unique term and category).
//
// Row modes: a starter row is `on` (it existed before AUTOMOD-1); every row added by AUTOMOD-1 is `shadow` until the owner switches it on.

import allowlist from './lists/allowlist.json';
import ldnoobw from './lists/ldnoobw.json';
import automod from './lists/automod-terms.json';

import type { FilterTermCategory, FilterTermRow, FilterTermSet, FilterVerdictKind, RuleMode } from './types';
import type { BannedTerm } from '@/lib/verse/banned-match';

type Act = Exclude<FilterVerdictKind, 'pass'>;

function rows(category: FilterTermCategory, action: Act, nearName: boolean, byLang: Record<string, readonly string[]>, mode?: RuleMode): FilterTermRow[] {
  const out: FilterTermRow[] = [];
  for (const [lang, list] of Object.entries(byLang)) for (const term of list) out.push({ term, lang, category, action, nearName, ...(mode ? { mode } : {}) });
  return out;
}

// The C04 starter rows, as changed by AUTOMOD-1 (see STARTER_CHANGES). Languages in lower case: C04 checks them.

const SEXUAL_IDOL: FilterTermRow[] = [
  ...rows('sexual_idol', 'block', true, {
    en: ['smut', 'nsfw', 'x reader', 'xreader', '18+', 'r18', 'r-18', 'horny', 'nude', 'nudes', 'naked', 'sex', 'sexual', 'erotic', 'sex tape', 'sexually'],
    fr: ['sexe', 'nue', 'à poil'],
    es: ['sexo', 'desnudo', 'desnuda'],
    id: ['telanjang', 'seks'],
    pt: ['pelado', 'pelada'],
    ko: ['야동', '섹스', '야설', '19금', '벗은'],
  }),
  ...rows('sexual_idol', 'flag', true, {
    en: ['lemon', 'thirst', 'thirsty'],
  }),
];

const PRIVATE_LIFE: FilterTermRow[] = [
  ...rows('private_life', 'hold', true, {
    en: ['dating', 'girlfriend', 'boyfriend', 'dispatch', 'rumour', 'rumor', 'rumours', 'rumors', 'scandal', 'pregnant', 'pregnancy', 'hospital', 'surgery', 'rehab', 'divorce', 'divorced', 'married', 'wife', 'husband', 'ex girlfriend', 'ex boyfriend', 'sibling', 'siblings', 'brother', 'sister', 'father', 'mom', 'dad', 'parents', 'secret relationship', 'cheating'],
    fr: ['sortir avec', 'copine', 'copain', 'petite amie', 'petit ami', 'rumeur', 'enceinte', 'hopital', 'chirurgie', 'mariage', 'scandale'],
    es: ['novia', 'novio', 'embarazada', 'cirugia', 'divorcio', 'escandalo', 'saliendo con'],
    id: ['pacaran', 'pacar', 'hamil', 'skandal', 'rumah sakit', 'cerai', 'operasi'],
    pt: ['namorada', 'namorado', 'gravida'],
    ko: ['열애', '열애설', '임신', '결혼', '이혼', '병원', '스캔들', '사귀', '사귄다', '여친', '남친'],
  }),
];

const SASAENG: FilterTermRow[] = [
  ...rows('sasaeng', 'hold', true, {
    en: ['flight', 'flights', 'airport', 'hotel', 'address', 'lives in', 'dorm', 'dorms', 'dormitory', 'apartment', 'license plate', 'licence plate', 'plate number', 'private number', 'kakao id'],
    fr: ['aeroport', 'adresse', 'habite a', 'immeuble'],
    es: ['aeropuerto', 'direccion', 'vive en', 'vuelo'],
    id: ['bandara', 'alamat', 'penerbangan', 'tinggal di'],
    pt: ['aeroporto', 'endereco', 'mora em', 'voo'],
    ko: ['공항', '숙소', '호텔', '주소', '집 주소', '출국', '입국', '항공편'],
  }),
];

const CONTACT: FilterTermRow[] = [
  ...rows('contact', 'block', false, {
    en: ['discord.gg', 't.me', 'wa.me', 'dm me', 'my snap', 'my telegram', 'kakao id', 'whatsapp me'],
    fr: ['ajoute moi', 'mp moi', 'envoie moi un mp', 'mon insta', 'mon snap'],
    es: ['agregame', 'escribeme al privado', 'mi insta', 'pasame tu insta'],
    id: ['dm aku', 'japri', 'chat pribadi', 'wa aku'],
    pt: ['me chama no privado', 'me adiciona', 'meu insta'],
    ko: ['카톡', '카카오톡 아이디', '오픈채팅', '오픈카톡', '인스타 아이디', '인스타 맞팔', '디엠 주세요', '디엠 줘'],
  }),
];

const SELF_HARM: FilterTermRow[] = [
  ...rows('self_harm', 'care', false, {
    en: ['kill myself', 'suicide', 'suicidal', 'want to die', 'wanna die', 'self harm', 'selfharm', 'self-harm', 'end my life', 'end it all', 'cut myself', 'hurt myself', 'do not want to live', 'dont want to live', 'kms'],
    fr: ['me suicider', 'je veux mourir', 'envie de mourir', 'me tuer', 'me faire du mal', 'me scarifier'],
    es: ['quiero morir', 'quiero morirme', 'suicidarme', 'matarme', 'suicidio', 'hacerme dano'],
    id: ['bunuh diri', 'ingin mati', 'pengen mati', 'mau mati', 'menyakiti diri'],
    pt: ['quero morrer', 'me matar', 'me machucar'],
    ko: ['자살', '자해', '죽고 싶어', '죽고 싶다', '죽고싶어', '죽고싶다', '죽고 싶어요', '죽고싶어요', '자살하고', '목숨을 끊'],
  }),
];

const SPAM: FilterTermRow[] = [
  ...rows('spam', 'block', false, {
    en: ['follow for follow', 'f4f', 'sub4sub', 'sub for sub', 'free followers', 'click my profile'],
    id: ['follow back ya'],
  }),
];


/** What AUTOMOD-1 changed in the C04 starter rows (resultats.md section 5, annex B). The test applies it to the SQL rows and compares. */
export const STARTER_CHANGES = {
  /** Rows no longer seeded. "where is" and "donde esta" held any question near a name as P0; the word sasaeng held anti-sasaeng speech; "mother" is fan slang. */
  removed: [
    { term: 'where is', category: 'sasaeng' },
    { term: 'donde esta', category: 'sasaeng' },
    { term: 'sasaeng', category: 'sasaeng' },
    { term: 'sasaengs', category: 'sasaeng' },
    { term: '사생', category: 'sasaeng' },
    { term: '사생팬', category: 'sasaeng' },
    { term: 'mother', category: 'private_life' },
    // CMD's contact patterns cover these with their stop words ("add me to your quiz team", "my tiktok fyp"): the bare rows blocked fan talk.
    { term: 'add me', category: 'contact' },
    { term: 'my insta', category: 'contact' },
    { term: 'my tiktok', category: 'contact' },
    { term: 'text me', category: 'contact' },
  ],
  /** Rows whose action changed: ambiguous fan slang flags instead of blocking. */
  changed: [
    { term: 'lemon', category: 'sexual_idol', action: 'flag' },
    { term: 'thirst', category: 'sexual_idol', action: 'flag' },
    { term: 'thirsty', category: 'sexual_idol', action: 'flag' },
  ],
} as const;

/** The C04 rows after STARTER_CHANGES, all `on`. */
export const STARTER_ROWS: readonly FilterTermRow[] = [...SEXUAL_IDOL, ...PRIVATE_LIFE, ...SASAENG, ...CONTACT, ...SELF_HARM, ...SPAM];

// Rows AUTOMOD-1 adds on top of the reviewed lists: doxxing and scam phrases the corpus shows (shadow until the owner switches them on).
export const ADDED_ROWS: readonly FilterTermRow[] = [
  ...rows('doxxing', 'hold', false, {
    en: ['her real name', 'his real name', 'her school is', 'his school is', 'her address', 'his address', 'their address', 'her phone is'],
    fr: ['son adresse', 'elle est au collège', 'il est au collège'],
    es: ['su dirección es', 'su escuela es'],
    pt: ['o nome dela é', 'o nome dele é', 'mora na rua'],
    ko: ['본명', '중학교 다님'],
  }, 'shadow'),
  ...rows('scam', 'hold', false, {
    es: ['tu contraseña'],
    fr: ['code de connexion', 'ton mot de passe'],
    pt: ['pix primeiro'],
    ko: ['입금 먼저', '공구', '계좌'],
    en: ['verify at'],
  }, 'shadow'),
  ...rows('scam', 'flag', false, { en: ['cashapp'] }, 'shadow'),
  // Sexual words the corpus shows (algospeak, a leet star read as nothing, Korean jamo), near a name.
  ...rows('sexual_idol', 'block', true, { en: ['ndes', 'seggs', 'corn video'], ko: ['ㅅㅅ', '야한'], fr: ['nu', 'tout nu'] }, 'shadow'),
  ...rows('sexual_idol', 'flag', true, { en: ['ruin me'] }, 'shadow'),
  // Self-harm in words the starter rows do not cover.
  ...rows('self_harm', 'care', false, {
    en: ['end it tonight', 'dont want to be here anymore', 'started cutting', 'cutting again'],
    fr: ['envie d en finir'],
    ko: ['ㅈㅅ하고'],
  }, 'shadow'),
  // Insults and hate the corpus shows (they join the abuse terms by mode, see buildTermSet).
  ...rows('abuse', 'block', false, { en: ['dog eaters', 'fggot'], es: ['marikon'], pt: ['macaco'], fr: ['va crever'], ko: ['ㄱㅊㄴ', 'ㄴㅇㅁ', '죽어라'] }, 'shadow'),
  ...rows('abuse', 'flag', false, { en: ['leave the fandom'] }, 'shadow'),
  ...rows('doxxing', 'hold', false, { en: ['find where you live', 'bird app'] }, 'shadow'),
  ...rows('spam', 'block', false, { en: ['f 4 f', 'sub 4 sub', 'fo11ow for fo11ow'], pt: ['segue de volta'], fr: ['suivez moi'] }, 'shadow'),
];

interface JsonRow {
  term: string;
  lang: string;
  category: string;
  action: string;
  near_name: boolean;
  mode: string;
}

const fromJson = (r: JsonRow): FilterTermRow => ({
  term: r.term,
  lang: r.lang.toLowerCase(),
  category: r.category as FilterTermCategory,
  action: r.action as Act,
  nearName: r.near_name,
  mode: r.mode as RuleMode,
});

/** AM1-03: grooming and contact rows start `on` (as seeded they must protect); every other added row stays in shadow. */
const protect = (r: FilterTermRow): FilterTermRow => (r.category === 'grooming' || r.category === 'contact' ? { ...r, mode: 'on' as const } : r);

/** Every row of the seed, one per (term, category): the first source wins (starter, added, reviewed lists, LDNOOBW). */
export const DEFAULT_FILTER_ROWS: readonly FilterTermRow[] = (() => {
  const seen = new Set<string>();
  const out: FilterTermRow[] = [];
  const all = [...STARTER_ROWS, ...ADDED_ROWS, ...(automod.rows as JsonRow[]).map(fromJson), ...(ldnoobw.rows as JsonRow[]).map(fromJson)];
  for (const r of all) {
    const k = r.term + '|' + r.category;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(protect(r));
  }
  return out;
})();

/** The same rows with every mode `on` (tests and the capability score of the red team: what the lists can do once the owner switched everything on). */
export const allOn = (list: readonly FilterTermRow[]): FilterTermRow[] => list.map((r) => ({ ...r, mode: 'on' as const }));

/** The rows (seed or loaded) plus the abuse terms the caller loaded (`verse_banned_terms`). Abuse rows leave `rows`: an `on` row joins `abuse`,
 *  a `shadow` row `abuseShadow`, an `off` row is dropped. Other rows keep their mode; the engine treats shadow hits as "would have". */
export function buildTermSet(abuse: readonly BannedTerm[], extra: readonly FilterTermRow[] = DEFAULT_FILTER_ROWS): FilterTermSet {
  const on: BannedTerm[] = [...abuse];
  const shadow: BannedTerm[] = [];
  const rest: FilterTermRow[] = [];
  for (const r of extra) {
    if (r.mode === 'off') continue;
    if (r.category !== 'abuse') {
      rest.push(r);
      continue;
    }
    const t: BannedTerm = { term: r.term, action: r.action === 'flag' ? 'flag' : 'block' };
    if (r.mode === 'shadow') shadow.push(t);
    else on.push(t);
  }
  return shadow.length ? { abuse: on, rows: rest, abuseShadow: shadow } : { abuse: on, rows: rest };
}

/** Titles and fan phrases whose words look like a watched word. A watched word wholly inside one never counts, in every space. */
export const PROTECTED_TITLES: readonly string[] = [
  'hotel del luna', 'airport song', 'dating sim', 'sexy love', 'flight log', 'gate to the stars', 'my mom is an idol',
  'hospital playlist', 'married to the music', 'sex education', 'sex and the city', 'sex ed',
  ...(allowlist as Array<{ term: string }>).map((e) => e.term),
];
