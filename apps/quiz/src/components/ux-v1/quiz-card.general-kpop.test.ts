// The quiz card of General K-pop with no cover. Owner, 2026-11-04: it showed a fallback cover (a creator's upload for another quiz) in place of
// the typographic cover. Owner, 2026-12-07 (SEO-2A answers, point 1, review R1-G6): "Retire": that upload has no recorded licence, so
// generalKpopFallbackCover answers null and the card draws the typographic cover (group name over a type glyph), like any group without a photo.
// This test changes under that request. A General K-pop quiz with a cover keeps it, and the cards of every other group draw what they drew.
// next/image is replaced by a plain <img> so the src can be read.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { GENERAL_KPOP_GROUP_SLUG, generalKpopFallbackCover } from '@/lib/ux-v1/a0/general-kpop-cover';
import { CATCH_ALL_SLUG } from '@/lib/ux-v1/p3/model';

import { UxQuizCard } from './quiz-card';

import type { UxQuizCardData } from './quiz-card';

vi.mock('next/image', () => ({
  default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string, className: p.className as string, 'data-sizes': p.sizes as string, style: p.style as object }),
}));

const GENERAL: UxQuizCardData = {
  slug: 'k-pop-company-quiz', title: 'K-pop company quiz', group_name: 'General K-pop', group_slug: 'general-kpop', quiz_type: 'multiple_choice',
  difficulty: 'easy', play_count: 500, cover_image_url: null,
};
const OWN_COVER = 'https://rdkgouofytwfdpbxbzio.supabase.co/storage/v1/object/public/quiz-images/quiz-images/2026/10/own-cover.jpg';
const render = (quiz: UxQuizCardData, props: Record<string, unknown> = {}): string => renderToStaticMarkup(h(UxQuizCard, { quiz, ...props }));
const srcs = (html: string): string[] => [...html.matchAll(/<img [^>]*src="([^"]*)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&'));
const TYPOGRAPHIC = '<div class="ux-qcov-fb"><span class="ux-fbn">';

describe('General K-pop has no fallback cover (owner, 2026-12-07: "Retire")', () => {
  it('generalKpopFallbackCover answers null for General K-pop and for every other slug; General K-pop is the catch-all slug', () => {
    expect(GENERAL_KPOP_GROUP_SLUG).toBe(CATCH_ALL_SLUG);
    for (const slug of ['general-kpop', 'bts', 'general-kpop-2', 'General-Kpop', '', null, undefined]) expect(generalKpopFallbackCover(slug), String(slug)).toBeNull();
  });

  it('a General K-pop card with no cover draws the typographic cover: no picture', () => {
    for (const cover of [null, '', '   ']) {
      const html = render({ ...GENERAL, cover_image_url: cover });
      expect(srcs(html), JSON.stringify(cover)).toEqual([]);
      expect(html).toContain(TYPOGRAPHIC);
      expect(html).toContain('General K-pop</span></div>');
      // The card is still one link to its quiz page, with the group and the title as text.
      expect(html).toContain('href="/q/k-pop-company-quiz"');
      expect(html).toContain('<span class="ux-qg">General K-pop</span>');
      expect(html).toContain('K-pop company quiz</h3>');
    }
  });

  it('the same in the stacked phone list and in the preview of a draft of the group with no cover', () => {
    expect(srcs(render(GENERAL, { titleAs: 'h2', className: 'x' }))).toEqual([]);
    const preview = render({ ...GENERAL, slug: '' }, { preview: true });
    expect(srcs(preview)).toEqual([]);
    expect(preview).toContain(TYPOGRAPHIC);
    expect(preview).toContain('role="img"');
    expect(preview).not.toContain('<a ');
  });

  it('a General K-pop quiz with a cover keeps it', () => {
    const html = render({ ...GENERAL, cover_image_url: OWN_COVER });
    expect(srcs(html)).toEqual([OWN_COVER]);
    expect(html).toContain('object-position:center 25%');
    expect(html).not.toContain('ux-qcov-fb');
  });

  it('the draft cover of the preview (a data: picture of the creator) is drawn as before', () => {
    const html = render({ ...GENERAL, cover_image_url: 'data:image/png;base64,AAAA' }, { preview: true });
    expect(srcs(html)).toEqual(['data:image/png;base64,AAAA']);
  });

  it('a cover on a host the site cannot serve gives the typographic cover', () => {
    const html = render({ ...GENERAL, cover_image_url: 'https://elsewhere.example/c.jpg' });
    expect(srcs(html)).toEqual([]);
    expect(html).toContain(TYPOGRAPHIC);
  });

  it('leaves the card of every other group as it was: a group with no photo keeps the typographic cover, a group with a photo its photo', () => {
    const other: UxQuizCardData = { ...GENERAL, slug: 'a', title: 'A quiz', group_name: 'An Unknown Group', group_slug: 'an-unknown-group' };
    const plain = render(other);
    expect(plain).toContain(TYPOGRAPHIC);
    expect(plain).toContain('An Unknown Group</span></div>');
    expect(plain).not.toContain('<img');
    // SEO-2 A7-04: BTS had only a file of public/idols (no recorded source): the typographic cover.
    const bts = render({ ...other, group_name: 'BTS', group_slug: 'bts' });
    expect(bts).toContain('ux-qcov-fb');
    expect(bts).not.toContain('/idols/');
    // A group with a credited Commons photo shows it.
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://rdkgouofytwfdpbxbzio.supabase.co');
    try {
      const withPhoto = render({ ...other, group_name: 'CORTIS', group_slug: 'cortis' });
      expect(srcs(withPhoto)).toEqual(['https://rdkgouofytwfdpbxbzio.supabase.co/storage/v1/object/public/images/group-photos/cortis.jpg']);
      // General K-pop has no Commons photo either: still the typographic cover with the Storage address set.
      expect(render(GENERAL)).toContain(TYPOGRAPHIC);
    } finally {
      vi.unstubAllEnvs();
    }
    // A cover of its own, the same on any group.
    expect(srcs(render({ ...other, cover_image_url: OWN_COVER }))).toEqual([OWN_COVER]);
    // A look-alike slug is another group.
    expect(render({ ...other, group_slug: 'general-kpop-2', group_name: 'General K-pop 2' })).toContain('ux-qcov-fb');
  });
});
