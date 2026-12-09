// Test code only: invented posts for the compose tests and the panel's offline data. No real person, no date of birth. Names are groups of the lane B samples.
import type { ArticlePayload, BirthdayPayload, DebatePayload, ExplainerPayload, KpopdlePayload, QuizPayload } from '../contract';
import type { PostLike } from './compose';

export const QUIZ: QuizPayload = {
  type: 'quiz',
  origin: { kind: 'trivia', id: 'illit-1' },
  groupSlug: 'illit',
  groupName: 'ILLIT',
  hubPath: 'kpopquiz.org/illit-quiz',
  color: 'pink',
  coverTitle: 'ONLY TRUE ILLIT FANS',
  questions: [1, 2, 3, 4].map((i) => ({ index: i, text: `Sample question number ${i} about the group?`, options: ['First', 'Second', 'Third', 'Fourth'], source: 'Source: Wikipedia' })),
  answers: [1, 2, 3, 4].map((i) => ({ index: i, answer: `Answer ${i}`, source: 'Source: Wikipedia', playerPercent: i === 3 ? 63 : null })),
};

export const KPOPDLE: KpopdlePayload & { idolIsMinor: boolean | null } = {
  type: 'kpopdle',
  gameNo: 214,
  hints: { generation: '4th gen', debutYear: 2022, agency: 'Sample Agency', position: 'Main dancer', groupSize: 5 },
  story: null,
  playUrl: 'bunnyverse.org/kpopdle',
  idolIsMinor: false,
};

export const ARTICLE: ArticlePayload = {
  type: 'article',
  title: 'MIRA wins her first trophy',
  summary: 'The soloist took first place on a weekly show.\nIt is her first win since debut.',
  tag: 'AWARD WIN',
  source: { name: 'Seoul Beat', url: 'https://example.org/a', dateLabel: '6 Dec 2026' },
  hubLine: null,
  hubPath: 'kpopquiz.org/mira-quiz',
  image: null,
  draftedBy: 'owner',
};

export const EXPLAINER: ExplainerPayload = {
  type: 'explainer',
  topic: 'What is a K-pop comeback',
  slides: [
    { heading: 'It starts with a schedule', body: 'The agency posts a schedule of teasers.', source: 'Source: official schedule' },
    { heading: 'Then the teasers drop', body: 'Photos, then a track list, then a video.', source: null },
  ],
  source: null,
  hubPath: 'kpopquiz.org/daily',
  image: null,
  draftedBy: 'owner',
};

export const BIRTHDAY: BirthdayPayload = {
  type: 'birthday', idolId: 1, idolName: 'Seora', groupSlug: 'lumina', groupName: 'LUMINA', month: 12, day: 7, photo: null, hubPath: 'kpopquiz.org/lumina-quiz', placement: 'story',
};

export const DEBATE: DebatePayload = {
  type: 'debate', question: 'Pre-release single or straight to the album?', optionA: 'Pre-release single', optionB: 'Straight to the album', dateLabel: '7 December',
  stickerText: { a: 'Pre-release', b: 'Album' }, hubPath: 'kpopquiz.org/daily',
};

export const like = (post_type: PostLike['post_type'], payload: unknown, format: PostLike['format'] = 'single', extra: Partial<PostLike> = {}): PostLike => ({ post_type, format, payload, template: null, color: null, ...extra });
