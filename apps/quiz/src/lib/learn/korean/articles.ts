// Ported as is from the validated prototype docs/chantier/pulse-proto/hangul.html (Korean reread by the owner on 26/12).
// Never add or change a Korean string here: it goes back to the owner first. Closed list: nothing comes from idols.name_hangul.
// The 12 articles. Slugs are proposed in docs/chantier/hangul/SEO-PLAN.md, not final before the kq-seo-lead read. Text may carry <b>
// (components/learn-korean/bold-text.tsx renders that tag and nothing else). English titles and sentences revised after the SEO review of 29/12;
// the Korean is the prototype's. A thin or unsourced article is data only, never a page (isPublishable).

/** cite: the sources (1 is the first) that hold the facts of the block; the page links them next to it. */
export type ArticleBlock = ({ p: string } | { h2: string } | { ul: string[] } | { table: string[][] }) & { cite?: number[] };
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
export const ARTICLES_PUBLISHED_ON = '2026-12-29';

/** dateModified: a later material change, else the publication day. */
export const modifiedOn = (a: CourseArticle, published: string = ARTICLES_PUBLISHED_ON): string => (a.updated && a.updated > published ? a.updated : published);

/** The bar for a page (SEO review of 26/12): 350 words of body, an answer block of 40 to 60, two open sources. */
export const MIN_WORDS = 350;
export const MIN_SOURCES = 2;

const countWords = (text: string): number => text.replace(/<\/?b>/g, '').split(/\s+/).filter(Boolean).length;

export const bodyWords = (a: CourseArticle): number =>
  countWords(a.body.flatMap((b) => ('p' in b ? [b.p] : 'h2' in b ? [b.h2] : 'ul' in b ? b.ul : b.table.flat())).join(' '));

export const isPublishable = (a: CourseArticle): boolean => {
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
      { p: 'ㅈ is j and ㅣ is ee. Together they make <b>지</b>, "ji". ㅅ is s and ㅜ is oo. Together they make <b>수</b>, "soo". Side by side: <b>지수</b>. That is her given name. Her full Korean name is <b>김지수</b>, and the first block is the family name, Kim.', cite: [1, 2] },
      { h2: 'Now "Jennie"' },
      { p: 'You already know ㅈ. Add ㅔ, "eh", and you get <b>제</b>. Then ㄴ and ㅣ make <b>니</b>. So <b>제니</b> is Jennie. Notice that ㅈ is written j here, just like in Jisoo, and that the official romanization writes it "Jeni". The spelling in our letters can change from one system to another, but the Hangul stays the same.', cite: [3] },
      { h2: 'The silent letter' },
      { p: 'Every block starts with a consonant, even when the syllable starts with a vowel sound. In that case the block takes ㅇ, which is silent at the start and only holds the place. The same letter at the bottom of a block is not silent: there it sounds like "ng".', cite: [1] },
      { h2: 'Why the letters are worth learning' },
      { p: 'Hangul is an alphabet. King Sejong created it in the fifteenth century, and it was officially published in 1446. Today it has 24 basic letters, 14 consonants and 10 vowels, plus combinations of them. The shapes of five basic consonants are based on the parts of the mouth and throat that make the sound. That is a small set to learn before you can read the names you already follow.', cite: [1] },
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
    updated: '2026-12-29',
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
      { p: 'The word for a younger brother or sister is 동생 (dongsaeng). When Korean speakers address someone, kinship terms are the most common form, and they often avoid the word "you". Using the given name of someone older than you is considered rude.', cite: [1, 3] },
      { h2: 'Can fans say oppa?' },
      { p: 'Female fans may. The Korea Herald describes oppa as "the term females use to affectionately call older males". It is a warm word, so think about who you are talking to before you use it with someone you do not know.', cite: [2] },
      { h2: 'Other words you may hear' },
      { p: 'The youngest member of a K-pop group is often called the maknae, a Korean word for the youngest sibling. You may also hear sunbae, used for a senior colleague or a mentor, and hubae, used for a junior.', cite: [2, 1] },
      { p: 'Another word to know is ssi, a polite ending used between people of about the same level. It goes after a full name or a first name. Putting it after a family name alone can sound rude, so fans who want to be polite should keep it with the whole name or the given name.', cite: [1] },
      { h2: 'A quick way to choose' },
      {
        ul: [
          'Are you a woman? Use oppa for an older man and unnie for an older woman.',
          'Are you a man? Use hyung for an older man and noona for an older woman.',
          'Is the person younger? Their name is the simple choice.',
          'Not close yet? Stay with the polite form of the name.',
        ],
      },
    ],
    sources: [
      { label: 'Korean honorifics (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_honorifics' },
      { label: 'The Korea Herald, 9 October 2017', url: 'https://www.koreaherald.com/article/1466467' },
      { label: 'Korean name (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_name' },
    ],
  },
  {
    slug: 'korean-words-in-kpop',
    title: '25 Korean words you\'ll hear in K-pop',
    lead: 'Short words that come back all the time.',
    tag: 'Words',
    practise: { part: 'words', lesson: 2 },
    body: [
      { p: 'You don\'t need full sentences to start. Learn these, then listen again to your favourite song.' },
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
      },
      { h2: 'Watch out for 눈' },
      { p: 'It means both eye and snow. The rest of the line tells you which one.' },
    ],
  },
  {
    slug: 'why-jisoo-is-written-jisu',
    title: 'Why is Jisoo sometimes written "Jisu"?',
    lead: 'One name, two spellings.',
    tag: 'Read',
    practise: { part: 'letters', lesson: 3 },
    description: 'Jisoo or Jisu? See why one Korean name has two spellings, how the official South Korean romanization works and why stage names differ.',
    answer: 'Korean is written in Hangul, and there is more than one way to put it in our letters. The official South Korean system writes 지수 as "Jisu". The singer herself is known as Jisoo. Both point to the same Hangul, which has only one spelling.',
    updated: '2026-12-29',
    body: [
      { p: 'Korean names are written in Hangul. When people write them in our letters, there is more than one way to do it. Writing Korean in the Latin alphabet is called romanization.' },
      { h2: 'The official way' },
      { p: 'South Korea has a standard system, the Revised Romanization of Korean. It was released in July 2000. In that system, 지수 is "Jisu" and 정국 is "Jeongguk". The full name of the singer, 김지수, comes out as "Gim Jisu".', cite: [1, 2, 3] },
      { p: 'The system is used for place names, personal names and business names. It only uses the 26 letters of the basic Latin alphabet, so anyone can type it. Road signs and station maps in South Korea were changed to follow it.', cite: [1] },
      { h2: 'The other system' },
      { p: 'George McCune and Edwin Reischauer published the McCune-Reischauer system in 1939. A variant of it is official in North Korea, North American library catalogues use another variant (ALA-LC), and South Korea used another variant from 1984 to 2000. It adds marks to some letters, such as ŏ and ŭ, and apostrophes to others. When people typed without the marks, different sounds looked the same. You can still meet its spellings.', cite: [4, 1] },
      { h2: 'The stage name' },
      { p: "A stage name does not always follow the official system. BLACKPINK's 지수 is known as \"Jisoo\". BTS's 정국 uses \"Jung Kook\". Neither is a mistake: they are chosen spellings.", cite: [2, 3] },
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
      { p: 'If you search for an artist, use the spelling they use themselves. If you want to know how to say a name, go back to the Hangul. A spelling such as "eo" or "eu" looks strange at first because it stands for one Korean vowel, not for two English ones.' },
      { p: 'That is the best reason to learn Hangul: the block 수 is always the same, whether someone writes it "su" or "soo". Once you can read it, you no longer need to guess from the English letters.' },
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
    answer: 'A Korean name usually has a family name first and a given name second, with no middle name. In 김지수, 김 (Kim) is the family name and 지수 (Jisoo) is the given name. Most family names are one syllable, and most given names are two.',
    updated: '2026-12-29',
    body: [
      { p: 'In Korean, the family name comes first. In 김지수, <b>김</b> (Kim) is the family name and <b>지수</b> (Jisoo) is the given name. There is no middle name.', cite: [1, 2] },
      { h2: 'How many syllables?' },
      { p: 'Most family names have one syllable, although a few have two, such as Namgung and Hwangbo. Given names usually have two syllables, but you will also meet names with one, three or more. So a typical full name has three blocks in Hangul: one for the family and two for the person.', cite: [1] },
      { h2: 'The most common family names' },
      { p: '김 (Kim), 이 (Lee) and 박 (Park) are the three most common. Together they were the names of 44.6% of South Koreans in the 2015 census. Historically, many people simply adopted popular, prestigious names, which is one reason a few names are so common. Fewer than 300 family names were in use in 2000.', cite: [1] },
      { p: '이 is only the sound "ee" in Korean. It has no L sound at all, even though it is usually written "Lee" in our letters. You may also see it written "Yi". The other two have their surprises as well: the official spelling of 김 is "Gim".', cite: [1, 2] },
      { h2: 'Where given names come from' },
      { p: 'Many given names are made with Chinese characters, called hanja, each with its own meaning. Some parents instead choose native Korean words, usually of two syllables. In some families, one syllable of the name is shared by everyone born in the same generation.', cite: [1] },
      { h2: 'What changes with marriage' },
      { p: 'In South Korea, both partners keep their full names when they marry. A mother and her children can therefore have different family names, because the children usually take the family name of one parent.', cite: [1] },
      { h2: 'How to address someone' },
      { p: 'Adults of similar standing can address each other by the full name followed by the polite ending ssi. Using the family name alone, even with that ending, is not appropriate.', cite: [1] },
      { h2: 'And stage names?' },
      { p: 'Artists often go by a stage name. Jisoo is known by her given name alone. When you read a list of idol names, do not expect every one to show a family name, and do not assume that the first word is the given name.', cite: [2] },
      { h2: 'Reading a full name' },
      { p: 'Take the three blocks one at a time. Say the family name, pause, then say the two blocks of the given name together. In <b>김지수</b> that gives Kim, then Jisoo. With a little practice you can tell at a glance where one part ends and the other begins, which helps when you read credits, photocards or a member list.' },
    ],
    sources: [
      { label: 'Korean name (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_name' },
      { label: 'Jisoo (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Jisoo' },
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
      { p: 'Many group names in Hangul copy the sound, not the English spelling. Say them out loud and you will hear it. This makes group names a good first reading exercise: you already know the answer, so you can check yourself.' },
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
        cite: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      },
      { h2: 'Look for the "eu"' },
      { p: 'A Korean syllable starts with at most one consonant, which may be followed only by a glide such as y or w. In 블랙핑크, the first block is b, then the vowel ㅡ, then l at the bottom.', cite: [11] },
      { h2: 'Look at the ends' },
      { p: 'Only seven consonant sounds can end a Korean syllable. Look at 아이브: the v of IVE is written in a block of its own, "beu", a b followed by the vowel ㅡ.', cite: [11] },
      { h2: 'A name with a meaning' },
      { p: '방탄소년단 does not copy the letters B, T and S. It is read "bang-tan-so-nyeon-dan", and its literal translation is "Bulletproof Boy Scouts". Learn this one as a word of its own.', cite: [9] },
      { h2: 'Sounds that change on the way' },
      { p: 'Writers choose a close Korean sound. You can see it in 르세라핌, where the last block, read "pim", stands for the "fim" of LE SSERAFIM, and in 아이브, where the v of IVE is written with a b sound.', cite: [8, 2] },
      { h2: 'How to use this list' },
      {
        ul: [
          'Cover the right column and read the Hangul aloud.',
          'Count the blocks before you speak: 있지 has two, 방탄소년단 has five.',
          'Listen for the "eu" and soften it, as you would in a quick word.',
          'Then look for the same letters in names you have not learned yet.',
        ],
      },
      { p: 'The sound column above is a guide for reading, syllable by syllable. It is not how a native speaker would link the sounds at full speed, and it is not the official spelling of any group. Each group writes its own name in our letters as it chooses, so keep that spelling when you search for them.' },
      { p: 'Start with the short ones. 있지 and 아이브 are quick to read. Then move to 에스파 and 세븐틴, where you meet two different bottom letters. Keep 블랙핑크 and 베이비몬스터 for the end, when blocks no longer feel new. Reading a name you know by heart is the easiest way to see whether a letter has stuck.' },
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
    ],
  },
  {
    slug: 'korean-for-kpop-concerts',
    title: 'Korean phrases for a K-pop concert',
    lead: 'Eight things to shout or say.',
    tag: 'Words',
    practise: { part: 'words', lesson: 6 },
    body: [
      { p: 'You\'ll hear these before, during and after the show.' },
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
      },
      { h2: 'Can I be casual with an idol?' },
      { p: 'Fans often shout 사랑해, which is casual, and nobody minds. If you talk to staff, use the polite words.' },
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
      { p: 'Korean has two sets of numbers. One is native Korean. The other, called Sino-Korean, comes almost entirely from Chinese numerals. Both are used every day, so you meet them side by side.', cite: [1] },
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
      { p: "Before a counting word, some native numbers drop their last letter or sound. One becomes han, two becomes du, three becomes se, four becomes ne, and twenty becomes seumu. That is why \"three o'clock\" starts with se and not with set. You do not need this to count to ten, but you will hear it.", cite: [1] },
      { h2: 'And after ten?' },
      { p: 'In the Sino-Korean set, you only put pieces together: 23 is 이십삼, "two ten three". The native set is used for everyday counting up to 99, and above that Sino-Korean numbers take over. The lessons here go to 99 in native Korean and to 100 in Sino-Korean.', cite: [1] },
      { h2: 'Zero' },
      { p: 'Zero comes from the Sino-Korean side. You may meet it as yeong or as gong.', cite: [1] },
      { h2: 'Counting your age' },
      { p: "With the word 살, age takes a native number. Under the traditional Korean count, a baby was one year old at birth and everyone gained a year on New Year's Day. Since 28 June 2023, South Korea has used the international count on official documents. You may still hear the older habit in conversation about idols and birth years.", cite: [1, 2] },
      { h2: 'How to learn them' },
      {
        ul: [
          'Say 하나, 둘, 셋 until you can do it without looking.',
          'Add four to ten in one set before you open the other.',
          'Practise with something real: count tracks, members or photocards with the native set.',
          'Read a date or a price aloud with the second set.',
        ],
      },
      { p: 'Do not try to learn both sets to a hundred on the same day. Ten in each set covers a lot of ground, and the bigger numbers are built from the same pieces. When you hear a number in a video, ask yourself first which set it comes from: that tells you whether someone is counting things or reading a figure.' },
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
    body: [
      { p: 'Korean changes with the person you\'re talking to. When you\'re not sure, be polite.' },
      {
        table: [
          ['Meaning', 'Polite', 'With close friends'],
          ['Hello', '안녕하세요', '안녕'],
          ['Thank you', '감사합니다', '고마워'],
          ['Sorry', '죄송합니다', '미안해'],
          ['Yes', '네', '응'],
          ['No', '아니요', '아니'],
        ],
      },
      { h2: 'A quick trick' },
      { p: 'Many polite sentences end in 요 (yo). If you hear it, the person is being polite.' },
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
    updated: '2026-12-29',
    body: [
      { p: 'A letter at the bottom of a block is called 받침 (batchim). Many letters can sit there, but you only hear seven sounds: k, n, t, l, m, p and ng.', cite: [1] },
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
      { p: 'For k, t and p, you close your mouth or tongue and do not let the air out. There is no small puff after the sound. Say "book" but do not finish the k. That is how 국 ends.', cite: [1] },
      { h2: 'Jung Kook' },
      { p: "The singer's name in Hangul is 정국, and the official romanization of his full name is Jeon Jeongguk. The first block of the given name ends in ng. The second ends in the k sound, unreleased. If you let a puff of air out after it, you add a sound that is not there.", cite: [2] },
      { h2: 'When the next sound changes it' },
      { p: 'A bottom letter can change because of what follows. Before a nasal sound such as m or n, a stop becomes nasal too. In the Korean word for "Korean language", hangukmal, the k is said as ng before the m: "hangungmal". Names and song titles can follow the same rule.', cite: [1] },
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
      { p: 'The bottom letter is easy to overdo or to drop. Take your time on it. Once the seven sounds are in your ear, names such as 정국 and 진 become easy to say, and a new block is only a matter of reading top to bottom.' },
    ],
    sources: [
      { label: 'Korean phonology (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_phonology' },
      { label: 'Jung Kook (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Jung_Kook' },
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
export const publishedArticles = (list: readonly CourseArticle[] = COURSE_ARTICLES): CourseArticle[] => list.filter(isPublishable);
