import Link from 'next/link';
import { notFound } from 'next/navigation';

import { UxButton } from '@/components/ux-v1/button';
import { Icon } from '@/components/ux-v1/icon';
import { UxPage } from '@/components/ux-v1/page';
import { UxRow } from '@/components/ux-v1/panel';
import { SectionHeader } from '@/components/ux-v1/section-header';
import { TextCard, TextCardGrid } from '@/components/ux-v1/text-card';
import { getGroupBySlug } from '@/lib/db/queries/groups';
import { formatContentMonth } from '@/lib/db/queries/group-freshness';
import { AWARD_SHOWS, AWARD_SHOWS_CHECKED, AWARD_SHOWS_SEASON, CALENDAR_THEME, calendarAnswer, showDates } from '@/lib/hubs/award-shows';
import { GENERAL_THEMES, themeBySlug } from '@/lib/hubs/general-themes';
import { buildThemeView, themeCounts } from '@/lib/hubs/theme-view';
import { SITE_ID } from '@/lib/site/registry';
import { cardAnchorTitle } from '@/lib/seo/card-title';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { typeArt } from '@/lib/ux-v1/a0/home-art';
import { QUIZ_TYPE_ICON } from '@/lib/ux-v1/a0/icons';
import { IS_KPOP } from '@/lib/site/genre';
import { getHubQuizzes } from '@/lib/ux-v1/p3/data';
import { CATCH_ALL_SLUG } from '@/lib/ux-v1/p3/model';
import { READ_FAILED, failClosed, failedReads, read, readAll } from '@/lib/ux-v1/p3/reads';
import { jsonLdScript } from '@/lib/verse/jsonld';

import type { Metadata } from 'next';
import type { ThemeView } from '@/lib/hubs/theme-view';
import type { HubQuiz } from '@/lib/ux-v1/p3/model';

// The 10 General K-pop theme pages (SEO strategy of 2026-10-27, phase 1, PR 15; plan:
// docs/seo/strategy-2026-10-27/THEMES-PLAN-2026-10-27.md). Server components only, on the v11 hub styles:
// crumbs, hero with the plan's intro, the quizzes by section (TextCard), "Also fits this topic", links to the
// pages that own related queries, the parent hub and the sibling themes, and a native <details> FAQ. Every
// number comes from the published quizzes of the category (lib/hubs/theme-view.ts). Kpop build only.

const SITE = 'https://kpopquiz.org';

/**
 * The published General K-pop quizzes, read like the hub (fail closed: a failed read is served degraded). `failed` says the
 * list is empty because a read failed, not because the category holds nothing: the caller must not take it for a thin page.
 */
async function readCategory(where: string): Promise<{ quizzes: HubQuiz[]; failed: boolean }> {
  const g = await readAll({ group: () => read(getGroupBySlug(CATCH_ALL_SLUG), `[${where}] category`) });
  if (g.group === READ_FAILED || !g.group) {
    await failClosed(where, failedReads(g));
    return { quizzes: [], failed: g.group === READ_FAILED };
  }
  const groupId = g.group.id;
  const reads = await readAll({ quizzes: () => read(getHubQuizzes(groupId), `[${where}] quizzes`) });
  await failClosed(where, failedReads(reads));
  return reads.quizzes === READ_FAILED ? { quizzes: [], failed: true } : { quizzes: reads.quizzes, failed: false };
}

/** The group the theme quizzes belong to (the hub /general-kpop-quiz owns its "quiz" words). */
const GENERAL_NAME = 'General K-pop';

export async function themeMetadata(slug: string): Promise<Metadata> {
  const theme = themeBySlug(slug);
  if (!theme || SITE_ID !== 'kpop') return {};
  const { quizzes, failed } = await readCategory(slug);
  const view = buildThemeView(theme, quizzes);
  // P5 (kq-seo-lead, 2026-12-20): a noindex is a statement about the page, never about a read that failed. The empty list of a
  // failed read used to make the page "under the floor", so one slow read wrote noindex on a full page for the 60 s of the
  // degraded render. A failed read now says nothing about robots (the head of a page that is indexable).
  const thin = !failed && !view.indexable;
  return {
    title: theme.title,
    description: theme.description,
    alternates: { canonical: `/${slug}` },
    openGraph: { title: `${theme.title} | KpopQuiz`, description: theme.description, url: `/${slug}`, images: [DEFAULT_OG_IMAGE] },
    ...(thin ? { robots: { index: false, follow: true } } : {}),
  };
}

function faqs(v: ThemeView): Array<{ q: string; a: string }> {
  const { easy, medium, hard } = v.levels;
  const out = [
    {
      q: `How many quizzes are on the ${v.theme.h1} page?`,
      a: `${v.listed} free quizzes with ${v.questions} questions in all: ${easy} easy, ${medium} medium and ${hard} hard. The list starts with the easiest.`,
    },
    {
      q: 'Do I need a favorite group to play?',
      a: 'No. These quizzes mix many K-pop groups, so any fan can play them. For one group, open its own quiz page from the groups list.',
    },
  ];
  if (v.first) out.push({ q: 'Which quiz should I play first?', a: `Start with ${v.first.title}, the first quiz of the list, then go down the page.` });
  return out;
}

export async function renderThemePage(slug: string): Promise<React.ReactElement> {
  const theme = themeBySlug(slug);
  if (!theme || SITE_ID !== 'kpop') notFound();
  const { quizzes: published } = await readCategory(slug);
  const v = buildThemeView(theme, published);
  const counts = themeCounts(new Set(published.map((q) => q.slug)));
  const siblings = GENERAL_THEMES.filter((t) => t.slug !== slug && (counts.get(t.slug) ?? 0) > 0);
  // SEO-2B, A6-05: the awards page carries the sourced calendar of the year-end shows (lib/hubs/award-shows.ts). Its check day is a real change of
  // the page, so the visible "Updated" and dateModified read the later of it and the newest listed quiz (rulebook 3.5: the two are equal).
  const calendar = slug === CALENDAR_THEME;
  const updatedIso = calendar && (v.updated === null || `${AWARD_SHOWS_CHECKED}T00:00:00Z` > v.updated) ? `${AWARD_SHOWS_CHECKED}T00:00:00Z` : v.updated;
  const updated = formatContentMonth(updatedIso);
  const faqItems = faqs(v);
  const itemList = v.sections.flatMap((s) => s.quizzes);

  return (
    <UxPage width="wide" className="p3 p3-hub">
      {jsonLdScript({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'Quizzes', item: `${SITE}/quizzes` },
          { '@type': 'ListItem', position: 3, name: 'General K-pop Quiz', item: `${SITE}/general-kpop-quiz` },
          { '@type': 'ListItem', position: 4, name: theme.h1 },
        ],
      })}
      {jsonLdScript({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: theme.h1,
        description: v.intro,
        url: `${SITE}/${slug}`,
        ...(updatedIso ? { dateModified: updatedIso.slice(0, 10) } : {}),
        isPartOf: { '@type': 'CollectionPage', url: `${SITE}/general-kpop-quiz` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: v.listed,
          // SEO-2 R1-G1 (rulebook 7, A7-02): the anchor the TextCard and the UxRow below show, never the raw creator title.
          itemListElement: itemList.map((q, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/q/${q.slug}`, name: cardAnchorTitle({ title: q.title, groupName: GENERAL_NAME, quizType: q.quizType, difficulty: q.difficulty }) })),
        },
      })}
      {jsonLdScript({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqItems.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      })}

      <nav className="ux-crumb p3-crumb" aria-label="Breadcrumb">
        <Link href="/quizzes">Quizzes</Link>
        <span className="p3-sep" aria-hidden="true">/</span>
        <Link href="/general-kpop-quiz">General K-pop</Link>
        <span className="p3-sep" aria-hidden="true">/</span>
        <span aria-current="page">{theme.h1}</span>
      </nav>

      <section className="p3-hero is-solo" aria-labelledby="p3-h1">
        <div className="p3-hero-main">
          <p className="p3-eyebrow">General K-pop</p>
          <h1 id="p3-h1" className="p3-h1"><span className="p3-h1-main">{theme.h1}</span></h1>
          <p className="p3-lead">{v.intro}</p>
          {v.first ? (
            <div className="p3-actions">
              <UxButton href={`/q/${v.first.slug}`} size="lg" icon="play">Play the first quiz</UxButton>
            </div>
          ) : null}
          <p className="p3-facts">
            <span><b className="ux-num">{v.listed}</b> {v.listed === 1 ? 'quiz' : 'quizzes'}</span>
            <span><b className="ux-num">{v.questions.toLocaleString('en-US')}</b> questions</span>
            {updated ? <span>Updated <b>{updated}</b></span> : null}
          </p>
        </div>
      </section>

      {v.sections.map((s, i) => (
        <section key={s.heading ?? i} className="ux-sec" aria-labelledby={`th-s${i}`}>
          <SectionHeader id={`th-s${i}`} title={s.heading ?? `All ${theme.h1.replace(/quiz$/, 'quizzes')}`} />
          <TextCardGrid>
            {s.quizzes.map((q) => (
              <TextCard key={q.slug} href={`/q/${q.slug}`} title={cardAnchorTitle({ title: q.title, groupName: GENERAL_NAME, quizType: q.quizType, difficulty: q.difficulty })} quizType={q.quizType} difficulty={q.difficulty} plays={q.plays} averagePct={q.averagePct} />
            ))}
          </TextCardGrid>
        </section>
      ))}

      {calendar ? (
        <section className="ux-sec th-cal" aria-labelledby="th-cal">
          <SectionHeader id="th-cal" title={`When are the K-pop year-end shows of ${AWARD_SHOWS_SEASON}?`} />
          <p>{calendarAnswer()}</p>
          <div className="kg-tablewrap">
            <table className="kg-table">
              <caption className="ux-sr">{`K-pop year-end shows, ${AWARD_SHOWS_SEASON}`}</caption>
              <thead>
                <tr><th scope="col">Show</th><th scope="col">Kind</th><th scope="col">Date</th><th scope="col">Place</th><th scope="col">Source</th></tr>
              </thead>
              <tbody>
                {AWARD_SHOWS.map((s) => (
                  <tr key={s.name}>
                    <th scope="row">{s.name}</th>
                    <td>{s.kind}</td>
                    <td><time dateTime={s.start}>{showDates(s)}</time></td>
                    <td>{s.place}</td>
                    <td>{s.sources.map((src, i) => <span key={src.url}>{i > 0 ? ', ' : null}<a href={src.url} rel="noopener" target="_blank">{src.label}</a></span>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ux-muted">Checked <time dateTime={AWARD_SHOWS_CHECKED}>{showDates({ start: AWARD_SHOWS_CHECKED, end: AWARD_SHOWS_CHECKED })}</time> against the sources of each row. A date that moves is corrected here, with the day of the change.</p>
        </section>
      ) : null}

      {v.also.length > 0 ? (
        <section className="ux-sec" aria-labelledby="th-also">
          <SectionHeader id="th-also" title="Also fits this topic" />
          <div className="ux-rows">
            {v.also.map((q) => (
              <UxRow key={q.slug} href={`/q/${q.slug}`} lead={<span className={`p3-rowico is-type${IS_KPOP ? ' ux-typeart' : ''}`} style={IS_KPOP ? { backgroundImage: `url(${typeArt(q.quizType)})` } : undefined}><Icon name={QUIZ_TYPE_ICON[q.quizType] ?? 't-classic'} /></span>} title={cardAnchorTitle({ title: q.title, groupName: GENERAL_NAME, quizType: q.quizType, difficulty: q.difficulty })} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="ux-sec" aria-labelledby="th-more">
        <SectionHeader id="th-more" title="More K-pop quizzes" />
        <p className="ux-muted">
          {theme.ownerLinks.map((l) => <span key={l.href}><Link href={l.href}>{l.anchor}</Link> · </span>)}
          <Link href="/">K-pop quiz</Link> · <Link href="/quizzes">all K-pop quizzes</Link> · <Link href="/general-kpop-quiz">all General K-pop quizzes</Link>
        </p>
        <div className="ux-rows">
          {siblings.map((t) => {
            const n = counts.get(t.slug) ?? 0;
            return <UxRow key={t.slug} href={`/${t.slug}`} lead={<span className="p3-rowico"><Icon name="t-classic" /></span>} title={t.h1} end={<span className="ux-num">{n} {n === 1 ? 'quiz' : 'quizzes'}</span>} />;
          })}
        </div>
      </section>

      <section className="p3-faq" aria-labelledby="th-faq">
        <h2 id="th-faq" className="ux-h2">Questions fans ask</h2>
        <div className="p3-accs">
          {faqItems.map((f, i) => (
            <details key={f.q} className="p3-acc" open={i === 0}>
              <summary><h3 className="p3-acc-q">{f.q}</h3><Icon name="chev" /></summary>
              <div className="p3-acc-a">{f.a}</div>
            </details>
          ))}
        </div>
      </section>
    </UxPage>
  );
}
