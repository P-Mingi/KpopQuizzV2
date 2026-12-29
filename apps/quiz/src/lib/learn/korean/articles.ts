// Ported as is from the validated prototype docs/chantier/pulse-proto/hangul.html (Korean reread by the owner on 26/12).
// Never add or change a Korean string here: it goes back to the owner first. Closed list: nothing comes from idols.name_hangul.
// The 12 articles. Slugs are proposed in docs/chantier/hangul/SEO-PLAN.md, not final before the kq-seo-lead read. Text may carry <b>
// (components/learn-korean/bold-text.tsx renders that tag and nothing else). English titles and sentences revised after the SEO review of 29/12;
// the Korean is the prototype's. A thin or unsourced article is data only, never a page (isPublishable).

export type ArticleBlock = { p: string } | { h2: string } | { ul: string[] } | { table: string[][] };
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
  /** The answer block under the H1, 40 to 60 words. */
  answer?: string;
  /** The day of the last material change (YYYY-MM-DD): the byline, the JSON-LD and the sitemap say it. */
  updated?: string | undefined;
}

/** The bar for a page (SEO review of 26/12): 350 words of body, an answer block of 40 to 60, two open sources. */
export const MIN_WORDS = 350;
export const MIN_SOURCES = 2;

const countWords = (text: string): number => text.replace(/<\/?b>/g, '').split(/\s+/).filter(Boolean).length;

export const bodyWords = (a: CourseArticle): number =>
  countWords(a.body.flatMap((b) => ('p' in b ? [b.p] : 'h2' in b ? [b.h2] : 'ul' in b ? b.ul : b.table.flat())).join(' '));

export const isPublishable = (a: CourseArticle): boolean => {
  const answer = countWords(a.answer ?? '');
  return (a.sources?.length ?? 0) >= MIN_SOURCES && bodyWords(a) >= MIN_WORDS && answer >= 40 && answer <= 60 && a.updated !== undefined;
};

export const COURSE_ARTICLES: readonly CourseArticle[] = [
  {
    slug: 'how-to-read-idol-names-in-hangul',
    title: 'How to read idol names in Hangul',
    lead: 'Start here with two names.',
    tag: 'Read',
    practise: { part: 'letters', lesson: 0 },
    body: [
      { p: 'Hangul letters are grouped in blocks. One block is one syllable. Once you see that, names get much easier.' },
      { h2: 'Let\'s read "Jisoo"' },
      { p: 'ㅈ is j and ㅣ is ee. Together they make <b>지</b>, "ji". ㅅ is s and ㅜ is oo. Together they make <b>수</b>, "soo". Side by side: <b>지수</b>.' },
      { h2: 'Now "Jennie"' },
      { p: 'You already know ㅈ. Add ㅔ, "eh", and you get <b>제</b>. Then ㄴ and ㅣ make <b>니</b>. So <b>제니</b> is Jennie.' },
      { h2: 'Three tips' },
      {
        ul: [
          'Read left to right, then down.',
          'Every block starts with a consonant. If there\'s no sound, you\'ll see a silent ㅇ.',
          'A letter at the bottom comes last. <b>진</b> is j, ee, n: Jin.',
        ],
      },
    ],
  },
  {
    slug: 'oppa-hyung-noona-unnie',
    title: 'Oppa, hyung, noona, unnie: who says what?',
    lead: 'It depends on who is talking.',
    tag: 'Words',
    practise: { part: 'words', lesson: 5 },
    body: [
      { p: 'These words mean older brother or older sister. Which one you use depends on you, not only on the other person.' },
      { table: [['You are', 'Older man', 'Older woman'], ['A woman', '오빠 (oppa)', '언니 (unnie)'], ['A man', '형 (hyung)', '누나 (noona)']] },
      { h2: 'Are they only for family?' },
      { p: 'No. People also use them with close friends who are older. That\'s why idols call each other hyung or unnie.' },
      { h2: 'What about younger people?' },
      { p: 'The word is 동생 (dongsaeng). You don\'t usually call someone that to their face. You just use their name.' },
      { h2: 'Can fans say oppa?' },
      { p: 'Many do. In daily life, wait until you know someone well.' },
    ],
    sources: [
      { label: 'Korean honorifics (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_honorifics' },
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
    body: [
      { p: 'Korean names are written in Hangul. When people write them in our letters, there\'s more than one way to do it.' },
      { h2: 'The official way' },
      { p: 'South Korea has a standard system. In that system, 지수 is "Jisu" and 정국 is "Jeongguk".' },
      { h2: 'The stage name' },
      { p: 'Artists can choose their own spelling. BLACKPINK\'s 지수 uses "Jisoo". BTS\'s 정국 uses "Jung Kook".' },
      { h2: 'Letters that cause trouble' },
      {
        table: [
          ['Hangul', 'Official', 'You may also see'],
          ['ㅜ', 'u', 'oo'],
          ['ㅓ', 'eo', 'u, uh'],
          ['ㅕ', 'yeo', 'you, yu'],
          ['ㅡ', 'eu', 'u'],
          ['ㅈ', 'j', 'j, ch'],
        ],
      },
      { p: 'That\'s the best reason to learn Hangul: in Korean, there\'s only one spelling.' },
    ],
    sources: [
      { label: 'Revised Romanization of Korean (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Revised_Romanization_of_Korean' },
      { label: 'Jisoo (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Jisoo' },
      { label: 'Jungkook (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Jungkook' },
    ],
  },
  {
    slug: 'how-korean-names-work',
    title: 'How Korean names work',
    lead: 'Family name first.',
    tag: 'Culture',
    practise: { part: 'letters', lesson: 7 },
    body: [
      { p: 'In Korean, the family name comes first. In 김지수, <b>김</b> (Kim) is the family name and <b>지수</b> (Jisoo) is the given name.' },
      { h2: 'How many syllables?' },
      { p: 'Most full names have three blocks: one for the family and two for the person. Some have two or four.' },
      { h2: 'The most common family names' },
      { p: '김 (Kim), 이 (Lee) and 박 (Park) are the top three. 이 is only the sound "ee" in Korean. The L in Lee is a habit from English.' },
      { h2: 'And stage names?' },
      { p: 'Many idols use only their given name, like Jimin. Others pick a new one, like Karina or Winter.' },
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
    body: [
      { p: 'Most group names in Hangul copy the sound, not the English spelling. Say them out loud and you\'ll hear it.' },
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
      },
      { h2: 'Why all the "eu"?' },
      { p: 'Korean doesn\'t put two consonants together at the start of a syllable. So a small ㅡ slips in between.' },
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
    body: [
      { p: 'Korean has two sets of numbers. Start with the first one: you\'ll hear 하나, 둘, 셋 before photos and when a group counts in.' },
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
      },
      { h2: 'When do I use which?' },
      { p: 'The first set is for counting things and for age. The second is for dates, prices and phone numbers.' },
      { h2: 'And after ten?' },
      { p: 'In the second set, you only put pieces together: 23 is 이십삼, "two ten three". The lessons here go to 99 in native Korean and to 100 in Sino-Korean.' },
    ],
    sources: [
      { label: 'Korean numerals (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_numerals' },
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
    title: 'Batchim: why Jungkook ends with a hard stop',
    lead: 'The seven bottom sounds.',
    tag: 'Read',
    practise: { part: 'letters', lesson: 14 },
    body: [
      { p: 'A letter at the bottom of a block is called 받침 (batchim). Many letters can sit there, but you only hear seven sounds.' },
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
      },
      { h2: 'Why does it stop?' },
      { p: 'For k, t and p, you close your mouth or tongue and don\'t let the air out. Say "book" but don\'t finish the k. That\'s 국.' },
    ],
    sources: [
      { label: 'Korean phonology (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Korean_phonology' },
      { label: 'Jungkook (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Jungkook' },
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
