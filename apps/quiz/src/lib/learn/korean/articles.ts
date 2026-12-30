// Ported as is from the validated prototype docs/chantier/pulse-proto/hangul.html (Korean reread by the owner on 26/12).
// Never add or change a Korean string here: it goes back to the owner first. Closed list: nothing comes from idols.name_hangul.
// The 12 articles. Slugs are proposed in docs/chantier/hangul/SEO-PLAN.md, not final before the kq-seo-lead read. Text may carry <b>
// (components/learn-korean/bold-text.tsx renders that tag and nothing else). English titles and sentences revised after the SEO review of 29/12;
// the Korean is the prototype's. A thin or unsourced article is data only, never a page (isPublishable).

/** A dictionary entry: its headword spelled in our letters, and its number in the Standard Korean Language Dictionary. */
export type DictRef = readonly [roman: string, wordNo: number];
/** Entries opened and checked on 30/12. stdict.korean.go.kr sends to this address. */
export const DICT_HOME = 'https://kdict.korean.go.kr/standard/main/main.do';
export const dictEntry = (wordNo: number): string => `https://kdict.korean.go.kr/standard/search/searchView.do?wordNo=${wordNo}&searchKeywordTo=3`;

/**
 * cite: the sources (1 is the first) that hold the facts of the block; the page links them next to it.
 * dict: one list of dictionary entries per table row under the header, shown in a last column, next to the word.
 */
export type ArticleBlock = ({ p: string } | { h2: string } | { ul: string[] } | { table: string[][]; dict?: DictRef[][] }) & { cite?: number[] };
export interface CourseArticle {
  slug: string;
  title: string;
  lead: string;
  tag: string;
  /** The lesson behind "Practise it now" (index in the list of that part). */
  practise: { part: 'letters' | 'words' | 'numbers'; lesson: number };
  body: ArticleBlock[];
  /** Pages opened and checked (29/12) to hold facts of the article. */
  sources?: { label: string; url: string }[];
  /** The meta description, 120 to 160 characters, with the words the page is for. */
  description?: string;
  /** The answer block under the H1, 40 to 60 words. */
  answer?: string;
  /** The day of the last material change (YYYY-MM-DD): the byline, the JSON-LD and the sitemap say it. */
  updated?: string | undefined;
  /** Group slugs whose quiz hub the article links ("{Group} quiz"). */
  groupQuizzes?: string[];
}

/**
 * The day the articles go live (datePublished). MERGE-DAY: set it to the day the course switch is turned on (YYYY-MM-DD), in
 * that change and never after: what is corrected later moves `updated`.
 */
export const ARTICLES_PUBLISHED_ON = '2026-12-30';

/** dateModified: a later material change, else the publication day. */
export const modifiedOn = (a: CourseArticle, published: string = ARTICLES_PUBLISHED_ON): string => (a.updated && a.updated > published ? a.updated : published);

/** The bar for a page (SEO review of 26/12): 350 words of body, an answer block of 40 to 60, two open sources. */
export const MIN_WORDS = 350;
export const MIN_SOURCES = 2;

const countWords = (text: string): number => text.replace(/<\/?b>/g, '').split(/\s+/).filter(Boolean).length;

export const bodyWords = (a: CourseArticle): number =>
  countWords(a.body.flatMap((b) => ('p' in b ? [b.p] : 'h2' in b ? [b.h2] : 'ul' in b ? b.ul : b.table.flat())).join(' '));

/**
 * Korean written by us that the owner has not said yes to (docs/chantier/hangul/CORENNE-A-RELIRE.md). An article holding
 * one of these words has no page. Take the word out of this list the day Mingi approves it.
 */
export const AWAITING_OWNER: readonly string[] = [];

export const awaitsOwner = (a: CourseArticle, waiting: readonly string[] = AWAITING_OWNER): boolean =>
  (JSON.stringify(a).match(/[\u3131-\u318e\uac00-\ud7a3]+/g) ?? []).some((word) => waiting.includes(word));

export const isPublishable = (a: CourseArticle, waiting: readonly string[] = AWAITING_OWNER): boolean => {
  if (awaitsOwner(a, waiting)) return false;
  const answer = countWords(a.answer ?? '');
  return (a.sources?.length ?? 0) >= MIN_SOURCES && bodyWords(a) >= MIN_WORDS && answer >= 40 && answer <= 60 && a.updated !== undefined && a.description !== undefined;
};

export const COURSE_ARTICLES: readonly CourseArticle[] = [
  {
    slug: 'how-to-read-idol-names-in-hangul',
    title: 'How to read idol names in Hangul',
    lead: 'Start here with two names.',
    tag: 'Read',
    practise: { part: 'letters', lesson: 0 },
    description: 'How to read idol names in Hangul: see how letters stack into blocks, then read Jisoo and Jennie step by step, one syllable at a time.',
    answer: 'To read an idol name in Hangul, take one block at a time, because each block is one syllable. Start with the consonant, then read the vowel beside it or under it, and finish with the bottom letter if there is one. Jisoo is two blocks and Jin is one.',
    updated: '2026-12-29',
    body: [
      { p: 'Hangul letters are grouped in blocks. One block is one syllable. Once you see that, names get much easier. A block starts with a consonant, adds a vowel, and sometimes ends with one more consonant.', cite: [1] },
      { h2: 'Where each letter goes' },
      { p: 'The shape of the vowel tells you where to look. A vowel with a long upright stroke, like ㅣ, sits to the right of the consonant. A vowel with a long flat stroke, like ㅜ or ㅡ, sits under it. If there is a last consonant, it goes at the bottom. So you read a block left to right or top to bottom, and the bottom letter comes last.', cite: [1] },
      { h2: "Let's read \"Jisoo\"" },
      { p: 'ㅈ is j and ㅣ is ee. Together they make <b>지</b>, "ji". ㅅ is s and ㅜ is oo. Together they make <b>수</b>, "soo". Side by side: <b>지수</b>. That is the stage name Jisoo, of BLACKPINK.', cite: [1, 2] },
      { h2: 'Now "Jennie"' },
      { p: 'You already know ㅈ. Add ㅔ, "eh", and you get <b>제</b>. Then ㄴ and ㅣ make <b>니</b>. So <b>제니</b> is Jennie. Notice that ㅈ is written j here, just like in Jisoo.', cite: [3] },
      { h2: 'The silent letter' },
      { p: 'Every block starts with a consonant, even when the syllable starts with a vowel sound. In that case the block takes ㅇ, which is silent at the start and only holds the place. The same letter at the bottom of a block is not silent: there it sounds like "ng".', cite: [1] },
      { h2: 'Why the letters are worth learning' },
      { p: 'Hangul is an alphabet. King Sejong created it in the fifteenth century, and it was officially published in 1446. Today it has 24 basic letters, 14 consonants and 10 vowels, plus combinations of them. The shapes of five basic consonants are based on the parts of the mouth and throat that make the sound.', cite: [1] },
      { h2: 'Three tips' },
      {
        ul: [
          'Read one block at a time, left to right, and do not guess the whole name at once.',
          'Every block starts with a consonant. If there is no sound at the start, you will see the silent ㅇ.',
          'A letter at the bottom comes last. <b>진</b> is j, ee, n: Jin.',
        ],
      },
      { p: 'Practise with names you already know. When a name appears on a screen, count the blocks first: that tells you how many syllables to say. Then look at each block for its first letter, its vowel and its bottom letter.' },
    ],
    sources: [
      { label: 'Hangul (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Hangul' },
      { label: 'Jisoo (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Jisoo' },
      { label: 'Jennie (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Jennie_(singer)' },
    ],
  },
  {
    slug: 'oppa-hyung-noona-unnie',
    title: 'Oppa, hyung, noona, unnie: who says what?',
    lead: 'It depends on who is talking.',
    tag: 'Words',
    practise: { part: 'words', lesson: 5 },
    description: 'Oppa hyung noona unnie meaning: who says which word, what it tells you about age, and when fans use it. A short chart in Hangul.',
    answer: 'Oppa and hyung both mean older brother. Noona and unnie both mean older sister. The word you pick depends on who is speaking: a woman says oppa or unnie, a man says hyung or noona. These words are not only for family, so you will also hear them between people who are not related.',
    updated: '2026-12-30',
    body: [
      { p: 'These words mean older brother or older sister. Which one you use depends on you, not only on the other person. A speaker first asks two questions: am I a man or a woman, and is this person older than me?', cite: [1] },
      {
        table: [
          ['You are', 'Older man', 'Older woman'],
          ['A woman', '오빠 (oppa)', '언니 (unnie)'],
          ['A man', '형 (hyung)', '누나 (noona)'],
        ],
        cite: [1],
      },
      { h2: 'Why age matters so much' },
      { p: 'Korean speech changes with age. Except between very close people, speakers choose their words according to whether the other person was born before them, in the same year, or after them. It is also common in Korea to ask people about their age. The sibling words are one part of this wider habit.', cite: [1] },
      { h2: 'Are they only for family?' },
      { p: 'No. These terms are not limited to real relatives. So when you hear one between two people, it does not mean that they are brother and sister.', cite: [1] },
      { h2: 'What about younger people?' },
      { p: 'The word for a younger brother or sister is 동생 (dongsaeng). When Korean speakers address someone, kinship terms are the most common form, and they often avoid the word "you". Addressing people by their given names is generally considered rude.', cite: [1, 3] },
      { h2: 'Oppa among K-pop fans' },
      { p: 'The Korea Herald lists oppa among the Korean words K-pop fans use, and describes it as "the term females use to affectionately call older males".', cite: [2] },
      { h2: 'Other words you may hear' },
      { p: 'The youngest member of a K-pop group is often called the maknae, a Korean word for the youngest sibling. You may also hear sunbae, used for a senior colleague or a mentor, and hubae, used for a junior.', cite: [2, 1] },
      { p: 'Another word to know is ssi (씨), a polite ending used between people of about the same level. It goes after a full name or a first name. Putting it after a family name alone can sound rude, so keep it with the whole name or the given name.', cite: [1, 4] },
      { h2: 'A quick way to choose' },
      {
        ul: [
          'Are you a woman? Use oppa for an older man and unnie for an older woman.',
          'Are you a man? Use hyung for an older man and noona for an older woman.',
          'Not close yet? Among adults of similar standing, the full name with ssi is acceptable.',
        ],
        cite: [3],
      },
    ],
    sources: [
      { label: 'Korean honorifics (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_honorifics' },
      { label: 'The Korea Herald, 9 October 2017', url: 'https://www.koreaherald.com/article/1466467' },
      { label: 'Korean name (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_name' },
      { label: 'Standard Korean Language Dictionary, entry ssi', url: dictEntry(454589) },
    ],
  },
  {
    slug: 'korean-words-in-kpop',
    title: '25 Korean words for K-pop fans',
    lead: 'Short words, each with its dictionary entry.',
    tag: 'Words',
    practise: { part: 'words', lesson: 2 },
    description: '25 short Korean words for K-pop fans, in Hangul with how to say them, their meaning and the dictionary entry: love, dream, star, song and more.',
    answer: 'Here are 25 short Korean words worth knowing as a K-pop fan: love, heart, dream, star, night, song, dance and more. Each one is shown in Hangul with a romanization and a meaning, and with a link to its entry in the Standard Korean Language Dictionary.',
    updated: '2026-12-30',
    body: [
      { p: 'You do not need full sentences to start. Learn these words, then look for them the next time you read lyrics or watch a video. The romanization follows the Revised Romanization of Korean, the official system of South Korea.', cite: [1, 2] },
      {
        table: [
          ['Korean', 'Say it', 'Meaning'],
          ['사랑', 'sarang', 'love'],
          ['마음', 'maeum', 'heart, feelings'],
          ['꿈', 'kkum', 'dream'],
          ['별', 'byeol', 'star'],
          ['밤', 'bam', 'night'],
          ['하늘', 'haneul', 'sky'],
          ['바람', 'baram', 'wind'],
          ['비', 'bi', 'rain'],
          ['꽃', 'kkot', 'flower'],
          ['빛', 'bit', 'light'],
          ['눈', 'nun', 'eye, or snow'],
          ['손', 'son', 'hand'],
          ['나', 'na', 'I, me'],
          ['너', 'neo', 'you'],
          ['우리', 'uri', 'we, us'],
          ['지금', 'jigeum', 'now'],
          ['오늘', 'oneul', 'today'],
          ['내일', 'naeil', 'tomorrow'],
          ['시간', 'sigan', 'time'],
          ['세상', 'sesang', 'world'],
          ['노래', 'norae', 'song'],
          ['춤', 'chum', 'dance'],
          ['이름', 'ireum', 'name'],
          ['다시', 'dasi', 'again'],
          ['함께', 'hamkke', 'together'],
        ],
        dict: [
          [['sarang', 435977]],
          [['maeum', 422607]],
          [['kkum', 406060]],
          [['byeol', 429104]],
          [['bam', 427276]],
          [['haneul', 503497]],
          [['baram', 426114]],
          [['bi', 158924]],
          [['kkot', 405544]],
          [['bit', 437713]],
          [['nun, eye', 409998], ['nun, snow', 71074]],
          [['son', 448742]],
          [['na', 58349]],
          [['neo', 64767]],
          [['uri', 467930]],
          [['jigeum', 309296]],
          [['oneul', 460284]],
          [['naeil', 406113]],
          [['sigan', 448126]],
          [['sesang', 447232]],
          [['norae', 67005]],
          [['chum', 496999]],
          [['ireum', 471236]],
          [['dasi', 407370]],
          [['hamkke', 501524]],
        ],
        cite: [1],
      },
      { h2: 'One spelling, two words' },
      { p: 'Some Korean words are written the same but mean different things, and the dictionary gives them separate entries. 눈 is an eye in one entry and snow in another, where it is said with a long vowel. 밤 is the night, and also a chestnut. 비 is rain, and also a broom. 손 is a hand, and also a guest. Read the whole line to find out which one you have.', cite: [1] },
      { h2: 'Who is 나, who is 너?' },
      { p: '나 is the word for yourself when you speak to someone of your own standing or below. 너 points at the listener, when that person is a friend or someone below you. Both are casual words, so do not use 너 with a person you do not know well.', cite: [1] },
      { h2: 'How to practise' },
      {
        ul: [
          'Cover the meaning column and read each word aloud from the Hangul.',
          'Take five words a day: that covers the whole list in five days.',
          'Start with the one block words, such as 꿈, 별, 밤 and 비, then move to 사랑, 하늘 and 노래.',
          'Write the words you know from memory, then compare the blocks with the table.',
          'Play a song you like and note every word from this list that you catch.',
        ],
      },
      { p: 'The last column of the table opens the entry of each word. The entries are written in Korean, so they are also a good way to see how far you can already read: find the word at the top of the page, then look for it again in the example sentences.' },
    ],
    sources: [
      { label: 'Standard Korean Language Dictionary (National Institute of Korean Language)', url: DICT_HOME },
      { label: 'Revised Romanization of Korean (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Revised_Romanization_of_Korean' },
    ],
  },
  {
    slug: 'why-jisoo-is-written-jisu',
    title: 'Why is Jisoo sometimes written "Jisu"?',
    lead: 'One name, two spellings.',
    tag: 'Read',
    practise: { part: 'letters', lesson: 3 },
    description: 'Jisoo or Jisu? See why one Korean name has two spellings, how the official South Korean romanization works and how stage names differ.',
    answer: 'Korean is written in Hangul, and there is more than one way to put it in our letters. The official South Korean system writes 지수 as "Jisu". The singer herself is known as Jisoo. Both spellings point to the same two blocks of Hangul.',
    updated: '2026-12-29',
    body: [
      { p: 'Korean names are written in Hangul. When people write them in our letters, there is more than one way to do it. Writing Korean in the Latin alphabet is called romanization.' },
      { h2: 'The official way' },
      { p: 'South Korea has a standard system, the Revised Romanization of Korean. It was released in July 2000. Apply its letter table to 지수 and you get "Jisu"; apply it to 정국 and you get "Jeongguk".', cite: [1, 2, 3] },
      { p: 'The system is used for place names, personal names and business names. It only uses the 26 letters of the basic Latin alphabet. Road signs and station maps in South Korea were changed to follow it.', cite: [1] },
      { h2: 'The other system' },
      { p: 'George McCune and Edwin Reischauer published the McCune-Reischauer system in 1939. A variant of it is official in North Korea, North American library catalogues use another variant (ALA-LC), and South Korea used another variant from 1984 to 2000. It adds marks to some letters, such as ŏ and ŭ, and apostrophes to others. When people typed without the marks, different sounds looked the same.', cite: [4, 1] },
      { h2: 'The stage name' },
      { p: "A stage name does not always follow the official system. BLACKPINK's 지수 is known as \"Jisoo\". BTS's 정국 uses \"Jung Kook\".", cite: [2, 3] },
      { h2: 'Letters that cause trouble' },
      {
        table: [
          ['Hangul', 'Official', 'You may also see'],
          ['ㅜ', 'u', 'oo, as in Jisoo'],
          ['ㅓ', 'eo', 'u, as in Jung Kook'],
          ['ㅡ', 'eu', 'ŭ, in McCune-Reischauer'],
          ['ㅈ', 'j', 'ch, in McCune-Reischauer'],
        ],
        cite: [1, 2, 3, 4],
      },
      { h2: 'What to do with two spellings' },
      { p: 'If you search for an artist, use the spelling they use themselves. If you want to know how to say a name, go back to the Hangul. In the official system, "eo" and "eu" each stand for one Korean vowel.', cite: [1] },
      { p: 'That is one good reason to learn Hangul: the block 수 is always the same, whether someone writes it "su" or "soo". Once you can read it, you no longer need to guess from the English letters.' },
      { h2: 'A small test' },
      { p: 'Look at <b>지수</b> and say it aloud before reading any romanization. Then compare what you said with "Jisu" and "Jisoo". Both try to write the same two sounds. Do the same with <b>정국</b>: the first block ends in ㅇ, the second ends in ㄱ, and the two spellings above are two attempts at the same pair of blocks.' },
    ],
    sources: [
      { label: 'Revised Romanization of Korean (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Revised_Romanization_of_Korean' },
      { label: 'Jisoo (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Jisoo' },
      { label: 'Jung Kook (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Jung_Kook' },
      { label: 'McCune-Reischauer (Wikipedia)', url: 'https://en.wikipedia.org/wiki/McCune%E2%80%93Reischauer' },
    ],
  },
  {
    slug: 'how-korean-names-work',
    title: 'How Korean names work',
    lead: 'Family name first.',
    tag: 'Culture',
    practise: { part: 'letters', lesson: 7 },
    description: 'How Korean names work: the family name comes first, most given names have two syllables, and Kim, Lee and Park are very common.',
    answer: 'A Korean name usually has a family name first and a given name second, with no middle name. In 김영수, a name made up as an example, 김 (Kim) is the family name and 영수 (Yeongsu) is the given name. Most family names are one syllable, and most given names are two.',
    updated: '2026-12-30',
    body: [
      { p: 'In Korean, the family name comes first. Take 김영수, a name made up as an example: <b>김</b> (Kim) is the family name and <b>영수</b> (Yeongsu) is the given name. There is no middle name.', cite: [1] },
      { h2: 'How many syllables?' },
      { p: 'Most family names have one syllable, although a few have two, such as Namgung and Hwangbo. Given names usually have two syllables, but you will also meet names with one, three or more. So a typical full name has three blocks in Hangul: one for the family and two for the person.', cite: [1] },
      { h2: 'The most common family names' },
      { p: '김 (Kim), 이 (Lee) and 박 (Park) are the three most common. Together they were the names of 44.6% of South Koreans in the 2015 census. Historically, many people simply adopted popular, prestigious names, which is one reason a few names are so common. Fewer than 300 family names were in use in 2000.', cite: [1] },
      { p: '이 is only the sound "ee" in Korean. It has no L sound at all, even though it is usually written "Lee" in our letters. You may also see it written "Yi".', cite: [1] },
      { h2: 'Where given names come from' },
      { p: 'Many given names are made with Chinese characters, called hanja, each with its own meaning. Some parents instead choose native Korean words, usually of two syllables. In some families, one syllable of the name is shared by everyone born in the same generation.', cite: [1] },
      { h2: 'What changes with marriage' },
      { p: 'In South Korea, both partners keep their full names when they marry. A mother and her children can therefore have different family names, because most children take the family name of the father.', cite: [1] },
      { h2: 'How to address someone' },
      { p: 'Adults of similar standing can address each other by the full name followed by the polite ending ssi (씨). Using the family name alone, even with that ending, is not appropriate.', cite: [1, 3] },
      { h2: 'And stage names?' },
      { p: 'Some artists go by one name. Jisoo of BLACKPINK is one of them. When you read a list of idol names, do not expect every one to show a family name, and do not assume that the first word is the given name.', cite: [2] },
      { h2: 'Reading a full name' },
      { p: 'Take the three blocks one at a time. The family name comes first, then the two blocks of the given name. In <b>김영수</b> that gives Kim, then Yeongsu.' },
    ],
    sources: [
      { label: 'Korean name (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_name' },
      { label: 'Jisoo (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Jisoo' },
      { label: 'Standard Korean Language Dictionary, entry ssi', url: dictEntry(454589) },
    ],
  },
  {
    slug: 'kpop-group-names-in-hangul',
    title: 'How to read K-pop group names in Hangul',
    lead: 'From two blocks to six.',
    tag: 'Read',
    practise: { part: 'letters', lesson: 14 },
    groupQuizzes: ['itzy', 'ive', 'aespa', 'seventeen', 'newjeans', 'blackpink', 'enhypen', 'le-sserafim', 'bts', 'babymonster'],
    description: 'K-pop group names in Korean: read BTS, aespa, BLACKPINK and more in Hangul, with how each one sounds, block by block, to practise.',
    answer: 'Many K-pop group names in Hangul copy the sound of the international name, so you can read them aloud and recognise them. 아이브 is IVE and 에스파 is aespa. BTS is different: its Korean name, 방탄소년단, is a full Korean phrase with its own meaning.',
    updated: '2026-12-29',
    body: [
      { p: 'Many group names in Hangul copy the sound, not the English spelling. Say them out loud and you will hear it. This makes group names a good first reading exercise: you already know the answer, so you can check yourself.', cite: [12] },
      {
        table: [
          ['Hangul', 'Sounds like', 'Group'],
          ['있지', 'it-ji', 'ITZY'],
          ['아이브', 'a-i-beu', 'IVE'],
          ['에스파', 'e-seu-pa', 'aespa'],
          ['세븐틴', 'se-beun-tin', 'SEVENTEEN'],
          ['뉴진스', 'nyu-jin-seu', 'NewJeans'],
          ['블랙핑크', 'beul-laek-ping-keu', 'BLACKPINK'],
          ['엔하이픈', 'en-ha-i-peun', 'ENHYPEN'],
          ['르세라핌', 'reu-se-ra-pim', 'LE SSERAFIM'],
          ['방탄소년단', 'bang-tan-so-nyeon-dan', 'BTS'],
          ['베이비몬스터', 'be-i-bi-mon-seu-teo', 'BABYMONSTER'],
        ],
        cite: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12],
      },
      { h2: 'Look for the "eu"' },
      { p: 'A Korean syllable starts with at most one consonant, which may be followed only by a glide such as y or w. In 블랙핑크, the first block is b, then the vowel ㅡ, then l at the bottom.', cite: [11] },
      { h2: 'Look at the ends' },
      { p: 'Only seven consonant sounds can end a Korean syllable. Look at 아이브: the v of IVE is written in a block of its own, "beu", a b followed by the vowel ㅡ.', cite: [11] },
      { h2: 'A name with a meaning' },
      { p: '방탄소년단 does not copy the letters B, T and S, yet BTS stands for that Korean phrase. It is read "bang-tan-so-nyeon-dan", and its literal translation is "Bulletproof Boy Scouts". Learn this one as a word of its own.', cite: [9] },
      { h2: 'Sounds that change on the way' },
      { p: 'The Hangul does not always match the English letters. In 르세라핌 the last block reads "pim" where the name has "fim", and in 아이브 the v of IVE is written with a b sound.', cite: [8, 2] },
      { h2: 'How to use this list' },
      {
        ul: [
          'Cover the right column and read the Hangul aloud.',
          'Count the blocks before you speak: 있지 has two, 방탄소년단 has five.',
          'Find the blocks that use ㅡ, the "eu" sound.',
          'Then look for the same letters in names you have not learned yet.',
        ],
      },
      { p: 'The sound column above is a guide for reading, block by block. It is not the official spelling of any group, so keep the spelling each group uses when you search for them.' },
      { p: 'Start with the short ones. 있지 and 아이브 are quick to read. Then move to 에스파 and 세븐틴, where two blocks of 세븐틴 end in ㄴ. Keep 블랙핑크 and 베이비몬스터 for the end, when blocks no longer feel new.' },
    ],
    sources: [
      { label: 'Itzy (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Itzy' },
      { label: 'IVE (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Ive_(group)' },
      { label: 'aespa (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Aespa' },
      { label: 'SEVENTEEN (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Seventeen_(South_Korean_band)' },
      { label: 'NewJeans (Wikipedia)', url: 'https://en.wikipedia.org/wiki/NewJeans' },
      { label: 'BLACKPINK (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Blackpink' },
      { label: 'ENHYPEN (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Enhypen' },
      { label: 'LE SSERAFIM (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Le_Sserafim' },
      { label: 'BTS (Wikipedia)', url: 'https://en.wikipedia.org/wiki/BTS' },
      { label: 'BABYMONSTER (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Babymonster' },
      { label: 'Korean phonology (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_phonology' },
      { label: 'Revised Romanization of Korean (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Revised_Romanization_of_Korean' },
    ],
  },
  {
    slug: 'korean-for-kpop-concerts',
    title: 'Korean phrases for a K-pop concert',
    lead: 'Eight things to shout or say.',
    tag: 'Words',
    practise: { part: 'words', lesson: 6 },
    description: 'Korean you can use at a K-pop concert: eight things to shout or say, in Hangul, with how to pronounce them and when to use each one.',
    answer: 'At a K-pop concert you can use short Korean words: saranghae for I love you, angkoreu to ask for one more song, choego for the best. Keep polite forms such as gamsahamnida for staff. The table gives each phrase in Hangul, when to use it and its dictionary entry.',
    updated: '2026-12-30',
    body: [
      { p: 'Eight phrases are enough for a first concert. Say them out loud at home a few times, so that they come out easily in the crowd. The last column of the table opens the dictionary entry behind each phrase.' },
      {
        table: [
          ['Korean', 'Say it', 'When'],
          ['사랑해', 'saranghae', 'I love you'],
          ['앙코르', 'angkoreu', 'You want one more song'],
          ['최고', 'choego', 'The best!'],
          ['파이팅', 'paiting', 'You can do it!'],
          ['보고 싶었어', 'bogo sipeosseo', 'I missed you'],
          ['고마워', 'gomawo', 'Thanks, to someone close'],
          ['감사합니다', 'gamsahamnida', 'Thank you, to staff'],
          ['안녕히 가세요', 'annyeonghi gaseyo', 'Goodbye, to someone who is leaving'],
        ],
        dict: [
          [['saranghada', 166266]],
          [['angkoreu', 220801]],
          [['choego', 491576]],
          [['paiting', 499351]],
          [['boda', 149229], ['sipda', 455652]],
          [['gomapda', 396122]],
          [['gamsahada', 387972]],
          [['annyeonghi', 217942], ['gada', 707]],
        ],
        cite: [1],
      },
      { h2: 'Where the words come from' },
      { p: '앙코르 comes from the word encore: calling a performer back with applause. 파이팅 comes from the English word fighting. In sport, players shout it to each other, and supporters shout it to cheer a player on. 최고 means the highest.', cite: [1] },
      { h2: 'Casual or polite?' },
      { p: '사랑해, 고마워 and 보고 싶었어 are casual forms, without the yo ending. The casual style is used between close friends and relatives, and by adults to children. 감사합니다 and 안녕히 가세요 are polite forms, so keep them for staff and for people you do not know.', cite: [2] },
      { h2: 'Reading the long ones' },
      { p: '보고 싶었어 is built from two words: boda, to see, and sipda, which says that you want to do something. Put together, they say that you wanted to see someone: I missed you. 안녕히 가세요 starts with annyeonghi, an adverb for being well and at ease, and ends with a form of gada, to go.', cite: [1] },
      { h2: 'How the dictionary lists them' },
      { p: 'A Korean dictionary lists verbs and adjectives under a form that ends in da. So you find 사랑해 under saranghada and 고마워 under gomapda. The links in the table take you to that form, and the ending shows how polite the sentence is.', cite: [3, 1, 2] },
      { h2: 'Before the show' },
      {
        ul: [
          'Cover the Korean and read the romanization, then do it the other way round.',
          'Practise 사랑해 and 최고 first: they are short and easy to shout.',
          'Keep the polite phrases for the people who check your ticket or help you.',
          'Write the eight phrases on a card and read it on the way to the venue.',
          'After the show, note the phrases you heard, and look them up in the table.',
        ],
      },
      { p: 'Do not worry about a perfect accent. Read one block at a time, and give every block its own beat: 감사합니다 has five blocks, so it has five beats. 앙코르 has three. Counting the blocks first stops you from swallowing the end of a long phrase.' },
    ],
    sources: [
      { label: 'Standard Korean Language Dictionary (National Institute of Korean Language)', url: DICT_HOME },
      { label: 'Korean speech levels (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_speech_levels' },
      { label: 'Korean verbs (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_verbs' },
    ],
  },
  {
    slug: 'count-to-ten-in-korean',
    title: 'Count to ten in Korean',
    lead: 'And why there are two sets of numbers.',
    tag: 'Words',
    practise: { part: 'numbers', lesson: 0 },
    description: 'Count to ten in Korean: Korean numbers 1 to 10 in both sets, in Hangul with romanization, and when to use the native or the Sino-Korean set.',
    answer: 'Korean has two sets of numbers. The native set starts 하나, 둘, 셋 and is used for counting things and for age with 살. The Sino-Korean set starts 일, 이, 삼 and is used for dates, money, minutes and phone numbers. Learn both up to ten first.',
    updated: '2026-12-29',
    body: [
      { p: 'Korean has two sets of numbers. One is native Korean. The other, called Sino-Korean, comes almost entirely from Chinese numerals. Both are in regular use.', cite: [1] },
      {
        table: [
          ['', 'Korean set', 'Second set'],
          ['1', '하나 hana', '일 il'],
          ['2', '둘 dul', '이 i'],
          ['3', '셋 set', '삼 sam'],
          ['4', '넷 net', '사 sa'],
          ['5', '다섯 daseot', '오 o'],
          ['6', '여섯 yeoseot', '육 yuk'],
          ['7', '일곱 ilgop', '칠 chil'],
          ['8', '여덟 yeodeol', '팔 pal'],
          ['9', '아홉 ahop', '구 gu'],
          ['10', '열 yeol', '십 sip'],
        ],
        cite: [1],
      },
      { h2: 'When do I use which?' },
      { p: 'The native set is used to count people, objects, hours and ages. The Sino-Korean set is used for dates, money, minutes, addresses and phone numbers. Telling the time mixes the two: the hour takes a native number and the minute takes a Sino-Korean one.', cite: [1] },
      { h2: 'Numbers that change shape' },
      { p: "Before a counting word, some native numbers drop their last letter or sound. One becomes han, two becomes du, three becomes se, four becomes ne, and twenty becomes seumu. That is why \"three o'clock\" starts with se and not with set.", cite: [1] },
      { h2: 'And after ten?' },
      { p: 'In the Sino-Korean set, you only put pieces together: 23 is 이십삼, "two ten three". The native set is used for everyday counting up to 99, and above that Sino-Korean numbers take over. The lessons here go to 99 in native Korean and to 100 in Sino-Korean.', cite: [1] },
      { h2: 'Zero' },
      { p: 'Zero comes from the Sino-Korean side. You may meet it as yeong or as gong.', cite: [1] },
      { h2: 'Counting your age' },
      { p: "With the word 살, age takes a native number. Under the traditional Korean count, a baby was one year old at birth and everyone gained a year on New Year's Day. Since 28 June 2023, South Korea has used the international count on official documents. The older count is still kept for a few things, such as the year children start elementary school.", cite: [1, 2] },
      { h2: 'How to learn them' },
      {
        ul: [
          'Say 하나, 둘, 셋 until you can do it without looking.',
          'Add four to ten in one set before you open the other.',
          'Practise with something real: count tracks, members or photocards with the native set.',
          'Read a date or a price aloud with the second set.',
        ],
      },
      { p: 'Do not try to learn both sets to a hundred on the same day. Ten in each set covers a lot of ground, and Sino-Korean numbers above ten are built from the same pieces. When you hear a number in a video, ask yourself first which set it comes from: that tells you whether someone is counting things or reading a figure.' },
    ],
    sources: [
      { label: 'Korean numerals (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_numerals' },
      { label: 'East Asian age reckoning (Wikipedia)', url: 'https://en.wikipedia.org/wiki/East_Asian_age_reckoning' },
    ],
  },
  {
    slug: 'hello-and-thank-you-in-korean',
    title: 'Hello and thank you in Korean: polite or casual',
    lead: 'Two versions of the same words.',
    tag: 'Words',
    practise: { part: 'words', lesson: 0 },
    description: 'Hello, thank you, sorry, yes and no in Korean: the polite and the casual versions side by side, with a quick trick to hear politeness.',
    answer: 'Korean has polite and casual versions of everyday words. Say 안녕하세요 and 감사합니다 to people you do not know well, and keep short forms such as 안녕 and 고마워 for close friends. Many polite sentences end in yo, so listen for that ending.',
    updated: '2026-12-30',
    body: [
      { p: 'Korean changes with the person you are talking to. Speakers choose a speech level that shows how formal the moment is and who is listening. When you are not sure, choose the polite column.', cite: [2] },
      {
        table: [
          ['Meaning', 'Polite', 'With close friends'],
          ['Hello', '안녕하세요', '안녕'],
          ['Thank you', '감사합니다', '고마워'],
          ['Sorry', '죄송합니다', '미안해'],
          ['Yes', '네', '응'],
          ['No', '아니요', '아니'],
        ],
        dict: [
          [['annyeonghada', 217941], ['annyeong', 456064]],
          [['gamsahada', 387972], ['gomapda', 396122]],
          [['joesonghada', 481942], ['mianhada', 428103]],
          [['ne', 65013], ['eung', 471402]],
          [['aniyo', 450458], ['ani', 207169]],
        ],
        cite: [1],
      },
      { h2: 'Which style when' },
      { p: 'The polite style that ends in 요 (yo) is used between strangers, especially those who are older or of the same age, and between colleagues. The casual style, without it, is used between close friends and relatives, and by adults to children. A more formal style, as in 감사합니다, is common with customers and on television.', cite: [2] },
      { h2: 'Yes and no' },
      { p: 'The dictionary keeps 네 for answering someone above you, or saying yes to their question. 응 is for someone of your own standing or below. 아니요 and 아니 split the same way: the first answers someone above you, the second an equal or a junior.', cite: [1] },
      { h2: 'Hello and goodbye' },
      { p: '안녕 is not only hello. Friends who are at ease with each other say it when they meet and when they part. The word comes from a noun for peace and well being, and annyeonghada means to be at ease, without trouble. 안녕하세요 is built on that same word.', cite: [1] },
      { h2: 'Sorry, two ways' },
      { p: '죄송합니다 comes from joesonghada, which the dictionary explains as being sorry to the point of feeling at fault. 미안해 comes from mianhada, to feel uneasy or ashamed towards someone. Keep the first for people you owe more respect, and the second for friends.', cite: [1] },
      { h2: 'A quick trick' },
      { p: 'Many polite sentences end in 요 (yo). If you hear it in a video or a live stream, the person is being polite. Phrasebooks for people learning Korean mostly use this style, so it is a safe one to learn first.', cite: [2] },
      { h2: 'How to practise' },
      {
        ul: [
          'Say each polite word, then its casual partner, without looking at the table.',
          'Picture who you are talking to before you pick a column.',
          'Read the Hangul block by block: 안녕하세요 has five blocks.',
          'Listen for 요 at the end of sentences in the next video you watch.',
          'Come back after a day and cover the polite column to test yourself.',
        ],
      },
    ],
    sources: [
      { label: 'Standard Korean Language Dictionary (National Institute of Korean Language)', url: DICT_HOME },
      { label: 'Korean speech levels (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_speech_levels' },
    ],
  },
  {
    slug: 'korean-final-consonants',
    title: 'Batchim: why Jung Kook ends with a hard stop',
    lead: 'The seven bottom sounds.',
    tag: 'Read',
    practise: { part: 'letters', lesson: 14 },
    description: 'Korean final consonants, or batchim: the seven sounds you hear at the bottom of a Hangul block, and why Jung Kook ends with a hard stop.',
    answer: 'A consonant at the bottom of a Hangul block is called 받침, batchim. Many letters can sit there, but only seven sounds come out. A final k, t or p is not released, so the word seems to stop. That is what you hear at the end of 국 in Jung Kook.',
    updated: '2026-12-30',
    body: [
      { p: 'A letter at the bottom of a block is called 받침 (batchim). Many letters can sit there, but you only hear seven sounds: k, n, t, l, m, p and ng.', cite: [1, 3] },
      {
        table: [
          ['You see', 'You hear', 'Example'],
          ['ㄱ ㅋ ㄲ', 'k', '국 guk'],
          ['ㄴ', 'n', '진 jin'],
          ['ㄷ ㅌ ㅅ ㅆ ㅈ ㅊ', 't', '있 it'],
          ['ㄹ', 'l', '슬 seul'],
          ['ㅁ', 'm', '밤 bam'],
          ['ㅂ ㅍ', 'p', '홉 hop'],
          ['ㅇ', 'ng', '정 jeong'],
        ],
        cite: [1],
      },
      { h2: 'Why do several letters sound the same?' },
      { p: 'At the end of a syllable, Korean consonants are reduced. The sounds made with the tip or front of the tongue all become the same t. The sounds made with the lips become p, and those made at the back of the mouth become k. The letters stay different on the page, so spelling still shows which one you have.', cite: [1] },
      { h2: 'Why does it stop?' },
      { p: 'For k, t and p, you close your mouth or tongue and do not let the air out. There is no small puff after the sound. That is how 국 ends.', cite: [1] },
      { h2: 'Jung Kook' },
      { p: 'Jung Kook of BTS is written 정국 in Hangul.', cite: [2] },
      { p: 'The first block ends in ng. The second ends in a k sound with no audible release.', cite: [1] },
      { h2: 'When the next sound changes it' },
      { p: 'A bottom letter can change because of what follows. Before a nasal sound such as m or n, a stop becomes nasal too. In the Korean word for "Korean language", 한국말 (hangukmal), the k is said as ng before the m: "hangungmal".', cite: [1, 4] },
      { p: 'When a vowel follows, the picture changes again. Some blocks end with two consonants, and Korean only pronounces both of them when a vowel comes after. Do not worry about these pairs at the start. Learn the seven sounds first.', cite: [1] },
      { h2: 'How to practise' },
      {
        ul: [
          'Read each example in the table and freeze on the last sound.',
          'Hold your hand near your mouth: for k, t and p at the end, you should feel no puff.',
          'Compare 밤 and 홉: the lips close for both, yet they are two different sounds.',
          'Look at the bottom of a block before you say it, so the ending does not surprise you.',
        ],
      },
    ],
    sources: [
      { label: 'Korean phonology (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_phonology' },
      { label: 'Jung Kook (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Jung_Kook' },
      { label: 'Standard Korean Language Dictionary, entry batchim', url: dictEntry(430898) },
      { label: 'Standard Korean Language Dictionary, entry hangukmal', url: dictEntry(361475) },
    ],
  },
  {
    slug: 'fan-words-in-korean',
    title: 'K-pop fan words in Korean',
    lead: 'Lightstick, fancam, comeback.',
    tag: 'Words',
    practise: { part: 'words', lesson: 4 },
    body: [
      { p: 'You already use many of these words. Here\'s how they look in Hangul.' },
      {
        table: [
          ['Korean', 'Say it', 'Meaning'],
          ['컴백', 'keombaek', 'comeback: a return with new music'],
          ['직캠', 'jikkaem', 'fancam: a video that follows one performer'],
          ['응원봉', 'eungwonbong', 'lightstick'],
          ['포토카드', 'potokadeu', 'photocard'],
          ['팬미팅', 'paenmiting', 'fan meeting'],
          ['대상', 'daesang', 'grand prize'],
          ['최애', 'choeae', 'your bias, your favourite'],
          ['연습생', 'yeonseupsaeng', 'trainee'],
          ['떼창', 'ttechang', 'the crowd singing along together'],
        ],
      },
    ],
  },
  {
    slug: 'learn-hangul-in-7-days',
    title: 'Learn to read Hangul in 7 days',
    lead: 'Ten minutes a day.',
    tag: 'Plan',
    practise: { part: 'letters', lesson: 0 },
    body: [
      { p: 'You can learn the letters fast. Reading them quickly takes longer, so keep the days short.' },
      {
        table: [
          ['Day', 'Do this'],
          ['1', 'Lessons 1 to 3. Read Momo, Sana and Mina.'],
          ['2', 'Lessons 4 to 7. Say every block out loud.'],
          ['3', 'Lessons 8 to 11. Meet the bottom letter.'],
          ['4', 'Lessons 12 to 14. Write ten names by hand.'],
          ['5', 'Lessons 15 and 16. Read the back of an album.'],
          ['6', 'Lessons 17 to 20.'],
          ['7', 'No new letters. Read group names until it feels easy.'],
        ],
      },
      { h2: 'What comes next?' },
      { p: 'Reading isn\'t the same as understanding. After the letters, you need words and grammar.' },
    ],
  },
];

/** The articles that have a page. */
export const publishedArticles = (list: readonly CourseArticle[] = COURSE_ARTICLES): CourseArticle[] => list.filter((a) => isPublishable(a));
