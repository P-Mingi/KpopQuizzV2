// Ported as is from the validated prototype docs/chantier/pulse-proto/hangul.html (Korean reread by the owner on 26/12).
// Never add or change a Korean string here: it goes back to the owner first. Closed list: nothing comes from idols.name_hangul.

export interface Rule { title: string; text: string; example: string }
/** A syllable block: initial, vowel, final ('' when none), how to say it. */
export interface Block { c: string; v: string; f: string; roman: string }
/** A further word of the same lesson: the text, its spelling in our letters, a note, three wrong answers. */
export interface ExtraRead { k: string; name: string; note: string; options: string[] }
export interface Lesson {
  k: string;
  name: string;
  /** '' for a name that is not a group member (see note). */
  group: string;
  note?: string;
  rule?: Rule;
  newLetters: string[];
  blocks: Block[];
  options: string[];
  extras: ExtraRead[];
}
export interface Album { title: string; color: string; icon: string; lessons: number[] }

export const LESSONS: readonly Lesson[] = [
  {
    k: '모모',
    name: 'Momo',
    group: 'TWICE',
    newLetters: ['ㅁ', 'ㅗ', 'ㅏ'],
    blocks: [{ c: 'ㅁ', v: 'ㅗ', f: '', roman: 'mo' }, { c: 'ㅁ', v: 'ㅏ', f: '', roman: 'ma' }],
    options: ['Mama', 'Sana', 'Mina'],
    extras: [],
  },
  {
    k: '사나',
    name: 'Sana',
    group: 'TWICE',
    newLetters: ['ㅅ', 'ㄴ'],
    blocks: [{ c: 'ㅅ', v: 'ㅏ', f: '', roman: 'sa' }, { c: 'ㄴ', v: 'ㅏ', f: '', roman: 'na' }, { c: 'ㄴ', v: 'ㅗ', f: '', roman: 'no' }],
    options: ['Nana', 'Momo', 'Mano'],
    extras: [],
  },
  {
    k: '미나',
    name: 'Mina',
    group: 'TWICE',
    newLetters: ['ㅣ', 'ㅇ'],
    blocks: [{ c: 'ㅁ', v: 'ㅣ', f: '', roman: 'mi' }, { c: 'ㅇ', v: 'ㅏ', f: '', roman: 'a' }, { c: 'ㅅ', v: 'ㅣ', f: '', roman: 'shi' }],
    options: ['Mona', 'Sina', 'Nami'],
    extras: [{ k: '미사모', name: 'MISAMO', note: 'MISAMO is a TWICE unit: Mina, Sana and Momo.', options: ['MOMISA', 'SAMINA', 'MINAMO'] }],
  },
  {
    k: '지수',
    name: 'Jisoo',
    group: 'BLACKPINK',
    newLetters: ['ㅈ', 'ㅜ'],
    blocks: [{ c: 'ㅈ', v: 'ㅣ', f: '', roman: 'ji' }, { c: 'ㅅ', v: 'ㅜ', f: '', roman: 'soo' }, { c: 'ㅈ', v: 'ㅜ', f: '', roman: 'ju' }],
    options: ['Sooji', 'Jina', 'Mijoo'],
    extras: [{ k: '수지', name: 'Suzy', note: 'Same blocks as Jisoo, the other way round. Suzy was in miss A.', options: ['Jisoo', 'Sana', 'Mina'] }],
  },
  {
    k: '리사',
    name: 'Lisa',
    group: 'BLACKPINK',
    newLetters: ['ㄹ'],
    blocks: [{ c: 'ㄹ', v: 'ㅣ', f: '', roman: 'ri' }, { c: 'ㄹ', v: 'ㅏ', f: '', roman: 'ra' }, { c: 'ㅅ', v: 'ㅏ', f: '', roman: 'sa' }],
    options: ['Rima', 'Sara', 'Risu'],
    extras: [{ k: '리아', name: 'Lia', note: 'Lia is in ITZY.', options: ['Lisa', 'Mia', 'Rosa'] }],
  },
  {
    k: '유나',
    name: 'Yuna',
    group: 'ITZY',
    newLetters: ['ㅠ', 'ㅑ'],
    blocks: [{ c: 'ㅇ', v: 'ㅠ', f: '', roman: 'yu' }, { c: 'ㅅ', v: 'ㅑ', f: '', roman: 'sha' }, { c: 'ㅇ', v: 'ㅑ', f: '', roman: 'ya' }],
    options: ['Yura', 'Mina', 'Nayu'],
    extras: [
      { k: '아이유', name: 'IU', note: 'Three blocks, three sounds: a, i, yu.', options: ['Yuna', 'Mia', 'Yoyo'] },
      { k: '샤이니', name: 'SHINee', note: 'SHINee debuted in 2008.', options: ['Sana', 'Shasha', 'MISAMO'] },
    ],
  },
  {
    k: '거미',
    name: 'Gummy',
    group: '',
    note: 'Gummy is a singer. Her name also means "spider".',
    newLetters: ['ㄱ', 'ㅓ', 'ㅕ'],
    blocks: [{ c: 'ㄱ', v: 'ㅓ', f: '', roman: 'geo' }, { c: 'ㅇ', v: 'ㅕ', f: '', roman: 'yeo' }, { c: 'ㅅ', v: 'ㅓ', f: '', roman: 'seo' }],
    options: ['Gumi', 'Mina', 'Yeri'],
    extras: [
      { k: '이서', name: 'Leeseo', note: 'Leeseo is in IVE. The L isn\'t written in Hangul.', options: ['Lisa', 'Jisoo', 'Yuna'] },
      { k: '여자', name: 'yeoja (woman)', note: 'You just read a real word: 여자 means woman.', options: ['yuja (yuzu)', 'namja (man)', 'moja (hat)'] },
    ],
  },
  {
    k: '진',
    name: 'Jin',
    group: 'BTS',
    rule: { title: 'The bottom letter', text: 'A block can have a third letter. It sits at the bottom, and you say it last.', example: 'ㅈ + ㅣ + ㄴ = 진' },
    newLetters: [],
    blocks: [{ c: 'ㅈ', v: 'ㅣ', f: 'ㄴ', roman: 'jin' }, { c: 'ㅁ', v: 'ㅣ', f: 'ㄴ', roman: 'min' }, { c: 'ㅅ', v: 'ㅏ', f: 'ㄴ', roman: 'san' }],
    options: ['Ji', 'San', 'Min'],
    extras: [
      { k: '지민', name: 'Jimin', note: 'Jimin is in BTS.', options: ['Jimi', 'Minji', 'Jin'] },
      { k: '민지', name: 'Minji', note: 'Jimin, the other way round. Minji is in NewJeans.', options: ['Jimin', 'Mina', 'Jisoo'] },
      { k: '유진', name: 'Yujin', note: 'Yujin is in IVE.', options: ['Yuna', 'Jin', 'Suzy'] },
    ],
  },
  {
    k: '슬기',
    name: 'Seulgi',
    group: 'Red Velvet',
    newLetters: ['ㅡ'],
    blocks: [{ c: 'ㅅ', v: 'ㅡ', f: 'ㄹ', roman: 'seul' }, { c: 'ㄱ', v: 'ㅣ', f: '', roman: 'gi' }, { c: 'ㅇ', v: 'ㅡ', f: 'ㄴ', roman: 'eun' }],
    options: ['Sulli', 'Suzy', 'Seungmin'],
    extras: [{ k: '가을', name: 'Gaeul', note: 'Gaeul is in IVE. 가을 is also the word for autumn.', options: ['Garam', 'Seulgi', 'Gummy'] }],
  },
  {
    k: '다현',
    name: 'Dahyun',
    group: 'TWICE',
    newLetters: ['ㄷ', 'ㅎ', 'ㅛ'],
    blocks: [{ c: 'ㄷ', v: 'ㅏ', f: '', roman: 'da' }, { c: 'ㅎ', v: 'ㅕ', f: 'ㄴ', roman: 'hyeon' }, { c: 'ㅎ', v: 'ㅛ', f: '', roman: 'hyo' }],
    options: ['Nayeon', 'Dami', 'Jihyo'],
    extras: [
      { k: '지효', name: 'Jihyo', note: 'Jihyo is the leader of TWICE.', options: ['Jisoo', 'Dahyun', 'Jihu'] },
      { k: '나연', name: 'Nayeon', note: 'Nayeon is in TWICE.', options: ['Dahyun', 'Nana', 'Yunjin'] },
    ],
  },
  {
    k: '수빈',
    name: 'Soobin',
    group: 'TXT',
    rule: {
      title: 'One circle, two jobs',
      text: 'At the start of a block, ㅇ is silent. At the bottom, it sounds like "ng" in "song".',
      example: 'ㅈ + ㅓ + ㅇ = 정',
    },
    newLetters: ['ㅂ'],
    blocks: [{ c: 'ㅂ', v: 'ㅣ', f: 'ㄴ', roman: 'bin' }, { c: 'ㅈ', v: 'ㅓ', f: 'ㅇ', roman: 'jeong' }, { c: 'ㅂ', v: 'ㅏ', f: 'ㅇ', roman: 'bang' }],
    options: ['Jisoo', 'Sunoo', 'Yubin'],
    extras: [
      { k: '정연', name: 'Jeongyeon', note: 'Jeongyeon is in TWICE.', options: ['Nayeon', 'Jungwon', 'Jeongin'] },
      { k: '성훈', name: 'Sunghoon', note: 'Sunghoon is in ENHYPEN.', options: ['Soobin', 'Sunoo', 'Seonghwa'] },
    ],
  },
  {
    k: '제니',
    name: 'Jennie',
    group: 'BLACKPINK',
    newLetters: ['ㅔ', 'ㅖ'],
    blocks: [{ c: 'ㅈ', v: 'ㅔ', f: '', roman: 'je' }, { c: 'ㅇ', v: 'ㅖ', f: '', roman: 'ye' }, { c: 'ㄹ', v: 'ㅔ', f: '', roman: 're' }],
    options: ['Jihyo', 'Yeji', 'Jina'],
    extras: [
      { k: '로제', name: 'Rosé', note: 'Rosé is in BLACKPINK.', options: ['Rosa', 'Jennie', 'Lisa'] },
      { k: '예지', name: 'Yeji', note: 'Yeji is the leader of ITZY.', options: ['Yujin', 'Jennie', 'Yeri'] },
    ],
  },
  {
    k: '카리나',
    name: 'Karina',
    group: 'aespa',
    newLetters: ['ㅋ', 'ㅌ', 'ㅐ'],
    blocks: [{ c: 'ㅋ', v: 'ㅏ', f: '', roman: 'ka' }, { c: 'ㅌ', v: 'ㅐ', f: '', roman: 'tae' }, { c: 'ㅎ', v: 'ㅐ', f: '', roman: 'hae' }],
    options: ['Sakura', 'Kazuha', 'Ryujin'],
    extras: [
      { k: '사쿠라', name: 'Sakura', note: 'Sakura is in LE SSERAFIM.', options: ['Karina', 'Sana', 'Suzy'] },
      { k: '태연', name: 'Taeyeon', note: 'Taeyeon is in Girls\' Generation.', options: ['Nayeon', 'Taehyun', 'Taemin'] },
    ],
  },
  {
    k: '에스파',
    name: 'aespa',
    group: '',
    note: 'Say e-seu-pa. Korean often adds ㅡ between consonants.',
    newLetters: ['ㅍ', 'ㅊ'],
    blocks: [{ c: 'ㅍ', v: 'ㅏ', f: '', roman: 'pa' }, { c: 'ㅊ', v: 'ㅐ', f: '', roman: 'chae' }, { c: 'ㅊ', v: 'ㅏ', f: 'ㄴ', roman: 'chan' }],
    options: ['SHINee', 'IVE', 'EXO'],
    extras: [
      { k: '채영', name: 'Chaeyoung', note: 'Chaeyoung is in TWICE.', options: ['Chaewon', 'Taeyeon', 'Nayeon'] },
      { k: '은채', name: 'Eunchae', note: 'Eunchae is in LE SSERAFIM.', options: ['Chaeyoung', 'Yunjin', 'Eunha'] },
    ],
  },
  {
    k: '정국',
    name: 'Jung Kook',
    group: 'BTS',
    rule: { title: 'ㄱ at the bottom', text: 'At the bottom of a block, ㄱ stops short, like the k in "book".', example: 'ㄱ + ㅜ + ㄱ = 국' },
    newLetters: [],
    blocks: [{ c: 'ㄱ', v: 'ㅜ', f: 'ㄱ', roman: 'guk' }, { c: 'ㅇ', v: 'ㅏ', f: 'ㄱ', roman: 'ak' }, { c: 'ㅂ', v: 'ㅏ', f: 'ㄱ', roman: 'bak' }],
    options: ['Jeongyeon', 'Jungwon', 'Jongho'],
    extras: [{ k: '블랙핑크', name: 'BLACKPINK', note: 'Beul-laek-ping-keu. You just read four blocks.', options: ['Big Bang', 'Red Velvet', 'Block B'] }],
  },
  {
    k: '레드벨벳',
    name: 'Red Velvet',
    group: '',
    note: '벳 ends with ㅅ, and you hear a t.',
    rule: {
      title: 'ㅅ at the bottom',
      text: 'At the bottom of a block, ㅅ sounds like a short t. ㄷ, ㅈ, ㅊ and ㅌ do the same.',
      example: 'ㅂ + ㅔ + ㅅ = 벳, "bet"',
    },
    newLetters: [],
    blocks: [{ c: 'ㅂ', v: 'ㅔ', f: 'ㅅ', roman: 'bet' }, { c: 'ㅎ', v: 'ㅗ', f: 'ㅂ', roman: 'hop' }, { c: 'ㅂ', v: 'ㅔ', f: 'ㄹ', roman: 'bel' }],
    options: ['BLACKPINK', 'Dreamcatcher', 'Lovelyz'],
    extras: [
      { k: '제이홉', name: 'j-hope', note: 'j-hope is in BTS. At the bottom, ㅂ sounds like p.', options: ['Jaehyun', 'Jennie', 'Jeongin'] },
      { k: '아일릿', name: 'ILLIT', note: '아 + 일 + 릿. The last ㅅ sounds like t.', options: ['IVE', 'ITZY', 'aespa'] },
    ],
  },
  {
    k: '쯔위',
    name: 'Tzuyu',
    group: 'TWICE',
    newLetters: ['ㅉ', 'ㅟ'],
    blocks: [{ c: 'ㅉ', v: 'ㅡ', f: '', roman: 'jjeu' }, { c: 'ㅇ', v: 'ㅟ', f: '', roman: 'wi' }, { c: 'ㅎ', v: 'ㅟ', f: '', roman: 'hwi' }],
    options: ['Suzy', 'Jihyo', 'Joy'],
    extras: [
      { k: '뷔', name: 'V', note: 'V is in BTS. One block is enough.', options: ['RM', 'Jin', 'IU'] },
      { k: '휘인', name: 'Wheein', note: 'Wheein is in MAMAMOO.', options: ['Tzuyu', 'Hwasa', 'Hyein'] },
    ],
  },
  {
    k: '웬디',
    name: 'Wendy',
    group: 'Red Velvet',
    newLetters: ['ㅞ', 'ㅝ', 'ㅘ'],
    blocks: [{ c: 'ㅇ', v: 'ㅞ', f: 'ㄴ', roman: 'wen' }, { c: 'ㅇ', v: 'ㅝ', f: 'ㄴ', roman: 'won' }, { c: 'ㅎ', v: 'ㅘ', f: '', roman: 'hwa' }],
    options: ['Winter', 'Wonyoung', 'Wheein'],
    extras: [
      { k: '화사', name: 'Hwasa', note: 'Hwasa is in MAMAMOO.', options: ['Wendy', 'Sana', 'Hoshi'] },
      { k: '원영', name: 'Wonyoung', note: 'Wonyoung is in IVE.', options: ['Chaeyoung', 'Woozi', 'Wendy'] },
    ],
  },
  {
    k: '원희',
    name: 'Wonhee',
    group: 'ILLIT',
    newLetters: ['ㅢ', 'ㅆ'],
    blocks: [{ c: 'ㅎ', v: 'ㅢ', f: '', roman: 'hui' }, { c: 'ㅇ', v: 'ㅣ', f: 'ㅆ', roman: 'it' }, { c: 'ㅆ', v: 'ㅏ', f: '', roman: 'ssa' }],
    options: ['Wonyoung', 'Wendy', 'Heeseung'],
    extras: [
      { k: '있지', name: 'ITZY', note: '있지. It also sounds like the start of "You know what?"', options: ['ILLIT', 'IVE', 'Yeji'] },
      { k: '희승', name: 'Heeseung', note: 'Heeseung debuted in ENHYPEN.', options: ['Wonhee', 'Seungmin', 'Heejin'] },
    ],
  },
  {
    k: '트와이스',
    name: 'TWICE',
    group: '',
    note: 'Teu-wa-i-seu. One English syllable becomes four blocks.',
    newLetters: ['ㄲ', 'ㄸ', 'ㅃ'],
    blocks: [{ c: 'ㅌ', v: 'ㅡ', f: '', roman: 'teu' }, { c: 'ㅇ', v: 'ㅘ', f: '', roman: 'wa' }, { c: 'ㅃ', v: 'ㅏ', f: '', roman: 'ppa' }],
    options: ['Stray Kids', 'ITZY', 'SHINee'],
    extras: [
      { k: '방탄소년단', name: 'BTS', note: 'Bang-tan-so-nyeon-dan. You can read BTS in Korean!', options: ['BIGBANG', 'SEVENTEEN', 'BTOB'] },
      { k: '르세라핌', name: 'LE SSERAFIM', note: 'Reu-se-ra-pim.', options: ['Red Velvet', 'LOONA', 'aespa'] },
      { k: '스트레이 키즈', name: 'Stray Kids', note: 'Seu-teu-re-i ki-jeu.', options: ['TWICE', 'Super Junior', 'SHINee'] },
      { k: '세븐틴', name: 'SEVENTEEN', note: 'Se-beun-tin.', options: ['SISTAR', 'TWICE', 'BTS'] },
    ],
  },
];

export const ALBUMS: readonly Album[] = [
  { title: 'First blocks', color: '#FBD5E2', icon: '모', lessons: [0, 1, 2] },
  { title: 'More sounds', color: '#E4DBFA', icon: '지', lessons: [3, 4, 5, 6] },
  { title: 'The bottom letter', color: '#FFE3CC', icon: '민', lessons: [7, 8, 9, 10] },
  { title: 'Letters with air', color: '#D6E8FB', icon: '제', lessons: [11, 12, 13] },
  { title: 'Tricky endings', color: '#D5F0E4', icon: '국', lessons: [14, 15] },
  { title: 'Mixes and doubles', color: '#FFEFC2', icon: '쯔', lessons: [16, 17, 18, 19] },
];
