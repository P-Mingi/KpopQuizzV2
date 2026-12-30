import { notFound } from 'next/navigation';

import { ArticleView } from '@/components/learn-korean/article-view';
import { ARTICLES_PUBLISHED_ON, modifiedOn, publishedArticles } from '@/lib/learn/korean/articles';
import { COURSE_NAME } from '@/lib/learn/korean/course-text';
import { isKoreanCourseOn } from '@/lib/learn/korean/flag';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { FOUNDER, SITE_URL, founderPerson } from '@/lib/seo/org';
import { jsonLdScript } from '@/lib/verse/jsonld';

import type { Metadata } from 'next';

// One page per article of the Korean course that passes the bar (isPublishable); the others are data only and answer 404.

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams(): { slug: string }[] {
  return isKoreanCourseOn() ? publishedArticles().map(({ slug }) => ({ slug })) : [];
}

const find = (slug: string) => (isKoreanCourseOn() ? publishedArticles().find((a) => a.slug === slug) : undefined);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const article = find((await params).slug);
  if (!article) return {};
  const path = `/learn-hangul/${article.slug}`;
  const description = article.description!;
  return {
    title: article.title,
    description,
    alternates: { canonical: path },
    authors: [{ name: FOUNDER.name, url: FOUNDER.url }],
    openGraph: { title: article.title, description, type: 'article', url: path, publishedTime: ARTICLES_PUBLISHED_ON, modifiedTime: modifiedOn(article), images: [DEFAULT_OG_IMAGE] },
    twitter: { card: 'summary_large_image' },
  };
}

export default async function CourseArticlePage({ params }: PageProps): Promise<React.ReactElement> {
  const article = find((await params).slug);
  if (!article) notFound();
  const all = publishedArticles();
  const at = all.indexOf(article);
  const next = Array.from({ length: Math.min(3, all.length - 1) }, (_, i) => all[(at + i + 1) % all.length]!);
  const url = `${SITE_URL}/learn-hangul/${article.slug}`;
  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    datePublished: ARTICLES_PUBLISHED_ON,
    dateModified: modifiedOn(article),
    author: founderPerson(),
    publisher: { '@type': 'Organization', name: 'KpopQuiz', url: SITE_URL },
    mainEntityOfPage: url,
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: COURSE_NAME, item: `${SITE_URL}/learn-hangul` },
      { '@type': 'ListItem', position: 3, name: article.title, item: url },
    ],
  };
  return (
    <>
      {jsonLdScript(articleLd)}
      {jsonLdScript(crumbs)}
      <ArticleView article={article} next={next} />
    </>
  );
}
