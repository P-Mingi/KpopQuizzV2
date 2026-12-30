import { notFound } from 'next/navigation';

import { CourseApp } from '@/components/learn-korean/course-app';
import { ReadList } from '@/components/learn-korean/read-list';
import { publishedArticles } from '@/lib/learn/korean/articles';
import { COURSE_DESCRIPTION as DESCRIPTION, COURSE_NAME } from '@/lib/learn/korean/course-text';
import { isKoreanCourseOn } from '@/lib/learn/korean/flag';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { jsonLdScript } from '@/lib/verse/jsonld';

import type { Metadata } from 'next';

// /learn-hangul (lane H, 27/12; docs/chantier/hangul/SEO-PLAN.md). The course and its lessons on one page: a lesson has no
// address of its own. Behind NEXT_PUBLIC_KOREAN_COURSE: off, the middleware does not know the address and the page answers 404.

const PATH = '/learn-hangul';

export const metadata: Metadata = {
  title: 'Learn Hangul with K-pop',
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { title: 'Learn Hangul with K-pop | KpopQuiz', description: DESCRIPTION, url: PATH, type: 'website', images: [DEFAULT_OG_IMAGE] },
  twitter: { card: 'summary_large_image', title: 'Learn Hangul with K-pop | KpopQuiz', description: DESCRIPTION },
};

export default function Page(): React.ReactElement {
  if (!isKoreanCourseOn()) notFound();
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://kpopquiz.org/' },
      { '@type': 'ListItem', position: 2, name: COURSE_NAME, item: `https://kpopquiz.org${PATH}` },
    ],
  };
  return (
    <>
      {jsonLdScript(breadcrumb)}
      <CourseApp readList={<ReadList articles={publishedArticles()} />} />
    </>
  );
}
