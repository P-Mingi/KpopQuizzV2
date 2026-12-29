// What the site around the course shows (end of quiz, group pages). No Korean is typed here: every string is read
// from the lessons, which are ported as is from the validated prototype.
import { LESSONS } from './lessons';

interface Spec { slug: string; name: string; roman?: string; members: readonly string[] }

/** The closed list: the groups whose name the lessons teach to read. A group outside it gets no block. */
const GROUPS: readonly Spec[] = [
  { slug: 'bts', name: 'BTS', roman: 'Bang-tan-so-nyeon-dan', members: ['Jin', 'Jimin', 'Jungkook', 'j-hope', 'V'] },
  { slug: 'blackpink', name: 'BLACKPINK', roman: 'Beul-laek-ping-keu', members: ['Jisoo', 'Lisa', 'Jennie', 'Rosé'] },
  { slug: 'twice', name: 'TWICE', roman: 'Teu-wa-i-seu', members: ['Momo', 'Sana', 'Mina', 'Dahyun', 'Jihyo', 'Nayeon', 'Jeongyeon', 'Chaeyoung', 'Tzuyu'] },
  { slug: 'seventeen', name: 'SEVENTEEN', roman: 'Se-beun-tin', members: [] },
  { slug: 'stray-kids', name: 'Stray Kids', roman: 'Seu-teu-re-i ki-jeu', members: [] },
  { slug: 'itzy', name: 'ITZY', members: ['Yuna', 'Lia', 'Yeji'] },
  { slug: 'red-velvet', name: 'Red Velvet', members: ['Seulgi', 'Wendy'] },
  { slug: 'aespa', name: 'aespa', roman: 'e-seu-pa', members: ['Karina'] },
  { slug: 'le-sserafim', name: 'LE SSERAFIM', roman: 'Reu-se-ra-pim', members: ['Sakura', 'Eunchae'] },
  { slug: 'illit', name: 'ILLIT', roman: 'a-il-lit', members: ['Wonhee'] },
  { slug: 'shinee', name: 'SHINee', members: [] },
];

export const COURSE_GROUP_SLUGS: readonly string[] = GROUPS.map((g) => g.slug);

/** The spelling the articles use (the lesson keeps its own). */
const DISPLAY: Record<string, string> = { Jungkook: 'Jung Kook' };

const WORDS = LESSONS.flatMap((l, lesson) => [l, ...l.extras].map((w) => ({ name: w.name, k: w.k, lesson })));
const wordOf = (name: string): (typeof WORDS)[number] => WORDS.find((w) => w.name === name)!;

export interface GroupKorean { name: string; ko: string; roman?: string | undefined; members: { ko: string; name: string }[]; lessons: number[]; href: string }

export function groupInKorean(slug: string): GroupKorean | null {
  const spec = GROUPS.find((g) => g.slug === slug);
  if (!spec) return null;
  const word = wordOf(spec.name);
  const members = spec.members.map(wordOf);
  return {
    name: spec.name,
    ko: word.k,
    roman: spec.roman,
    members: members.map((m) => ({ ko: m.k, name: DISPLAY[m.name] ?? m.name })),
    lessons: [...new Set([word, ...members].map((w) => w.lesson + 1))].sort((a, b) => a - b),
    href: `/learn-hangul#lesson-l${word.lesson}`,
  };
}

export interface EndQuestion { question: string; options: string[]; answer: string; after: string }

/** Wrong answers of the group question, in this order. */
const POOL = ['blackpink', 'seventeen', 'bts', 'twice'] as const;

const withAnswerAt = (answer: string, wrong: readonly string[], at: number): string[] => [...wrong.slice(0, at), answer, ...wrong.slice(at)];

/** One question after a quiz: the group's own name when the course teaches it, else a name of lessons 1 to 7. */
export function endQuestion(slug: string): EndQuestion {
  const n = [...slug].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  const group = groupInKorean(slug);
  if (group) {
    const wrong = POOL.filter((s) => s !== slug).slice(0, 2).map((s) => groupInKorean(s)!.ko);
    return {
      question: `Which one says ${group.name}?`,
      answer: group.ko,
      options: withAnswerAt(group.ko, wrong, slug === 'bts' ? 1 : n % 3),
      after: `${group.roman ? `${group.roman}. ` : ''}You can learn to read it.`,
    };
  }
  const first = LESSONS.slice(0, 7);
  const i = n % first.length;
  const word = first[i]!;
  return {
    question: `Which one says ${word.name}?`,
    answer: word.k,
    options: withAnswerAt(word.k, [first[(i + 1) % 7]!.k, first[(i + 3) % 7]!.k], n % 3),
    after: `${word.name}. You can learn to read it.`,
  };
}

/** The device's day of the last end of quiz question: at most one a day. */
export const END_QUESTION_KEY = 'kq_korean_quizend';
