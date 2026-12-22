// Lot INSTA-1, lane B: invented sample inputs, one per board. They carry the boards' own sample content (ILLIT, LUMINA, MIRA, ORBIT9 are fictional or generic sample data of the
// prototype folder), so the visual comparison renders the same words on both sides. Used by scripts/insta/render-compare.mts and by the unit tests. No real person, no date of birth.
import type { TemplateInput } from './types';

const ILLIT_PATH = 'kpopquiz.org/illit-quiz';

export const SAMPLES = {
  quizCoverPink: { template: 'quiz-cover', input: { group: 'ILLIT', questionCount: 5, path: ILLIT_PATH, colourway: 'pink' } },
  quizCoverViolet: { template: 'quiz-cover', input: { group: 'ILLIT', questionCount: 5, path: ILLIT_PATH, colourway: 'violet' } },
  quizCoverTeal: { template: 'quiz-cover', input: { group: 'ILLIT', questionCount: 5, path: ILLIT_PATH, colourway: 'teal' } },
  quizQuestion: {
    template: 'quiz-question',
    input: { group: 'ILLIT', index: 1, total: 5, question: 'Through which survival show was ILLIT formed?', options: ['I-LAND', 'R U Next?', 'Produce 48', 'Girls Planet 999'], sources: 'Wikipedia, Billboard', path: ILLIT_PATH, colourway: 'pink' },
  },
  quizAnswers: {
    template: 'quiz-answers',
    input: {
      group: 'AESPA',
      rows: [
        { prompt: 'Their debut single', answer: 'BLACK MAMBA', source: 'Wikipedia' },
        { prompt: 'Song of the Year at the 2024 MAMA Awards', answer: 'SUPERNOVA', source: 'Wikipedia' },
        { prompt: 'The words inside the name aespa', answer: 'AVATAR, EXPERIENCE AND ASPECT', source: 'Wikipedia' },
        { prompt: 'The US parade they played in November 2021', answer: "MACY'S THANKSGIVING DAY PARADE", source: 'Wikipedia' },
        { prompt: 'Their first music show win', answer: 'INKIGAYO', source: 'Wikipedia' },
      ],
      playerPct: { printed: '63%', questionNo: 3 },
      path: 'kpopquiz.org/aespa-quiz',
      colourway: 'pink',
    },
  },
  dleHints: {
    template: 'dle-hints',
    input: { gameNo: '#NNN', tries: '3', hints: { generation: 4, debutYear: 2022, agency: '[Agency]', position: 'Main dancer', groupSize: 5 }, idolIsMinor: false, sample: true },
  },
  dleStory: {
    template: 'dle-story',
    input: { gameNo: '#NNN', tries: '3', hints: { generation: 4, debutYear: 2022, agency: '[Agency]', position: 'Main dancer', groupSize: 5 }, idolIsMinor: false, sample: true },
  },
  newsCover: {
    template: 'news-cover',
    input: {
      tag: 'AWARD WIN',
      headline: 'MIRA wins her first music show trophy',
      summary: 'Soloist MIRA took first place on a weekly music show with her single "Paper Moon". It is her first trophy since debut, and she thanked fans in a live chat after the show.',
      source: 'Seoul Beat, 6 Dec 2026',
      quizLabel: 'HER QUIZ',
      quizPlays: 'N,NNN',
      path: 'kpopquiz.org/mira-quiz',
      slot: { mode: 'placeholder' },
      sample: true,
    },
  },
  explainerCover: {
    template: 'explainer-cover',
    input: { lines: ['What is', 'a K-pop', 'comeback?'], slideCount: '4', items: ['The schedule', 'Teasers drop', 'Release day', 'Music show weeks'], caption: 'comeback season', path: 'kpopquiz.org/daily', slot: { mode: 'placeholder' }, sample: true },
  },
  explainerSlide: {
    template: 'explainer-slide',
    input: {
      index: 1,
      total: 4,
      topic: 'Comebacks',
      titleBefore: 'It starts with',
      titleLead: 'a',
      titleHighlight: 'schedule',
      body: 'Weeks before release day, the agency posts a comeback schedule: one image that lists every teaser drop. Fans save it and start counting down.',
      exampleTitle: 'Example: LUMINA\'s schedule',
      exampleSource: 'Source: official schedule',
      cells: [
        { day: 'D-13', note: 'Schedule', kind: 'beat' }, { day: 'D-12' }, { day: 'D-11' }, { day: 'D-10', note: 'Photos', kind: 'beat' }, { day: 'D-9' }, { day: 'D-8' }, { day: 'D-7', note: 'Track list', kind: 'beat' },
        { day: 'D-6' }, { day: 'D-5' }, { day: 'D-4', note: 'MV teaser', kind: 'beat' }, { day: 'D-3' }, { day: 'D-2' }, { day: 'D-1' }, { day: 'D-DAY', note: 'Release!', kind: 'final' },
      ],
      cellsNote: 'A sample run-up: a new teaser every few days, then the big day.',
      tip: 'Tip: the schedule is your countdown. Save it!',
      nextLabel: 'Next: the teasers',
      path: 'kpopquiz.org/daily',
      sample: true,
    },
  },
  birthday: {
    template: 'birthday',
    input: { name: 'Seora', dayMonth: '7 December', group: 'LUMINA', wishLine: 'Leave your wishes below', path: 'kpopquiz.org/lumina-quiz', slot: { mode: 'placeholder' }, sample: true },
  },
  debateStory: {
    template: 'debate-story',
    input: { dateLabel: '7 December', optionA: 'Pre-release\nsingle', optionB: 'Straight to\nthe album?', pollA: 'Pre-release', pollB: 'Album', resultsLine: "Results in tomorrow's Story", path: 'kpopquiz.org/daily', sample: true },
  },
} as const satisfies Record<string, TemplateInput>;
