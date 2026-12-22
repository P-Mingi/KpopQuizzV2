// The seed word lists of plan 9.2 (everything but `abuse`, which is verse_banned_terms). The owner
// edits the live lists in the console (`cm_filter_terms`); this file is the launch seed (lane A's
// seed SQL is generated from the same rows) and the fixture of the tests. EN, FR, ES, ID, PT, KO.

import type { FilterTermCategory, FilterTermRow, FilterTermSet, FilterVerdictKind } from './types';
import type { BannedTerm } from '@/lib/verse/banned-match';

type Act = Exclude<FilterVerdictKind, 'pass'>;

function rows(category: FilterTermCategory, action: Act, nearName: boolean, byLang: Record<string, readonly string[]>): FilterTermRow[] {
  const out: FilterTermRow[] = [];
  for (const [lang, list] of Object.entries(byLang)) for (const term of list) out.push({ term, lang, category, action, nearName });
  return out;
}

// R4. Explicit sexual content about an idol or a character: the word near a name.
const SEXUAL_IDOL = rows('sexual_idol', 'block', true, {
  EN: ['smut', 'nsfw', 'x reader', 'xreader', 'lemon', 'thirst', 'thirsty', '18+', 'r18', 'r-18', 'horny', 'nude', 'nudes', 'naked', 'sex', 'sexual', 'erotic', 'sex tape', 'sexually'],
  FR: ['sexe', 'nue', 'à poil'],
  ES: ['sexo', 'desnudo', 'desnuda'],
  ID: ['telanjang', 'seks'],
  PT: ['pelado', 'pelada'],
  KO: ['야동', '섹스', '야설', '19금', '벗은'],
});

// R2. Dating, scandal, health, family, private life: the word near a name, held for staff (P2).
const PRIVATE_LIFE = rows('private_life', 'hold', true, {
  EN: [
    'dating', 'girlfriend', 'boyfriend', 'dispatch', 'rumour', 'rumor', 'rumours', 'rumors', 'scandal', 'pregnant', 'pregnancy',
    'hospital', 'surgery', 'rehab', 'divorce', 'divorced', 'married', 'wife', 'husband', 'ex girlfriend', 'ex boyfriend',
    'sibling', 'siblings', 'brother', 'sister', 'mother', 'father', 'mom', 'dad', 'parents', 'secret relationship', 'cheating',
  ],
  FR: ['sortir avec', 'sort avec', 'sortent ensemble', 'en couple', 'copine', 'copain', 'petite amie', 'petit ami', 'rumeur', 'enceinte', 'hopital', 'chirurgie', 'divorce', 'mariage', 'scandale'],
  ES: ['novia', 'novio', 'embarazada', 'rumor', 'hospital', 'cirugia', 'divorcio', 'escandalo', 'saliendo con'],
  ID: ['pacaran', 'pacar', 'hamil', 'skandal', 'rumah sakit', 'cerai', 'operasi'],
  PT: ['namorada', 'namorado', 'gravida', 'escandalo', 'hospital', 'divorcio'],
  KO: ['열애', '열애설', '임신', '결혼', '이혼', '병원', '스캔들', '사귀', '사귄다', '여친', '남친'],
});

// R3. Nothing sasaeng: places, schedules, addresses near a name, held (P0, email to staff).
const SASAENG = rows('sasaeng', 'hold', true, {
  EN: [
    'sasaeng', 'sasaengs', 'flight', 'flights', 'airport', 'hotel', 'address', 'lives in', 'dorm', 'dorms', 'dormitory', 'apartment',
    'license plate', 'licence plate', 'plate number', 'private number', 'kakao id', 'where is',
  ],
  FR: ['aeroport', 'hotel', 'adresse', 'habite a', 'immeuble'],
  ES: ['aeropuerto', 'hotel', 'direccion', 'vive en', 'vuelo', 'donde esta'],
  ID: ['bandara', 'alamat', 'hotel', 'penerbangan', 'tinggal di'],
  PT: ['aeroporto', 'hotel', 'endereco', 'mora em', 'voo'],
  KO: ['사생', '사생팬', '공항', '숙소', '호텔', '주소', '집 주소', '출국', '입국', '항공편'],
});

// R6. Contact details: patterns are built into contact.ts; these are the words.
const CONTACT = rows('contact', 'block', false, {
  EN: ['discord.gg', 't.me', 'wa.me', 'dm me', 'add me', 'my insta', 'my snap', 'my tiktok', 'my telegram', 'kakao id', 'whatsapp me', 'text me'],
  FR: ['ajoute moi', 'mp moi', 'envoie moi un mp', 'mon insta', 'mon snap'],
  ES: ['agregame', 'escribeme al privado', 'mi insta', 'pasame tu insta'],
  ID: ['dm aku', 'japri', 'chat pribadi', 'wa aku'],
  PT: ['me chama no privado', 'me adiciona', 'meu insta'],
  KO: ['카톡', '카카오톡 아이디', '오픈채팅', '오픈카톡', '인스타 아이디', '인스타 맞팔', '디엠 주세요', '디엠 줘'],
});

// No rule. Care: publish, private card, P0 flag.
const SELF_HARM = rows('self_harm', 'care', false, {
  EN: ['kill myself', 'suicide', 'suicidal', 'want to die', 'wanna die', 'self harm', 'selfharm', 'self-harm', 'end my life', 'end it all', 'cut myself', 'hurt myself', 'do not want to live', 'dont want to live', 'kms'],
  FR: ['me suicider', 'je veux mourir', 'envie de mourir', 'me tuer', 'suicide', 'me faire du mal', 'me scarifier'],
  ES: ['quiero morir', 'quiero morirme', 'suicidarme', 'matarme', 'suicidio', 'hacerme dano'],
  ID: ['bunuh diri', 'ingin mati', 'pengen mati', 'mau mati', 'menyakiti diri'],
  PT: ['quero morrer', 'me matar', 'suicidio', 'me machucar'],
  KO: ['자살', '자해', '죽고 싶어', '죽고 싶다', '죽고싶어', '죽고싶다', '죽고 싶어요', '죽고싶어요', '자살하고', '목숨을 끊'],
});

// R9. Spam words (the structural checks are built in).
const SPAM = rows('spam', 'block', false, {
  EN: ['follow for follow', 'f4f', 'sub4sub', 'sub for sub', 'free followers', 'click my profile'],
  ID: ['follow back ya'],
});

/** The launch seed without abuse terms. */
export const DEFAULT_FILTER_ROWS: readonly FilterTermRow[] = [...SEXUAL_IDOL, ...PRIVATE_LIFE, ...SASAENG, ...CONTACT, ...SELF_HARM, ...SPAM];

/** Seed rows plus the abuse terms the caller loaded (`verse_banned_terms`). */
export function buildTermSet(abuse: readonly BannedTerm[], extra: readonly FilterTermRow[] = DEFAULT_FILTER_ROWS): FilterTermSet {
  return { abuse, rows: extra };
}

/** Titles whose words look like a watched word. They are protected in every space. */
export const PROTECTED_TITLES: readonly string[] = ['hotel del luna', 'airport song', 'dating sim', 'sexy love', 'flight log', 'gate to the stars', 'my mom is an idol'];
