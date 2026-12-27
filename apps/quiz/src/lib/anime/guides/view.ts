// ADSENSE-2 lot C: what the series hub shows of a guide, given the quizzes that are live. A quiz that is pending (or gone)
// has no button, and no guide text names it: a paragraph that names it is about that quiz from end to end, so the whole
// paragraph goes; a sentence that counts both quizzes goes too. A paragraph or a section left with nothing is left out.

import type { Guide, GuideQuiz } from './index';

export interface GuideSourceLink { readonly label: string; readonly url: string }
export interface GuideBlockParagraph { readonly text: string; readonly sources: readonly GuideSourceLink[] }
export interface GuideView {
  readonly title: string;
  /** The opening paragraph of the guide, shown right under the H1 (40 to 60 words). */
  readonly answer: GuideBlockParagraph;
  readonly actions: ReadonlyArray<{ readonly slug: string; readonly title: string }>;
  readonly sections: ReadonlyArray<{ readonly heading: string; readonly paragraphs: readonly GuideBlockParagraph[] }>;
}

export const quizSlugOf = (q: GuideQuiz): string => q.url.slice(q.url.lastIndexOf('/') + 1);

/** "Wikipedia, <article>" for an article address. */
export function sourceLink(url: string): GuideSourceLink {
  const article = decodeURIComponent(url.slice(url.lastIndexOf('/wiki/') + '/wiki/'.length)).replace(/_/g, ' ');
  return { label: `Wikipedia, ${article}`, url };
}

const COUNTS_BOTH = /\b(both|two) quizzes\b/i;
const sentences = (text: string): string[] => text.split(/(?<=[.?!])\s+(?=[A-Z])/);

/** The paragraph without what speaks of a hidden quiz, or null when nothing is left of it. */
export function keptText(text: string, hidden: readonly string[]): string | null {
  if (hidden.length === 0) return text;
  const low = text.toLowerCase();
  if (hidden.some((title) => low.includes(title.toLowerCase()))) return null;
  const kept = sentences(text).filter((s) => !COUNTS_BOTH.test(s)).join(' ');
  return kept === '' ? null : kept;
}

export function guideView(guide: Guide, live: ReadonlySet<string>): GuideView {
  const hidden = guide.quizzes.filter((q) => !live.has(quizSlugOf(q))).map((q) => q.title);
  const [first, ...rest] = guide.sections;
  const [opening, ...openingRest] = first!.paragraphs;
  const block = (text: string, sources: readonly string[]): GuideBlockParagraph => ({ text, sources: sources.map(sourceLink) });
  const sections = [{ heading: first!.heading, paragraphs: openingRest }, ...rest].flatMap((s) => {
    const paragraphs = s.paragraphs.flatMap((p) => {
      const text = keptText(p.text, hidden);
      return text === null ? [] : [block(text, p.sources)];
    });
    return paragraphs.length > 0 ? [{ heading: s.heading, paragraphs }] : [];
  });
  return {
    title: guide.title,
    answer: block(opening!.text, opening!.sources),
    actions: guide.quizzes.filter((q) => live.has(quizSlugOf(q))).map((q) => ({ slug: quizSlugOf(q), title: q.title })),
    sections,
  };
}
