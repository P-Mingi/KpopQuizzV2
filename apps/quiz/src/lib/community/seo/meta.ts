// COMMUNITY-1, lane C (CMC). The metadata of every community page (plan 10, kpopquiz-seo rulebook 9, 11): robots per page type, a
// self canonical, and for the one page type that earns indexing (a featured, eligible post) a title of at most 60 characters, a
// description of 120 to 160 characters cut from the summary, and `DiscussionForumPosting` or `BlogPosting` JSON-LD with the real counts.
// Nothing here ever reads a count under a floor into the page text, chat, a member list or an age.

import { indexingOn } from '../flags';
import { postSchemaType, rowIndexable, seoTitle, titleIsCluster } from '../indexability';
import { postPath } from '../slugs';
import { pageSocial } from './og';
import { postPlainText } from './post-text';
import { SITE } from '@/lib/site/registry';

import type { CmPostFull } from '../contract.types';
import type { Metadata } from 'next';

export type CommunityPageType = 'home' | 'space' | 'board' | 'about' | 'requests' | 'welcome' | 'write' | 'chat' | 'post' | 'notice' | 'mine';

/** Robots per page type (plan 10): lists of UGC links are noindex, follow; forms, onboarding and rooms are noindex, nofollow too. */
export function robotsFor(t: CommunityPageType, indexable = false): { index: boolean; follow: boolean } {
  switch (t) {
    case 'welcome': case 'write': case 'chat': case 'notice': case 'mine': return { index: false, follow: false };
    case 'post': return { index: indexable, follow: true };
    default: return { index: false, follow: true };
  }
}

/** A description of 120 to 160 characters from the summary (cut at a word); null when the summary is too short to qualify. */
export function descriptionFrom(summary: string | null): string | null {
  const s = (summary ?? '').replace(/\s+/g, ' ').trim();
  if (s.length < 120) return null;
  if (s.length <= 160) return s;
  const cut = s.slice(0, 157);
  const at = cut.lastIndexOf(' ');
  return `${(at > 100 ? cut.slice(0, at) : cut).replace(/[\s,;:.-]+$/, '')}.`;
}

export function pageMetadata(o: { title: string; description?: string; path: string; type: CommunityPageType }): Metadata {
  const r = robotsFor(o.type);
  // og:title is the page title (never the site default); the same words as <title>, before the site suffix. The social tags keep the root's image, site name, type and locale (og.ts).
  return { title: o.title, ...(o.description ? { description: o.description } : {}), alternates: { canonical: o.path }, robots: { index: r.index, follow: r.follow }, ...pageSocial({ title: o.title, description: o.description, path: o.path }) };
}

/** The characters the site adds to a title (" | KpopQuiz"): the title and the suffix together stay within 60. */
export function titleSuffixLength(): number {
  return SITE.seo.titleTemplate.replace('%s', '').length;
}

export function isPostIndexable(p: Pick<CmPostFull, 'indexable' | 'featured' | 'status' | 'locked' | 'search_opt_in' | 'author_kind'>): boolean {
  return rowIndexable({ indexable: p.indexable, featured: p.featured, status: p.status, locked: p.locked, searchOptIn: p.search_opt_in, authorKind: p.author_kind }, indexingOn());
}

export function postMetadata(post: CmPostFull, space: { slug: string; name: string }): Metadata {
  const path = postPath(space.slug, post.id, post.slug);
  const indexable = isPostIndexable(post);
  if (!indexable) {
    const title = post.status === 'visible' ? post.title : 'Post';
    return { title, alternates: { canonical: path }, robots: { index: false, follow: true }, ...pageSocial({ title, path, type: 'article' }) };
  }
  const title = seoTitle(post.title, titleIsCluster(post.title), space.name, post.flair, titleSuffixLength());
  const description = descriptionFrom(post.summary);
  return { title, ...(description ? { description } : {}), alternates: { canonical: path }, robots: { index: true, follow: true }, ...pageSocial({ title, description: description ?? undefined, path, type: 'article' }) };
}

/** JSON-LD of an eligible post. Never an `image` or `associatedMedia` (GIFs are not ours), counts are the real ones. */
export function postJsonLd(post: CmPostFull, space: { slug: string; name: string }, origin: string): Record<string, unknown> | null {
  const type = postSchemaType(post.flair);
  if (!type || !isPostIndexable(post) || !post.author) return null;
  const url = `${origin}${postPath(space.slug, post.id, post.slug)}`;
  // CM-1b REG4: `text` is the body the page renders (post.body), only here, where the post is indexable.
  const text = postPlainText(post.body);
  return {
    '@context': 'https://schema.org',
    '@type': type,
    headline: post.title.slice(0, 110),
    url,
    mainEntityOfPage: url,
    ...(post.summary ? { description: post.summary } : {}),
    ...(text ? { text } : {}),
    datePublished: post.created_at,
    ...(post.edited_at ? { dateModified: post.edited_at } : {}),
    author: { '@type': 'Person', name: post.author.handle, url: `${origin}/u/${post.author.handle}` },
    isPartOf: { '@type': 'WebPage', name: space.name, url: `${origin}/community/${space.slug}` },
    interactionStatistic: [
      { '@type': 'InteractionCounter', interactionType: 'https://schema.org/CommentAction', userInteractionCount: post.comment_count },
      { '@type': 'InteractionCounter', interactionType: 'https://schema.org/LikeAction', userInteractionCount: post.heart_count },
    ],
  };
}
