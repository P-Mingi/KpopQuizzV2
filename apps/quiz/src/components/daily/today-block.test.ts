import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

// UX-1 T7 (prototype C, "Un seul bloc Today"): the Today block of /daily, its rows, its after-mount states (the countdown and "Done"), the page that
// serves it (one BreadcrumbList, "Today" as crumb and eyebrow, the last 7 days as a table) and the footer word. The client states need a browser;
// here the island's one state is preset the way its effect sets it (the pattern of passport-ui/account-deletion.test.ts).

const cap = vi.hoisted(() => ({ preset: undefined as unknown }));
vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>();
  return {
    ...actual,
    useState: (init: unknown) => (cap.preset === undefined ? (actual.useState as (i: unknown) => unknown)(init) : [cap.preset, () => undefined]),
  };
});

import { TodayBlock, TodayChangeNote } from './today-block';
import { todayRows } from './today-rows';

afterEach(() => { cap.preset = undefined; });

const ROWS = todayRows({ quiz: { slug: 'nct-127-sticker-era', title: 'NCT 127: The Sticker Era', status: '1 min' }, blindTest: true, kpopdleHref: 'https://bunnyverse.org/kpopdle' });
const render = (): string => renderToStaticMarkup(h(TodayBlock, { rows: ROWS }));
const text = (html: string): string => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

describe('the rows (one family of labels, prototype C)', () => {
  it("Today's quiz, Today's song test, Today's idol (Kpopdle), with the prototype's second lines and statuses", () => {
    expect(ROWS.map((r) => [r.title, r.sub, r.status])).toEqual([
      ["Today's quiz", 'NCT 127: The Sticker Era', '1 min'],
      ["Today's song test", 'Ten songs, same for everyone', '10 songs'],
      ["Today's idol (Kpopdle)", 'on Bunnyverse', '8 clues'],
    ]);
    expect(ROWS.map((r) => r.href)).toEqual(['/q/nct-127-sticker-era?daily=quiz&from=hub', '/blindtest?daily=true&from=hub', 'https://bunnyverse.org/kpopdle']);
  });
  it('a game this build does not serve is no row', () => {
    expect(todayRows({ quiz: null, blindTest: false, kpopdleHref: null })).toEqual([]);
    expect(todayRows({ quiz: null, blindTest: true, kpopdleHref: null }).map((r) => r.kind)).toEqual(['blindtest']);
    expect(renderToStaticMarkup(h(TodayBlock, { rows: [] }))).toBe('');
  });
});

describe('the server HTML: the same for everyone, no countdown and no Done before the mount', () => {
  const html = render();
  it('a section named by its h2 "Today", three 64 px rows (kqc-trow) with the 32 px icon, the title, the second line, the status and the chevron', () => {
    expect(html).toMatch(/^<section class="kqc-today" aria-labelledby="kqc-today-h"><div class="kqc-today-h"><h2 id="kqc-today-h">Today<\/h2><span class="kqc-cd"><\/span><\/div><ul>/);
    expect(html.match(/class="kqc-trow"/g)).toHaveLength(3);
    expect(html.match(/<span class="kqc-tic"><svg class="kq-ic" width="18" height="18"/g)).toHaveLength(3);
    expect(html.match(/<svg class="kq-ic kqc-chev" width="18" height="18"/g)).toHaveLength(3);
    expect(text(html)).toBe("Today Today's quiz NCT 127: The Sticker Era 1 min Today's song test Ten songs, same for everyone 10 songs Today's idol (Kpopdle) on Bunnyverse 8 clues");
    expect(html).not.toContain('Done');
  });
  it('Kpopdle is a plain anchor to bunnyverse.org with the 12 px outbound mark after "on Bunnyverse"', () => {
    expect(html).toContain('<a class="kqc-trow" href="https://bunnyverse.org/kpopdle">');
    expect(html).toMatch(/<span class="kqc-bv">on Bunnyverse<svg class="kq-ic" width="12" height="12"/);
  });
  it('the change note says "Changes at midnight UTC." until the clock of the browser is known', () => {
    expect(renderToStaticMarkup(h(TodayChangeNote))).toBe('<p class="kqc-utc">Changes at midnight UTC.</p>');
  });
});

describe('after the mount', () => {
  it('"New in 5 h 12 min" with the clock icon; the song test played: "Done" with a check, the row muted', () => {
    cap.preset = { quiz: false, blindtest: true, left: '5 h 12 min' };
    const html = render();
    expect(text(html)).toContain('Today New in 5 h 12 min');
    expect(html).toMatch(/<span class="kqc-cd"><svg class="kq-ic" width="15" height="15"/);
    expect(html).toContain('<a class="kqc-trow is-done" href="/blindtest?daily=true&amp;from=hub">');
    expect(html).toMatch(/<span class="kqc-tst kqc-done"><svg class="kq-ic" width="15" height="15"[^>]*>[\s\S]*?<\/svg>Done<\/span>/);
    expect(html.match(/is-done/g)).toHaveLength(1);
    expect(text(html)).not.toContain('10 songs');
    expect(text(html)).toContain('1 min');
  });
  it('the change note with the player\'s clock', () => {
    cap.preset = '01:00';
    expect(renderToStaticMarkup(h(TodayChangeNote))).toBe('<p class="kqc-utc">Changes at midnight UTC, 01:00 your time.</p>');
  });
});

describe('the page and the footer (source)', () => {
  const page = readFileSync(new URL('../../app/(site)/daily/page.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../../styles/kpop/proto-c.css', import.meta.url), 'utf8');
  it('one BreadcrumbList (Home, Today), the crumb and the eyebrow "Today", the H1 constant, the answer block in the server HTML', () => {
    expect(page.match(/BreadcrumbList/g)).toHaveLength(2); // the JSON-LD and its comment
    expect(page).not.toContain("from '@/components/ui/breadcrumbs'");
    expect(page).toContain('<nav className="ux-crumb kqc-crumb" aria-label="Breadcrumb">');
    expect(page).toContain('<p className="kqc-eyebrow">{DAILY_HUB_NAME}</p>');
    expect(page).toContain('<h1>{DAILY_HUB_H1}</h1>');
    expect(page).toContain('<p className="kqc-ans">{dailyHubAnswer(');
    expect(page).toContain("import '@/styles/kpop/proto-c.css';");
  });
  it('the last 7 days are a table, Day and Quiz, dates in UTC ("Dec 13")', () => {
    expect(page).toContain('<thead><tr><th scope="col">Day</th><th scope="col">Quiz</th></tr></thead>');
    expect(page).toContain('<td><time dateTime={p.date}>{formatDay(p.date)}</time></td>');
    expect(page).toContain('Daily quizzes of the last 7 days');
  });
  it("the prototype's values in proto-c.css", () => {
    for (const rule of [
      '.kqc-today { background: var(--c-card); border: 1px solid var(--c-line); border-radius: 20px; padding: 4px 14px 2px; margin-top: 18px; }',
      '.kqc-trow { display: flex; align-items: center; gap: 12px; height: 64px; border-top: 1px solid var(--c-line); }',
      '.kqc-tic { width: 32px; height: 32px; border-radius: 10px;',
      '.kqc-tt { display: block; font-size: 16px; font-weight: 700; line-height: 1.25;',
      '.kqc-tst.kqc-done { color: var(--c-pink); font-weight: 600; }',
      '.kqc-trow.is-done .kqc-tt { color: var(--c-muted); }',
      '.kqc-mini-tbl a { color: var(--c-pink); font-weight: 600; }',
      'html.ux-v1 .kq-c.kqc-daily { --ux-gut: 16px; padding-top: 10px; }',
    ]) expect(css).toContain(rule);
  });
  it('the closing links line has its own class: the shared .kqc-more link (search) keeps its margin and weight', () => {
    expect(page).toContain('<p className="kqc-utc kqc-daily-more">');
    expect(css.match(/\.kqc-more \{/g)).toHaveLength(1);
    expect(css).toContain('html.ux-v1 .kq-c .kqc-more { display: inline-flex; align-items: center; gap: 4px; color: var(--c-pink); font-weight: 600; font-size: 14.5px; margin-top: 12px; }');
  });
  it('the footer says "Today" on kpopquiz.org, "Daily quiz" elsewhere', () => {
    const footer = readFileSync(new URL('../layout/ux-v1/ux-footer.tsx', import.meta.url), 'utf8');
    expect(footer).toContain("...link(KPOP ? 'Today' : 'Daily quiz', '/daily', F.dailyQuiz),");
  });
});
