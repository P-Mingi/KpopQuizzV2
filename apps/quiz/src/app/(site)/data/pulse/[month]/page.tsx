import { jsonLdString } from '@/lib/seo/json-ld';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Mascot } from '@/components/ui/mascot';
import { PulseReportV2Page } from '@/components/pulse/report-v2';
import { PulseReportView } from '@/components/pulse/report-view';
import { CiteLicence } from '@/components/cite/cite-licence';
import { getPulseReport, listPulseReports, PULSE_MONTH_RE } from '@/lib/pulse/data';
import { pulseDatasetBase, pulseTitle } from '@/lib/pulse/dataset-ld';
import { approved } from '@/lib/pulse/headline';
import { getPulseHubs } from '@/lib/pulse/hubs';
import { FOUNDER, founderPerson } from '@/lib/seo/org';

import type { Metadata } from 'next';
import { SITE_ID } from '@/lib/site/registry';

const SITE_URL = 'https://kpopquiz.org';

// T0: one monthly report. Static/ISR (hourly revalidate); the report itself
// only changes when the 1st-of-month cron regenerates it, so this is generous.
export const revalidate = 3600;

interface PageProps {
  params: Promise<{ month: string }>;
}

export async function generateStaticParams(): Promise<Array<{ month: string }>> {
  // BUILD-DB: the anime and hub builds rewrite every public path to /sites/<site>/ (beforeFiles catch-all of lib/site/routing.ts), so this page is
  // never reached there: prerendering it on them only cost database reads, and on demand it renders the same page. kpop lists what it always listed.
  if (SITE_ID !== 'kpop') return [];
  try {
    const reports = await listPulseReports();
    return reports.map((r) => ({ month: r.month }));
  } catch {
    // On a build-time DB blip, prerender nothing; ISR fills pages on demand.
    return [];
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { month } = await params;
  if (!PULSE_MONTH_RE.test(month)) return {};
  const report = await getPulseReport(month);
  if (!report) return {};

  const { payload } = report;
  const title = pulseTitle(payload);
  const description = pulseDatasetBase(payload).description;
  const headline = approved(payload.headline);
  const ogTitle = headline?.text ?? `K-pop Pulse ${payload.monthLabel}`;
  let ogSubtitle = 'Monthly first-party K-pop fan data';
  if (headline) ogSubtitle = `K-pop Pulse, ${payload.monthLabel}`;
  else if (payload.version !== 2 && payload.fandom) ogSubtitle = `${payload.fandom.name}: most-played fandom, ${payload.fandom.plays.toLocaleString('en-US')} plays`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      publishedTime: payload.publishedAt ?? payload.generatedAt,
      modifiedTime: report.updatedAt,
      url: `/data/pulse/${payload.month}`,
      images: [{ url: `/api/og/page?title=${encodeURIComponent(ogTitle)}&subtitle=${encodeURIComponent(ogSubtitle)}&accent=%23e8457a`, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: 'summary_large_image' },
    alternates: { canonical: `/data/pulse/${payload.month}` },
  };
}

export default async function PulseMonthPage({ params }: PageProps): Promise<React.ReactElement> {
  const { month } = await params;
  if (!PULSE_MONTH_RE.test(month)) notFound();
  const report = await getPulseReport(month);
  if (!report) notFound();

  const { payload } = report;
  const canonical = `${SITE_URL}/data/pulse/${payload.month}`;

  const datasetBase = pulseDatasetBase(payload);
  // Dataset LD: this page IS a dataset of first-party fan metrics for the month.
  const datasetLd = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: pulseTitle(payload),
    description: datasetBase.description,
    url: canonical,
    creator: datasetBase.creator,
    dateModified: report.updatedAt,
    temporalCoverage: `${payload.windowStart.slice(0, 10)}/${payload.windowEnd.slice(0, 10)}`,
    isAccessibleForFree: true,
    license: datasetBase.license,
    variableMeasured: [
      ...(payload.version === 2 && payload.method ? [{ '@type': 'PropertyValue', name: 'Blind test title answers', value: payload.method.answers }] : []),
      ...(payload.version !== 2 && payload.fandom ? [{ '@type': 'PropertyValue', name: 'Fandom of the month plays', value: payload.fandom.plays }] : []),
      { '@type': 'PropertyValue', name: 'Total quiz plays', value: payload.community.plays },
      { '@type': 'PropertyValue', name: 'Quizzes created', value: payload.community.quizzesCreated },
      { '@type': 'PropertyValue', name: 'New fans', value: payload.community.newFans },
      ...(payload.duel ? [{ '@type': 'PropertyValue', name: 'Top duel votes', value: payload.duel.votes }] : []),
    ],
  };

  // Article LD: the month report is also a dated, authored piece.
  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: pulseTitle(payload),
    description: datasetBase.description,
    datePublished: payload.publishedAt ?? payload.generatedAt,
    dateModified: report.updatedAt,
    // SEO Mission 1 (owner, 2026-10-14): a named author who links to /about.
    author: founderPerson(),
    publisher: { '@type': 'Organization', name: 'KpopQuiz', url: SITE_URL, logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo-512.png` } },
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    isAccessibleForFree: true,
  };

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Pulse', item: `${SITE_URL}/data/pulse` },
      { '@type': 'ListItem', position: 3, name: payload.monthLabel, item: canonical },
    ],
  };

  const scripts = (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(datasetLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(articleLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbLd) }} />
    </>
  );
  /* SEO Mission 3, part F.3: the licence block (credit line, CC BY 4.0, press contact). */
  const licence = <CiteLicence credit={`Source: kpopquiz.org K-pop Pulse, ${payload.monthLabel}`} />;

  if (payload.version === 2) {
    const hubs = await getPulseHubs();
    return (
      <>
        {scripts}
        <PulseReportV2Page payload={payload} hubs={hubs}>{licence}</PulseReportV2Page>
      </>
    );
  }

  return (
    <div className="pulse-page">
      {scripts}

      <header className="pulse-header">
        <nav className="pulse-breadcrumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span className="pulse-breadcrumb-sep">/</span>
          <Link href="/data/pulse">Pulse</Link>
          <span className="pulse-breadcrumb-sep">/</span>
          <span>{payload.monthLabel}</span>
        </nav>
        <div className="pulse-title-row">
          <div>
            <span className="pulse-eyebrow">Monthly K-pop Pulse</span>
            <h1 className="pulse-title font-display">{payload.monthLabel}</h1>
            <p className="pulse-subtitle">First-party fan data from kpopquiz.org, one report a month. By <Link href="/about">{FOUNDER.name}</Link>, founder of kpopquiz.org</p>
          </div>
          <div className="pulse-mascot" aria-hidden="true">
            <Mascot variant="celebrate" size={56} alt="" />
          </div>
        </div>
      </header>

      <PulseReportView payload={payload} />

      {licence}
    </div>
  );
}
