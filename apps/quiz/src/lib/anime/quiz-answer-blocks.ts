// The answer paragraph of the anime quiz pages that carry spoiler questions: 40 to 60 words, no spoiler, right after
// the H1, in place of the template sentence. Texts live in data (src/data/anime/quiz-answer-blocks.json), one per slug.
import blocks from '@/data/anime/quiz-answer-blocks.json';

const BY_SLUG: Readonly<Record<string, string>> = blocks;

export function answerBlockFor(slug: string): string | null {
  return Object.hasOwn(BY_SLUG, slug) ? BY_SLUG[slug]! : null;
}
