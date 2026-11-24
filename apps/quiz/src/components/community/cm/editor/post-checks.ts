// COMMUNITY-1, lane C (CMC). The pure checks of the post editor, so they can be tested without a browser.
import { SIZES } from '@/lib/community/limits';

export type Tier = 'new' | 'member' | 'trusted' | 'staff';

/** "You can write 1 post a day." / "3 posts" / "6 posts". */
export function dailyLimitText(tier: Tier): string {
  return `You can write ${tier === 'new' ? '1 post' : `${tier === 'trusted' ? 6 : 3} posts`} a day. Try again tomorrow.`;
}

/** What is wrong with the body, from the text the editor holds NOW (read from the editor on submit, not from the last render: TipTap does not
 *  render on every key) and whether it holds a block that is not a paragraph (a GIF, a quiz card, a divider). */
export function bodyProblem(flair: string, wordCount: number, hasNonParagraph: boolean): string | null {
  if (flair === 'Blog' && wordCount < SIZES.blogMinWords) return `Blog posts need ${SIZES.blogMinWords} words. ${wordCount} now.`;
  if (wordCount === 0 && !hasNonParagraph) return 'Write something first.';
  return null;
}
