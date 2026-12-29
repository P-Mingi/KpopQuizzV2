// Ported as is from the validated prototype docs/chantier/pulse-proto/hangul.html (Korean reread by the owner on 26/12).
// Never add or change a Korean string here: it goes back to the owner first. Closed list: nothing comes from idols.name_hangul.

import type { Rule } from './lessons';

export type NumberSet = 1 | 2;
export interface Counting { ko: string; en: string; roman: string }
export interface WhichSet { thing: string; ko: string; set: NumberSet; en: string }
export interface NumberLesson {
  /** 1 = sino-Korean, 2 = native, 3 = use both. */
  set: 1 | 2 | 3;
  title: string;
  list?: number[];
  from?: number;
  to?: number;
  examples?: number[];
  big?: boolean;
  rule?: Rule;
  counting?: Counting[];
  which?: WhichSet[];
}
export interface NumberAlbum { title: string; color: string; icon: string; lessons: number[] }

export const SINO_DIGITS: readonly string[] = ['영', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
export const NATIVE_DIGITS: readonly string[] = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'];
export const NATIVE_TENS: readonly string[] = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];

export const ROMAN: Readonly<Record<NumberSet, Readonly<Record<number, string>>>> = {
  1: {
    '0': 'yeong',
    '1': 'il',
    '2': 'i',
    '3': 'sam',
    '4': 'sa',
    '5': 'o',
    '6': 'yuk',
    '7': 'chil',
    '8': 'pal',
    '9': 'gu',
    '10': 'sip',
    '11': 'sibil',
    '12': 'sibi',
    '15': 'sibo',
    '16': 'simnyuk',
    '20': 'isip',
    '30': 'samsip',
    '40': 'sasip',
    '50': 'osip',
    '60': 'yuksip',
    '70': 'chilsip',
    '80': 'palsip',
    '90': 'gusip',
    '100': 'baek',
  },
  2: {
    '1': 'hana',
    '2': 'dul',
    '3': 'set',
    '4': 'net',
    '5': 'daseot',
    '6': 'yeoseot',
    '7': 'ilgop',
    '8': 'yeodeol',
    '9': 'ahop',
    '10': 'yeol',
    '11': 'yeolhana',
    '12': 'yeoldul',
    '16': 'yeollyeoseot',
    '20': 'seumul',
    '30': 'seoreun',
    '40': 'maheun',
    '50': 'swin',
    '60': 'yesun',
    '70': 'ilheun',
    '80': 'yeodeun',
    '90': 'aheun',
  },
};

export const NUMBER_LESSONS: readonly NumberLesson[] = [
  { set: 1, title: '1 to 5', list: [1, 2, 3, 4, 5] },
  {
    set: 1,
    title: '6 to 10, and zero',
    list: [6, 7, 8, 9, 10, 0],
    rule: { title: 'Two words for zero', text: '영 is zero in maths and scores. In a phone number, people say 공 (gong).', example: '0 = 영, 공' },
  },
  {
    set: 1,
    title: '11 to 19',
    from: 11,
    to: 19,
    examples: [11, 12, 16],
    rule: { title: 'Ten, then the number', text: 'Say ten, then the small number. 11 is "ten one".', example: '십 + 일 = 십일' },
  },
  {
    set: 1,
    // Review 29/12: three dots in this title (owner rule: no ellipsis). Kept as validated until the owner answers.
    title: '20, 30, 40 ... 90',
    list: [20, 30, 40, 50, 60, 70, 80, 90],
    rule: { title: 'The number, then ten', text: '20 is "two ten". 30 is "three ten". That\'s all.', example: '이 + 십 = 이십' },
  },
  {
    set: 1,
    title: '21 to 99',
    from: 21,
    to: 99,
    examples: [23, 87],
    rule: { title: 'Put it all together', text: '23 is "two ten three". You already know every piece.', example: '이 + 십 + 삼 = 이십삼' },
  },
  {
    set: 1,
    title: '0 to 100',
    from: 0,
    to: 100,
    examples: [100],
    big: true,
    rule: { title: 'One hundred', text: '100 has its own word: 백. You don\'t need to say "one" first.', example: '100 = 백' },
  },
  {
    set: 2,
    title: '1 to 5',
    list: [1, 2, 3, 4, 5],
    rule: {
      title: 'A second set of numbers',
      text: 'Korean has a second set. You use it to count things and people, and to say your age.',
      example: '하나, 둘, 셋!',
    },
  },
  { set: 2, title: '6 to 10', list: [6, 7, 8, 9, 10] },
  {
    set: 2,
    title: '11 to 19',
    from: 11,
    to: 19,
    examples: [11, 12, 16],
    rule: { title: 'Ten, then the number', text: 'Same idea as before, with the new words.', example: '열 + 하나 = 열하나' },
  },
  {
    set: 2,
    // Review 29/12: three dots in this title (owner rule: no ellipsis). Kept as validated until the owner answers.
    title: '20, 30, 40 ... 90',
    list: [20, 30, 40, 50, 60, 70, 80, 90],
    rule: { title: 'New words for the tens', text: 'Here, each ten has its own word. Take your time with these.', example: '20 = 스물, 30 = 서른' },
  },
  {
    set: 2,
    title: '21 to 99',
    from: 21,
    to: 99,
    examples: [25, 48],
    rule: { title: 'Put it all together', text: 'Say the ten, then the small number. This set stops at 99. For 100, use 백.', example: '스물 + 다섯 = 스물다섯' },
  },
  {
    set: 3,
    title: 'Counting things',
    rule: { title: 'Five numbers get shorter', text: '1, 2, 3, 4 and 20 change before a counting word like 개 (thing).', example: '하나 → 한, 스물 → 스무' },
    counting: [
      { ko: '한 개', en: '1 thing', roman: 'han gae' },
      { ko: '두 개', en: '2 things', roman: 'du gae' },
      { ko: '세 개', en: '3 things', roman: 'se gae' },
      { ko: '네 개', en: '4 things', roman: 'ne gae' },
      { ko: '다섯 개', en: '5 things', roman: 'daseot gae' },
      { ko: '스무 개', en: '20 things', roman: 'seumu gae' },
    ],
  },
  {
    set: 3,
    title: 'Which set do I use?',
    rule: { title: 'One clock, two sets', text: '3:30 is 세 시 삼십 분. The hour uses set 2. The minutes use set 1.', example: '세 시 삼십 분' },
    which: [
      { thing: 'A price', ko: '오천 원', set: 1, en: '5,000 won' },
      { thing: 'Your age', ko: '스무 살', set: 2, en: '20 years old' },
      { thing: 'A date', ko: '팔월 십오일', set: 1, en: 'August 15' },
      { thing: 'People in a group', ko: '다섯 명', set: 2, en: 'five people' },
      { thing: 'A phone number', ko: '공일공', set: 1, en: '010' },
      { thing: 'The hour', ko: '세 시', set: 2, en: '3 o\'clock' },
      { thing: 'The minutes', ko: '삼십 분', set: 1, en: '30 minutes' },
      { thing: 'Albums on your shelf', ko: '네 장', set: 2, en: 'four albums' },
      { thing: 'A floor in a building', ko: '삼 층', set: 1, en: 'third floor' },
    ],
  },
];

export const NUMBER_ALBUMS: readonly NumberAlbum[] = [
  { title: 'Set 1: dates, prices, phone numbers', color: '#FFE3CC', icon: '일', lessons: [0, 1, 2, 3, 4, 5] },
  { title: 'Set 2: age and counting', color: '#D5F0E4', icon: '하', lessons: [6, 7, 8, 9, 10] },
  { title: 'Use both', color: '#E4DBFA', icon: '둘', lessons: [11, 12] },
];

/** Set 1, 0 to 100. */
export const sino = (n: number): string =>
  n === 100 ? '백' : n < 10 ? SINO_DIGITS[n]! : (n < 20 ? '' : SINO_DIGITS[Math.floor(n / 10)]!) + '십' + (n % 10 ? SINO_DIGITS[n % 10]! : '');

/** Set 2, 1 to 99. */
export const nat = (n: number): string => NATIVE_TENS[Math.floor(n / 10)]! + NATIVE_DIGITS[n % 10]!;

export const say = (set: NumberSet, n: number): string => (set === 1 ? sino(n) : nat(n));

/** The pieces of a two digit number, in order (the "build it" exercise). */
export function parts(set: NumberSet, n: number): string[] {
  const t = Math.floor(n / 10), o = n % 10;
  if (set === 1) return [...(t > 1 ? [SINO_DIGITS[t]!] : []), '십', ...(o ? [SINO_DIGITS[o]!] : [])];
  return [NATIVE_TENS[t]!, ...(o ? [NATIVE_DIGITS[o]!] : [])];
}

/** How the number is put together, '' when there is nothing to add up. */
export function why(set: NumberSet, n: number): string {
  const t = Math.floor(n / 10), o = n % 10;
  if (n < 11 || n === 100 || !(o || (set === 1 && t > 1))) return '';
  return set === 1
    ? [...(t > 1 ? [`${SINO_DIGITS[t]} (${t})`] : []), '십 (10)', ...(o ? [`${SINO_DIGITS[o]} (${o})`] : [])].join(' + ')
    : `${NATIVE_TENS[t]} (${t * 10}) + ${NATIVE_DIGITS[o]} (${o})`;
}

export type Rng = () => number;

export function shuffle<T>(list: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** What the "which set" answers show under their name (prototype, as is). */
export const SET_HINTS: Readonly<Record<NumberSet, string>> = { 1: '일, 이, 삼', 2: '하나, 둘, 셋' };

/** Every number the lessons of a set teach, in order: the full grid and the ranges the page announces. */
export function taught(set: NumberSet): number[] {
  const all = NUMBER_LESSONS.filter((l) => l.set === set).flatMap((l) => l.list ?? (l.from === undefined ? [] : Array.from({ length: l.to! - l.from + 1 }, (_, i) => l.from! + i)));
  return [...new Set(all)].sort((a, b) => a - b);
}

export const rangeText = (set: NumberSet): string => `${taught(set)[0]!} to ${taught(set).at(-1)!}`;

/** Three wrong answers close to n, from pool when the lesson has a closed list. */
export function near(set: NumberSet, n: number, pool?: readonly number[], rng: Rng = Math.random): number[] {
  const lo = set === 2 ? 1 : 0, hi = set === 2 ? 99 : 100;
  const out: number[] = [];
  const add = (x: number): void => { if (x >= lo && x <= hi && x !== n && !out.includes(x)) out.push(x); };
  if (pool) shuffle(pool, rng).forEach(add);
  else {
    const t = Math.floor(n / 10), u = n % 10;
    if (n > 10 && n < 100) add(u * 10 + t);
    add(n + 10); add(n - 10); add(n + 1); add(n - 1); add(n + 20);
  }
  let k = 0;
  while (out.length < 3) add((n + 7 * ++k) % (hi + 1));
  return (pool ? out : shuffle(out.slice(0, 5), rng)).slice(0, 3);
}
