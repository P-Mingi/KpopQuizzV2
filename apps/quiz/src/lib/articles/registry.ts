import { erasSummary } from '@/lib/generations/generations';

import type { ArticleMeta } from './types';

export const ARTICLES: ArticleMeta[] = [
  {
    slug: 'who-is-cortis',
    // SEO-2B, A1-09 (rulebook 2.5): the official stylization CORTIS (lib/seo/official-name.ts), every fact of the body linked to its source,
    // the debut question answered in its first sentence; the description opens with the primary phrase of the title and the TARGETS row "who is
    // cortis" (rulebook 2.1, check S2B-G5). The fandom name is a load-bearing fact that needs two agreeing sources, one official or Wikidata
    // (rulebook 5.4): among the allowed sources only Wikipedia gives it (citing Topstarnews, a lead), Wikidata has no fandom claim on the item,
    // the Weverse notice and the official site could not confirm it (check S2B-ADV-05). So no title, description, FAQ or body sentence states
    // it: the body says the group announced a fandom name on Weverse, and the title promises the name meaning instead, which the body answers.
    title: 'Who Is CORTIS? Members, Debut and Name Meaning',
    description:
      'Who is CORTIS? Meet the five members, the August 2025 debut under BigHit Music, what the name CORTIS means and where to take a CORTIS quiz.',
    category: 'guide',
    publishedAt: '2026-09-21',
    updatedAt: '2026-11-28',
    coverAlt: 'The five members of the rookie K-pop group CORTIS',
    tags: ['CORTIS', 'rookies', 'new groups'],
    relatedLinks: [
      { label: 'CORTIS quiz', href: '/cortis-quiz' },
      { label: 'K-pop blind test', href: '/blindtest' },
      { label: 'The 2026 blind test', href: '/articles/kpop-blind-test-2026' },
    ],
    faq: [
      {
        question: 'Who is CORTIS?',
        answer:
          "CORTIS is a five-member boy band formed by BigHit Music, the label of BTS and TOMORROW X TOGETHER. They debuted on August 18, 2025 with the single 'What You Want'. The members are James, Juhoon, Martin, Seonghyeon and Keonho.",
      },
      {
        question: 'How many members does CORTIS have?',
        answer:
          'CORTIS has five members: James, Juhoon, Martin, Seonghyeon and Keonho.',
      },
      {
        question: 'When did CORTIS debut?',
        answer:
          "CORTIS debuted on August 18, 2025 under BigHit Music with the single 'What You Want'.",
      },
      {
        question: 'What does the name CORTIS mean?',
        answer:
          "The name CORTIS is made of letters taken from the phrase 'Color Outside the Lines'. According to the group's agency, it stands for thinking freely, beyond the norms and expectations set by society.",
      },
    ],
  },
  {
    slug: 'kpop-blind-test-2026',
    title: 'K-pop Blind Test 2026: This Year\'s Biggest Songs',
    description:
      'The 2026 K-pop blind test, explained: which groups you will hear, how the 10-second guessing game works, and how to name a song in the first two seconds.',
    category: 'guide',
    publishedAt: '2026-09-21',
    updatedAt: '2026-09-21',
    coverAlt: 'Soundwave and play button representing the 2026 K-pop blind test',
    tags: ['blind test', '2026', 'guessing game'],
    relatedLinks: [
      { label: 'Play the K-pop blind test', href: '/blindtest' },
      { label: 'CORTIS quiz', href: '/cortis-quiz' },
      { label: 'How to recognize any song', href: '/articles/kpop-blind-test-guide' },
    ],
    faq: [
      {
        question: 'What is a K-pop blind test?',
        answer:
          'A K-pop blind test is a listening game: you hear a short audio clip, usually around ten seconds, of a K-pop song with no title or video, then pick the right song or artist from four choices before the timer ends. It tests song recognition rather than trivia.',
      },
      {
        question: 'What makes a 2026 blind test different?',
        answer:
          'A 2026 blind test leans on the groups charting this year, so the pool weights toward current comebacks and breakout rookies like CORTIS, ILLIT and BABYMONSTER alongside the all-time hits from BTS, BLACKPINK, aespa and other established groups. The questions shift with the year even when the game stays the same.',
      },
      {
        question: 'Is the K-pop blind test free to play?',
        answer:
          'Yes. The KpopQuiz.org blind test is free and needs no account. You can start a round instantly and play the full mixed mode, a single generation, or one group at a time.',
      },
      {
        question: 'Can I play the blind test for just one group?',
        answer:
          'Yes. Any group with enough songs in the catalog has its own blind test playlist, so you can practise a single group like BTS, BLACKPINK or Stray Kids before attempting the mixed all-K-pop round.',
      },
    ],
  },
  {
    slug: 'best-kpop-quiz-sites-2026',
    // SEO Mission 1 (owner, 2026-10-14): we run kpopquiz.org, so the page says so first,
    // compares on criteria without ranking us first, and lists only sites checked live.
    title: 'K-pop Quiz Sites in 2026: A Fair Comparison',
    description:
      'We run kpopquiz.org, so we say so: a plain comparison of free K-pop quiz sites in 2026, checked live, with what you can play, who writes it and what it costs.',
    category: 'listicle',
    publishedAt: '2026-06-21',
    updatedAt: '2026-10-14',
    coverAlt: 'Table comparing free K-pop quiz sites',
    tags: ['quiz sites', 'comparison', 'free quizzes'],
    relatedLinks: [
      { label: 'Browse all quizzes', href: '/quizzes' },
      { label: 'Try a blind test', href: '/blindtest' },
      { label: 'Play K-pop quizzes', href: '/quizzes' },
    ],
    faq: [
      {
        question: 'Which free K-pop quiz sites are there in 2026?',
        answer:
          'Three free options we checked live on 14 October 2026: kpopquiz.org (fan-made K-pop quizzes, a blind test and games; we run it), Sporcle (a general quiz site with a K-pop tag) and Soompi (quizzes published as articles).',
      },
      {
        question: 'Are K-pop quiz sites free to use?',
        answer:
          'All three are free to play. Sporcle shows ads; kpopquiz.org and Soompi do not charge for their quizzes.',
      },
      {
        question: 'How many quizzes does kpopquiz.org have?',
        answer:
          'kpopquiz.org has {quizzes} published quizzes covering {groups} groups, plus a blind test of {songs} songs.',
      },
      {
        question: 'Can I create my own K-pop quiz?',
        answer:
          'Yes on kpopquiz.org, with a free account, and on Sporcle. Soompi quizzes are written by Soompi.',
      },
    ],
  },
  {
    slug: 'kpop-generations-explained',
    // SEO Mission 2, part C (owner, 2026-10-15): the generations hub, same URL. The asked-for
    // "K-pop Generations Explained: 1st to 5th Gen Timeline" is 63 characters with the
    // " | KpopQuiz" suffix (rulebook 2.2: 60 at most), so "1st to 5th" became "1st-5th".
    // The FAQ moved into the body as question headings, generated from
    // lib/generations/group-generations.json like every other generation claim on the site.
    // SEO-2B, A4-10 and A1-03 (owner's decision of 2026-11-27): searchers ask when each generation started ("when did 5th gen kpop start" 405
    // impressions, "kpop generations timeline" 145, "kpop generations years" 138; 14,633 impressions at 0.36% CTR), so the title promises the dates
    // (A4-10's wording, 60 with the suffix; A1-03's "Years, 1st to 5th Gen" says the same with a weaker match for the question queries) and the
    // description opens with the primary phrase (A1-03, rulebook 2.1). The H1 is the same field. The body does not change: updatedAt stays (3.5).
    title: 'K-pop Generations Timeline: When Each Gen Started',
    description:
      'K-pop generations timeline: when each gen started, from 1st to 5th gen, why the lines are debated, and the generation of every group we cover, with sources.',
    category: 'guide',
    publishedAt: '2026-06-21',
    updatedAt: '2026-10-15',
    coverAlt: 'Timeline of the K-pop generations from 1st to 5th gen',
    tags: ['generations', 'history', 'timeline'],
    relatedLinks: [
      { label: 'K-pop blind test', href: '/blindtest' },
      { label: 'K-pop eras timeline', href: '/articles/kpop-eras-timeline' },
      { label: 'All K-pop groups', href: '/groups' },
    ],
    faq: [],
  },
  {
    slug: 'bts-vs-blackpink-quiz',
    title: 'BTS vs BLACKPINK: Which Fandom Knows More?',
    description:
      'A data-driven comparison of BTS and BLACKPINK quizzes: average scores, hardest questions, and fandom knowledge depth. Find out which fandom truly knows more.',
    category: 'comparison',
    publishedAt: '2026-06-21',
    updatedAt: '2026-06-21',
    coverAlt: 'BTS and BLACKPINK logos side by side for quiz comparison',
    tags: ['BTS', 'BLACKPINK', 'comparison'],
    relatedLinks: [
      { label: 'BTS quiz', href: '/bts-quiz' },
      { label: 'BLACKPINK quiz', href: '/blackpink-quiz' },
      { label: 'K-pop blind test', href: '/blindtest' },
    ],
    faq: [
      {
        question: 'Are BTS quizzes harder than BLACKPINK quizzes?',
        answer:
          'Generally yes. BTS has a larger discography (200+ songs vs 30+ songs), more members (7 vs 4), and deeper lore (BTS Universe), which gives quiz creators more material for difficult questions. BLACKPINK quizzes are typically easier on average but can be very challenging when covering solo projects and specific dates.',
      },
      {
        question: 'Which K-pop fandom scores higher on quizzes?',
        answer:
          'BLACKPINK fans (BLINKs) tend to score higher on percentage-based metrics because the quiz content is more focused. BTS fans (ARMY) face harder questions on average due to the breadth of material. Both fandoms show deep knowledge of their respective groups.',
      },
      {
        question: 'Where can I take a BTS vs BLACKPINK quiz?',
        answer:
          "KpopQuiz.org offers dedicated quizzes for both BTS and BLACKPINK, plus a K-pop blind test where you can test your knowledge of both groups' songs. You can also compare your scores on the leaderboard.",
      },
    ],
  },
  {
    slug: 'kpop-blind-test-guide',
    title: 'K-pop Blind Test: Name Any Song in 10 Seconds',
    description:
      'Learn how to play K-pop blind tests, improve your song recognition skills, and discover the best blind test platforms. 7 tips from top scorers.',
    category: 'guide',
    publishedAt: '2026-06-21',
    updatedAt: '2026-06-21',
    coverAlt: 'Headphones and music waveform representing a K-pop blind test',
    tags: ['blind test', 'guide', 'tips'],
    relatedLinks: [
      { label: 'Play the blind test', href: '/blindtest' },
      { label: 'K-pop blind test 2026', href: '/articles/kpop-blind-test-2026' },
      { label: 'Browse quizzes', href: '/quizzes' },
    ],
    faq: [
      {
        question: 'What is a K-pop blind test?',
        answer:
          'A K-pop blind test is a music recognition game where you listen to a short audio clip (usually 10 seconds) of a K-pop song and try to identify the song title, artist, or both. Unlike multiple-choice quizzes, blind tests rely purely on your listening ability and memory.',
      },
      {
        question: 'How can I get better at K-pop blind tests?',
        answer:
          'The best ways to improve are: learn song intros (the first 3 seconds are often the most distinctive), study vocal tones of main vocalists, learn production styles by era, practice with group-specific modes before trying the all-K-pop mix, and listen to B-sides and album tracks, not just title tracks.',
      },
      {
        question: 'Where can I play a free K-pop blind test?',
        answer:
          'KpopQuiz.org offers a free K-pop blind test with {songs} songs across {songGroups} groups. You can play by group, by generation, or in a mixed all-K-pop mode. No account required to start playing.',
      },
      {
        question: 'How many songs are in the KpopQuiz blind test?',
        answer:
          'The KpopQuiz.org blind test library includes {songs} songs spanning {songGroups} K-pop groups across all five generations. New songs are added regularly as groups release new music.',
      },
    ],
  },
  {
    slug: 'hardest-kpop-quizzes',
    title: 'The 10 Hardest K-pop Quizzes Online, Ranked',
    description:
      'The hardest K-pop quizzes ranked by average score and completion rate. From NCT member matching to all-K-pop B-side blind tests. How many can you beat?',
    category: 'listicle',
    publishedAt: '2026-06-21',
    updatedAt: '2026-06-21',
    coverAlt: 'Ranking list of the hardest K-pop quizzes with difficulty stars',
    tags: ['hard quizzes', 'ranking', 'challenge'],
    relatedLinks: [
      { label: 'Hard quizzes', href: '/hard-kpop-quizzes' },
      { label: 'K-pop blind test', href: '/blindtest' },
      { label: 'K-pop member quizzes', href: '/quizzes' },
      { label: 'Guess the song (Blind Test)', href: '/blindtest' },
    ],
    faq: [
      {
        question: 'What is the hardest K-pop quiz?',
        answer:
          'The hardest K-pop quiz is the "Name All Members" challenge for every active K-pop group, where you type every member\'s name from memory against a 60-second timer. No one has completed the full run with a perfect score. The B-sides-only blind test is a close second, with average scores below 40%.',
      },
      {
        question: 'Are there hard K-pop quizzes for beginners?',
        answer:
          'If you are newer to K-pop, start with group-specific quizzes for your favorite group on "medium" difficulty. The hardest quizzes on this list are designed for fans with years of deep K-pop knowledge. KpopQuiz.org also has easy and beginner-friendly quiz categories.',
      },
      {
        question: 'Where can I find difficult K-pop quizzes?',
        answer:
          'KpopQuiz.org has a dedicated hard quizzes section at /hard-kpop-quizzes with quizzes filtered by difficulty. You can also try the B-sides-only blind test or the Name All Members game for the hardest challenges available.',
      },
    ],
  },
  {
    slug: 'kpop-quiz-statistics',
    title: 'K-pop Quiz Statistics: How Fans Actually Score',
    description:
      'Live first-party K-pop quiz data from kpopquiz.org: how many quizzes and plays exist, which groups get played most, and the hardest and easiest quizzes by real average score.',
    category: 'data',
    publishedAt: '2026-07-23',
    updatedAt: '2026-08-10',
    coverAlt: 'K-pop quiz statistics dashboard showing plays across K-pop groups',
    tags: ['statistics', 'data', 'kpop quiz'],
    relatedLinks: [
      { label: 'See the live stats', href: '/stats' },
      { label: 'Browse all quizzes', href: '/quizzes' },
      { label: 'Community leaderboard', href: '/leaderboard' },
    ],
    faq: [
      {
        question: 'How many K-pop quizzes are on kpopquiz.org?',
        answer:
          'The article shows the current counts read straight from the database: published quizzes, total recorded plays, groups in the catalogue and active songs. The figures refresh regularly rather than being fixed to a date, so they stay accurate as the library grows.',
      },
      {
        question: 'What is the hardest K-pop quiz by average score?',
        answer:
          'The article ranks the hardest and easiest quizzes by their real average score, counting only quizzes with at least 30 completions so the average is trustworthy. Average score is normalised by question count, so it reflects real performance rather than a difficulty label.',
      },
      {
        question: 'Do fans score higher on girl-group or boy-group quizzes?',
        answer:
          'The gap is small and it says more about who is playing than about which groups are harder. The girl-group versus boy-group article computes the current split from live quiz data, with the caveat that a few percentage points across a modest sample is a weak signal.',
      },
      {
        question: 'Where can I see live K-pop quiz statistics?',
        answer:
          'The stats page at kpopquiz.org/stats carries the fuller live picture, including the current hardest and easiest quizzes and the week\'s most-played fandom. It is free to cite with a link.',
      },
    ],
  },
  {
    slug: 'most-played-kpop-quizzes',
    title: 'The Most-Played K-pop Quizzes This Month',
    description:
      'The most-played K-pop quizzes on kpopquiz.org over the trailing 30 days, ranked live by real play counts. The chart moves week to week as fandoms rally around new quizzes.',
    category: 'data',
    publishedAt: '2026-07-23',
    updatedAt: '2026-08-10',
    coverAlt: 'Ranked list of the most-played K-pop quizzes this month',
    tags: ['most played', 'popular quizzes', 'data'],
    relatedLinks: [
      { label: 'Browse all quizzes', href: '/quizzes' },
      { label: 'Stray Kids quizzes', href: '/stray-kids-quiz' },
      { label: 'Live stats', href: '/stats' },
    ],
    faq: [
      {
        question: 'What is the most-played K-pop quiz right now?',
        answer:
          'The article lists the current top ten, counted live from real plays over the trailing 30 days. The ranking shifts week to week, so the leader when you read it may not be the leader a fortnight later.',
      },
      {
        question: 'How is the most-played list calculated?',
        answer:
          'It counts completed plays recorded over the trailing 30 days for quizzes that are currently published. Activity spreads across hundreds of quizzes a month, so a top-ten spot is genuinely competitive.',
      },
      {
        question: 'How often does the list change?',
        answer:
          'Continuously, because the window always covers the last 30 days relative to when the page refreshed. Fandoms rally around new quizzes, so the order moves week to week.',
      },
      {
        question: 'Where can I play the most popular K-pop quizzes?',
        answer:
          'Each group\'s quiz hub lists that group\'s most popular quizzes first. Start with the fandoms leading the chart, such as Stray Kids and BTS.',
      },
    ],
  },
  {
    slug: 'girl-groups-vs-boy-groups-kpop-quiz',
    title: 'Girl Groups vs Boy Groups: Who Scores Higher?',
    description:
      'Do fans score higher on girl-group or boy-group K-pop quizzes? A live comparison from kpopquiz.org, plus what actually drives the gap: audience concentration and catalogue depth, not difficulty.',
    category: 'comparison',
    publishedAt: '2026-07-23',
    updatedAt: '2026-08-10',
    coverAlt: 'Comparison chart of girl-group versus boy-group K-pop quiz scores',
    tags: ['girl groups', 'boy groups', 'comparison'],
    relatedLinks: [
      { label: 'Girl group vs boy group quizzes', href: '/quizzes' },
      // W4 rescue: TWICE (a top girl group) had ZERO article inbound links; this
      // article about girl groups is its natural exact-anchor home. Replaces a
      // redundant duplicate /quizzes link.
      { label: 'TWICE quiz', href: '/twice-quiz' },
      { label: 'BLACKPINK quiz', href: '/blackpink-quiz' },
      { label: 'Community leaderboard', href: '/leaderboard' },
      { label: 'Live stats', href: '/stats' },
    ],
    faq: [
      {
        question: 'Do fans score higher on girl-group or boy-group K-pop quizzes?',
        answer:
          'The article computes the current split live from quizzes with enough completions to be meaningful. The difference is typically a few percentage points, which is a real pattern but a small one.',
      },
      {
        question: 'Why does one side score higher?',
        answer:
          'A higher average usually reflects a more concentrated, committed audience rather than easier questions. Catalogue depth matters too: a group with fifteen years of releases gives quiz writers more obscure material to ask about.',
      },
      {
        question: 'How many quizzes are behind each average?',
        answer:
          'The article shows the live count of quizzes and completions behind each side, so you can judge the sample yourself. If either side is too sparse to be honest, the comparison is withheld rather than published with invented precision.',
      },
      {
        question: 'How is group type determined in this comparison?',
        answer:
          'Each group\'s type is derived from the gender tags on its catalogued songs. Mixed and general K-pop quizzes are excluded, since they belong to neither side.',
      },
    ],
  },
  {
    slug: 'hardest-kpop-groups-to-memorize',
    title: 'Hardest K-pop Groups to Memorize, by Member Count',
    description:
      'Which K-pop groups are hardest to fully memorise? Live roster sizes from the group catalogues on kpopquiz.org, plus why large lineups are hard to recall and how to learn them in units.',
    category: 'data',
    publishedAt: '2026-07-23',
    updatedAt: '2026-08-10',
    coverAlt: 'K-pop groups ranked by member count from largest to smallest',
    tags: ['member count', 'name all members', 'data'],
    relatedLinks: [
      { label: 'Play the K-pop Blind Test', href: '/blindtest' },
      { label: 'Browse all K-pop groups', href: '/groups' },
      { label: 'SEVENTEEN quizzes', href: '/seventeen-quiz' },
      { label: 'Browse all quizzes', href: '/quizzes' },
    ],
    faq: [
      {
        question: 'Which K-pop group has the most members?',
        answer:
          'The article ranks groups by their live active-member counts, read from the group rosters catalogued on kpopquiz.org. SEVENTEEN currently leads, with several groups close behind, and the counts update as rosters change.',
      },
      {
        question: 'Why is SEVENTEEN so hard to memorize?',
        answer:
          'Thirteen members is a real memory challenge, and SEVENTEEN splits into three official units, so fans track names, positions and unit assignments at once.',
      },
      {
        question: 'How many members do 4th-generation groups usually have?',
        answer:
          'Most 4th-generation groups on the platform sit in the five to eight member range, which is right at the edge of what most people can recall in one go. The article\'s table shows the current counts and generations side by side.',
      },
      {
        question: 'How can I test my K-pop roster memory?',
        answer:
          'The Name All Members game gives you a countdown and asks you to type every member before time runs out. Start with a mid-size group to calibrate, then work up to the largest rosters.',
      },
    ],
  },
  {
    slug: 'stray-kids-vs-ateez',
    title: 'Stray Kids vs ATEEZ: 4th-Gen Boy Group Showdown',
    description:
      'Stray Kids vs ATEEZ compared: both 4th-generation, both eight members, both self-producing. A member, sound, and blind-test comparison to decide which K-pop quiz to take.',
    category: 'comparison',
    publishedAt: '2026-07-23',
    updatedAt: '2026-07-23',
    coverAlt: 'Stray Kids and ATEEZ compared side by side',
    tags: ['stray kids', 'ateez', 'comparison'],
    relatedLinks: [
      { label: 'Stray Kids quizzes', href: '/stray-kids-quiz' },
      { label: 'ATEEZ quizzes', href: '/ateez-quiz' },
      { label: 'Try the blind test', href: '/blindtest' },
    ],
    faq: [
      {
        question: 'Are Stray Kids and ATEEZ the same generation?',
        answer:
          'Yes. Both Stray Kids and ATEEZ are 4th-generation K-pop boy groups, and both have eight members. They are frequently compared because they debuted close together and both self-produce much of their music.',
      },
      {
        question: 'Which group is harder to quiz on, Stray Kids or ATEEZ?',
        answer:
          'It depends on the skill. Stray Kids quizzes stress music recognition and catalog breadth thanks to their genre-shifting production. ATEEZ quizzes lean on concept and timeline knowledge because of their long-running story eras.',
      },
      {
        question: 'How many blind test songs do Stray Kids and ATEEZ have?',
        answer:
          'On kpopquiz.org each group has 18 curated songs in the blind test, so they are evenly matched on catalog size. The difficulty difference comes from texture, not volume.',
      },
    ],
  },
  {
    slug: 'aespa-vs-newjeans-quiz',
    title: 'aespa vs NewJeans: 4th-Gen Girl Group Face-Off',
    description:
      'aespa vs NewJeans compared: two defining 4th-generation girl groups with opposite sounds. Members, style, and blind-test difficulty to help you pick your K-pop quiz.',
    category: 'comparison',
    publishedAt: '2026-07-23',
    updatedAt: '2026-07-23',
    coverAlt: 'aespa and NewJeans compared side by side',
    tags: ['aespa', 'newjeans', 'comparison'],
    relatedLinks: [
      { label: 'aespa quizzes', href: '/aespa-quiz' },
      { label: 'NewJeans quizzes', href: '/newjeans-quiz' },
      { label: 'Try the blind test', href: '/blindtest' },
    ],
    faq: [
      {
        question: 'Are aespa and NewJeans the same generation?',
        answer:
          'Yes. Both aespa and NewJeans are 4th-generation K-pop girl groups. aespa has four members and NewJeans has five, and the two are often compared as leaders of the current girl-group wave.',
      },
      {
        question: 'Which group is easier to quiz on, aespa or NewJeans?',
        answer:
          'NewJeans is usually the easier entry point. Their cohesive, instantly recognizable sound makes songs easy to place. aespa cover more sonic ground across eras, which raises their blind-test difficulty.',
      },
      {
        question: 'How many members do aespa and NewJeans have?',
        answer:
          'aespa has four members and NewJeans has five. Both are compact lineups compared with larger groups, which makes their member quizzes quicker to clear.',
      },
    ],
  },
  {
    slug: 'kpop-blind-test-by-group-ranked',
    title: 'K-pop Blind Test by Group, Ranked by Difficulty',
    description:
      'A practical difficulty ranking of the K-pop blind test group playlists on kpopquiz.org, and what actually decides difficulty: how recognisable a catalogue is in the first few seconds.',
    category: 'listicle',
    publishedAt: '2026-07-23',
    updatedAt: '2026-08-10',
    coverAlt: 'K-pop blind test group playlists ranked from easiest to hardest',
    tags: ['blind test', 'by group', 'difficulty'],
    relatedLinks: [
      { label: 'Play the blind test', href: '/blindtest' },
      { label: 'BLACKPINK quizzes', href: '/blackpink-quiz' },
      { label: 'Browse all quizzes', href: '/quizzes' },
    ],
    faq: [
      {
        question: 'Which K-pop group is easiest to guess in a blind test?',
        answer:
          'Groups with the most recognizable, hook-driven title tracks are easiest: BLACKPINK, NewJeans, TWICE and BTS. Their biggest songs are identifiable within the first few seconds of a clip.',
      },
      {
        question: 'Which K-pop group is hardest to guess in a blind test?',
        answer:
          'Groups with dense catalogs or a cinematic, similar-sounding house style are hardest, including ATEEZ, SEVENTEEN and Red Velvet. Their B-sides blur together without deep fandom knowledge.',
      },
      {
        question: 'How many songs are in each group blind test?',
        answer:
          'Playlist length varies by group, because the catalogue is built out over time and some groups have more catalogued tracks than others. Difficulty is about how recognisable the songs are, not how many there are.',
      },
    ],
  },
  {
    slug: 'guess-the-kpop-idol-guide',
    title: 'Guess the K-pop Idol: The Visual Quiz Guide',
    description:
      'How the guess-the-K-pop-idol image quiz works and how to get better at it. Recognize idols, groups and eras from a single photo, and train your eye past the styling.',
    category: 'guide',
    publishedAt: '2026-07-23',
    updatedAt: '2026-08-10',
    coverAlt: 'A guess-the-K-pop-idol photo quiz with multiple choice answers',
    tags: ['guess the idol', 'image quiz', 'guide'],
    relatedLinks: [
      { label: 'Play guess the idol', href: '/guess-the-kpop-idol' },
      { label: 'Browse image quizzes', href: '/quizzes' },
      { label: 'Try the blind test', href: '/blindtest' },
    ],
    faq: [
      {
        question: 'How does a guess-the-K-pop-idol quiz work?',
        answer:
          'Each question shows a photo and four possible answers, and you pick who it is. Some quizzes test individual idols, others test which group a member belongs to, and the hardest use pre-debut or throwback photos.',
      },
      {
        question: 'Why is guessing K-pop idols so hard?',
        answer:
          'K-pop idols change their hair, styling and makeup dramatically between eras, so the same person can look very different from one comeback to the next. Group members also share styling during a concept.',
      },
      {
        question: 'How can I get better at visual K-pop quizzes?',
        answer:
          'Start with groups you already follow, learn each member alongside their most distinctive era, and anchor on facial features rather than hair color. Repetition turns lucky guesses into instant recognition.',
      },
    ],
  },
  {
    slug: 'best-kpop-quizzes-for-beginners',
    title: 'The Best K-pop Quizzes for Beginners',
    description:
      'The best K-pop quizzes for beginners: start with one group you like on easy difficulty, learn members and title tracks first, then work up. A simple, encouraging path into K-pop quizzes.',
    category: 'listicle',
    publishedAt: '2026-07-23',
    updatedAt: '2026-08-10',
    coverAlt: 'Beginner-friendly K-pop quizzes for new fans',
    tags: ['beginner', 'easy quizzes', 'guide'],
    relatedLinks: [
      { label: 'Browse easy quizzes', href: '/easy-kpop-quizzes' },
      { label: 'Try the blind test', href: '/blindtest' },
      { label: 'Browse all quizzes', href: '/quizzes' },
    ],
    faq: [
      {
        question: 'What is the best K-pop quiz for a total beginner?',
        answer:
          'Start with a single group you already enjoy rather than a general K-pop quiz. Single-group quizzes keep the answer pool small and familiar. The easy quizzes section collects the most approachable options in one place.',
      },
      {
        question: 'How should a beginner get better at K-pop quizzes?',
        answer:
          'Move in three steps: learn a group\'s members with a member or image quiz, take a title-tracks quiz, then try the group blind test. Only after that attempt hard, B-side-heavy quizzes or the all-groups mix.',
      },
      {
        question: 'Which K-pop quizzes should beginners avoid at first?',
        answer:
          'Skip the hardest quizzes early. B-side deep dives, timeline challenges and the all-groups blind test are built for fans with years of knowledge. There is no penalty for starting easy and working up.',
      },
    ],
  },
  {
    slug: 'kpop-eras-timeline',
    // SEO Mission 2, part C (owner, 2026-10-15): this page owns "when did you become a fan",
    // not the generations cluster (TARGETS.md: /articles/kpop-generations-explained). Its title
    // never said "generations timeline"; the description stops promising the generation
    // timeline, the body links the hub with that anchor, and the year ranges come from the
    // same file as the hub (lib/generations/group-generations.json).
    title: 'K-pop Eras Timeline: When Did You Become a Fan?',
    description:
      'Find the K-pop era you started in: approximate years and era markers from the first idols to the newest wave, plus a blind test to check where you really began.',
    category: 'guide',
    publishedAt: '2026-07-23',
    updatedAt: '2026-10-15',
    coverAlt: 'Timeline of the K-pop eras from 1996 to today',
    tags: ['generations', 'eras', 'timeline'],
    relatedLinks: [
      { label: 'Play by generation', href: '/blindtest' },
      { label: 'Browse K-pop quizzes', href: '/quizzes' },
      { label: 'K-pop generations timeline', href: '/articles/kpop-generations-explained' },
    ],
    faq: [
      {
        question: 'How many K-pop generations are there?',
        answer:
          `Four K-pop generations are widely recognized. The approximate ranges are ${erasSummary()}. Groups that debuted from 2023 are often called 5th generation, a label that is not official. The edges are debated.`,
      },
      {
        question: 'How do I know which K-pop generation I started in?',
        answer:
          'Think about the first group whose comeback you followed in real time, not one you discovered later. That group\'s generation is your entry point, and it is often a generation older or newer than fans assume.',
      },
      {
        question: 'How can I test my K-pop era knowledge?',
        answer:
          'The blind test lets you filter by generation, so you can play only your era or challenge yourself on the others. The generations guide covers how each era is defined in more depth.',
      },
    ],
  },
  {
    slug: 'newjeans-fan-guide',
    title: 'How Well Do You Know NewJeans? A Full Fan Guide',
    description:
      'A NewJeans fan guide: the five members (Minji, Hanni, Danielle, Haerin, Hyein), why their sound is easy to recognize, and how to get quiz-ready. Includes the NewJeans quiz.',
    category: 'guide',
    publishedAt: '2026-07-23',
    updatedAt: '2026-07-23',
    coverAlt: 'NewJeans fan guide with the five members',
    tags: ['newjeans', 'fan guide', 'girl group'],
    relatedLinks: [
      { label: 'NewJeans quizzes', href: '/newjeans-quiz' },
      { label: 'Try the blind test', href: '/blindtest' },
      { label: 'aespa vs NewJeans', href: '/articles/aespa-vs-newjeans-quiz' },
    ],
    faq: [
      {
        question: 'Who are the members of NewJeans?',
        answer:
          'NewJeans have five members: Minji, Hanni, Danielle, Haerin and Hyein. They are a 4th-generation K-pop girl group who debuted in 2022 and became one of the most recognizable acts of their generation.',
      },
      {
        question: 'What makes NewJeans easy to recognize in a quiz?',
        answer:
          'NewJeans built their name on a consistent, retro-leaning pop sound, so once you know their palette their songs are among the fastest to place in a blind test. The trickier questions tend to be about members and eras.',
      },
      {
        question: 'How do I get quiz-ready as a NewJeans fan?',
        answer:
          'Work in order: a member quiz to lock in the five names, then a title-tracks quiz, then the NewJeans blind test to check your ear. For a challenge, compare yourself against another 4th-gen girl group.',
      },
    ],
  },
  {
    slug: 'bts-discography-guide',
    title: 'The BTS Discography Guide (Test Every Era)',
    description:
      'A guide to the BTS discography for quiz fans: seven members, nine Korean studio albums, 200+ songs, and how to study the catalog era by era. Includes the BTS quiz and blind test.',
    category: 'guide',
    publishedAt: '2026-07-23',
    updatedAt: '2026-07-23',
    coverAlt: 'BTS discography guide organized by era',
    tags: ['bts', 'discography', 'fan guide'],
    relatedLinks: [
      { label: 'BTS quizzes', href: '/bts-quiz' },
      { label: 'Try the blind test', href: '/blindtest' },
      { label: 'BTS vs BLACKPINK', href: '/articles/bts-vs-blackpink-quiz' },
    ],
    faq: [
      {
        question: 'How many members does BTS have?',
        answer:
          'BTS have seven members: RM, Jin, Suga, J-Hope, Jimin, V and Jungkook. Knowing each member and their solo work is the foundation for the harder BTS quizzes.',
      },
      {
        question: 'Why is the BTS discography so hard to quiz on?',
        answer:
          'Volume and depth. BTS have more than 200 songs across nine Korean studio albums plus Japanese releases and mixtapes, and the BTS Universe storyline and every member\'s solo catalog multiply the trivia surface area.',
      },
      {
        question: 'How should I study the BTS discography?',
        answer:
          'Learn it era by era rather than as one flat list. Each BTS era has a distinct production style, so anchoring songs to their era is the fastest way to narrow an answer on a quiz.',
      },
    ],
  },
  {
    slug: 'rookie-kpop-groups-2026',
    title: 'The Rookie K-pop Groups Taking Over 2026',
    description:
      'How to spot rising rookie K-pop groups through real quiz activity on kpopquiz.org, using the live most-played chart instead of predictions the scene will outrun.',
    category: 'guide',
    publishedAt: '2026-07-23',
    updatedAt: '2026-08-10',
    coverAlt: 'Rising rookie K-pop groups of 2026 with their quizzes',
    tags: ['rookies', '2026', 'new groups'],
    relatedLinks: [
      { label: 'Browse the newest quizzes', href: '/quizzes' },
      { label: 'Who is CORTIS?', href: '/articles/who-is-cortis' },
      { label: 'Most-played this month', href: '/articles/most-played-kpop-quizzes' },
      { label: 'Live stats', href: '/stats' },
    ],
    faq: [
      {
        question: 'Which rookie K-pop groups are rising in 2026?',
        answer:
          'The most honest signal is real activity. The article checks the live trailing 30-day most-played chart and only names a newer group as climbing when it is genuinely there, rather than predicting who will break out.',
      },
      {
        question: 'How do I follow a new K-pop group through quizzes?',
        answer:
          'Start with a member quiz to learn names and positions, then take an easy overview quiz, and watch the group\'s quiz hub as fans add more. Rookie groups have smaller catalogs, so you can get quiz-ready in one session.',
      },
      {
        question: 'Why do rookie fandoms build quiz momentum so fast?',
        answer:
          'Early fandoms are highly engaged and want to prove they were there first, so they play and create quizzes as soon as a group debuts. That is why the monthly most-played list often features a climbing rookie act.',
      },
    ],
  },
  {
    slug: 'kpop-facts-every-fan-should-know',
    title: '40 K-pop Facts Every Fan Should Know (Verified)',
    description:
      '40 verified K-pop facts: debut years, member counts, fandom names, company affiliations and chart firsts. Each one checked against public record or the group data on kpopquiz.org.',
    category: 'listicle',
    publishedAt: '2026-07-23',
    updatedAt: '2026-07-23',
    coverAlt: 'A collection of verified K-pop facts about groups, members and records',
    tags: ['kpop facts', 'trivia', 'reference'],
    relatedLinks: [
      { label: 'Browse all quizzes', href: '/quizzes' },
      { label: 'Generations explained', href: '/articles/kpop-generations-explained' },
      { label: 'Try the blind test', href: '/blindtest' },
    ],
    faq: [
      {
        question: 'How many members does SEVENTEEN have?',
        answer:
          'SEVENTEEN has 13 members, the largest lineup among major active K-pop groups. The group is organized into three official units: hip-hop, vocal and performance.',
      },
      {
        question: 'When did BTS and BLACKPINK debut?',
        answer:
          'BTS debuted in 2013 and BLACKPINK debuted in 2016. Both are among the most-tested debut years in K-pop quizzes because they anchor their groups in the 3rd generation.',
      },
      {
        question: 'What are the four biggest K-pop companies?',
        answer:
          'The four largest K-pop companies are SM, JYP, YG and HYBE. For example, aespa and Red Velvet are SM groups, TWICE and Stray Kids are JYP groups, BLACKPINK is YG, and BTS releases under HYBE labels.',
      },
      {
        question: 'What was the first Billboard Hot 100 number one by a K-pop act?',
        answer:
          'BTS reached number one on the Billboard Hot 100 for the first time with Dynamite in 2020. Earlier, PSY\'s Gangnam Style was the first YouTube video to pass one billion views, in 2012.',
      },
    ],
  },
];

export function getArticleBySlug(slug: string): ArticleMeta | undefined {
  return ARTICLES.find((a) => a.slug === slug);
}

export function getAllArticleSlugs(): string[] {
  return ARTICLES.map((a) => a.slug);
}
