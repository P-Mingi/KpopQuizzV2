import { test, expect } from '@playwright/test';

import { basicA11y, focusRing, runAxe } from './helpers/a11y';
import { signedInTest, skipUnlessSignedIn } from './helpers/auth';
import { loadTestEnv } from './helpers/env';
import { guardWrites } from './helpers/guard';
import { A0_LANDMARKS, compareLandmarks } from './helpers/landmarks';
import { hasShell, horizontalOverflow, preparePage, THEMES, widthOf } from './helpers/setup-page';

import type { Landmark } from './helpers/landmarks';
import type { Page } from '@playwright/test';

// UX v11.2 home (P1): live ticker, centred header, quiz of the day, continue,
// groups, trending, all time best | new, blindtest band, community. States
// `home` (signed in) and `home-guest` of v11/capture-prototype.mjs, at the project
// width (ux-1440 / ux-390), light and dark. Runs against a flag-ON server
// (PLAYWRIGHT_BASE_URL); every case skips on a flag-off build. No production
// write: guardWrites stubs every mutating request and the specs assert there is
// none; navigations are stubbed too (the destination pages are other agents').
// Data checks read the same public tables with the anon key (GET only).

const env = loadTestEnv();
/** components/home/home-group-pills.tsx ORDER (unit-tested equal to lib/ux-v1/p1/hubs.ts). */
const LIVE_HUBS = ['general-kpop', 'bts', 'blackpink', 'cortis', 'illit', 'stray-kids', 'twice', 'aespa', 'seventeen', 'newjeans', 'babymonster', 'exo', 'ive', 'enhypen', 'txt', 'le-sserafim', 'itzy'];
const PINK_RING = /^2px solid rgb\(232, 69, 122\)$/;

/** P1 landmarks: prototype selector -> implementation selector (C1 criteria). */
function p1Landmarks(width: number): Landmark[] {
  const desk = width > 760;
  return [
    { proto: '.qotd', impl: '.p1-qotd', state: 'home-guest', box: desk ? ['width', 'height'] : ['width'] },
    { proto: '.qlab', impl: '.p1-qlab', state: 'home-guest', box: ['width', 'height'] },
    // the meta line wraps with the real text on phones: width only there
    { proto: '.qline', impl: '.p1-qline', state: 'home-guest', box: desk ? ['width', 'height'] : ['width'] },
    { proto: '.btn-primary', impl: '.p1-hcta .ux-btn-primary', state: 'home-guest', box: ['height'] },
    // same rule for the guest and the signed-in H1 (the reference state that shows it is `home`)
    { proto: '.hhead h1', impl: '.p1-hhead h1', state: 'home', box: ['width'] },
    { proto: '.sec-h h2', impl: '.p1-home .ux-sec-h h2', state: 'home', box: ['height'] },
    { proto: '.qcard', impl: '.p1-home .ux-qcard', state: 'home', box: ['width'] },
  ];
}

/** Top of each landmark in the guest reference (prototype, measured), px from the document top.
 *  Everything above the quiz of the day has fixed content (production's H1 / H2 / CTAs), so it is
 *  compared absolutely; below it the real title and note set the height, so the first section is
 *  compared by its gap to the quiz of the day (80 at 1440, 48 at 390, the reference's gap). */
const GUEST_TOPS: Record<number, Record<string, number>> = {
  1440: { '.p1-ticker': 89, '.p1-hhead': 181, '.p1-hcta': 323.9, '.p1-qotd': 407.9 },
  390: { '.p1-ticker': 81, '.p1-hhead': 153, '.p1-hcta': 292.6, '.p1-qotd': 410.6 },
};
const QOTD_TO_SECTION: Record<number, number> = { 1440: 615.7 - (407.9 + 127.8), 390: 662.2 - (410.6 + 203.6) };

async function rest<T>(query: string, count = false): Promise<{ rows: T; count: number | null }> {
  // GET only. Retried on a network error (the shared live backend can be slow to connect).
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(`${env.supabaseUrl}/rest/v1/${query}`, {
        headers: { apikey: env.anonKey as string, Authorization: `Bearer ${env.anonKey}`, ...(count ? { Prefer: 'count=exact', Range: '0-0' } : {}) },
      });
      const range = r.headers.get('content-range');
      return { rows: (await r.json()) as T, count: range ? Number(range.split('/')[1]) : null };
    } catch (e) {
      if (attempt >= 3) throw e;
    }
  }
}

// Every case reads the live backend (page render + client islands + the checks
// above): allow for a slow network, the assertions stay the same.
test.describe.configure({ timeout: 90_000 });

const today = (): string => new Date().toISOString().slice(0, 10);

/** The quiz of the day the home must show: the latest stored pick on or before today. */
async function expectedQotd(): Promise<{ slug: string; title: string; date: string | null; avg: number | null; questions: number } | null> {
  // The live read (lib/db/queries/quizzes.ts getQuizOfTheDay, which the flag-off home
  // and /daily use): today's flagged pick, else the replay pool (quizzes that were a
  // pick once, by date) indexed by days since 2026-06-18.
  const d = today();
  type Row = { slug: string; title: string; question_count: number; total_score_sum: number; total_completions: number; quiz_of_the_day_date: string | null };
  const cols = 'slug,title,question_count,total_score_sum,total_completions,quiz_of_the_day_date';
  let q: Row | undefined = (await rest<Row[]>(`quizzes?select=${cols}&status=eq.published&is_quiz_of_the_day=eq.true&quiz_of_the_day_date=eq.${d}&limit=1`)).rows[0];
  if (!q) {
    const { rows: pool } = await rest<Row[]>(`quizzes?select=${cols}&status=eq.published&quiz_of_the_day_date=not.is.null&order=quiz_of_the_day_date.asc&limit=1000`);
    if (pool.length === 0) return null;
    const days = Math.max(0, Math.floor((Date.parse(`${d}T00:00:00Z`) - Date.parse('2026-06-18T00:00:00Z')) / 86_400_000));
    q = pool[days % pool.length];
  }
  if (!q) return null;
  const avg = q.total_completions >= 3 && q.question_count ? Math.round((q.total_score_sum / q.total_completions / q.question_count) * 100) : null;
  return { slug: q.slug, title: q.title, date: q.quiz_of_the_day_date, avg, questions: q.question_count };
}

/** Stub every page the home links to (they belong to other agents): a navigation
 *  lands on a tiny stub, so a click proves the href without loading the target. */
async function stubDestinations(page: Page): Promise<void> {
  await page.route((url) => url.origin === new URL(page.url() || 'http://localhost').origin && url.pathname !== '/' && !url.pathname.startsWith('/_next') && !url.pathname.startsWith('/api/') && !/\.(png|jpe?g|webp|svg|ico|css|js|woff2?)$/.test(url.pathname), async (route) => {
    if (route.request().resourceType() === 'document' || route.request().headers()['rsc'] === '1') {
      await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title><h1>stub</h1>' });
    } else {
      await route.continue();
    }
  });
}

async function openHome(page: Page): Promise<boolean> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  if (!(await hasShell(page))) return false;
  await expect(page.locator('.p1-home')).toBeVisible();
  // hydrated: the band's client countdown is in
  await expect(page.locator('.p1-kick')).toContainText(/left|played/, { timeout: 30_000 });
  await stubDestinations(page);
  return true;
}

for (const theme of THEMES) {
  test.describe(`home ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await preparePage(page, theme);
    });

    test('guest: SEO header, layout and styles vs the reference, axe, no write', async ({ page }, info) => {
      const calls = await guardWrites(page, env.supabaseUrl);
      const w = widthOf(page);
      test.skip(!(await openHome(page)), 'UX v1 flag is OFF on this build');

      // SEO lock: production's H1, intro (H2) and exact-match CTA, one H1.
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveText('K-pop QuizAre you a real fan?');
      await expect(page.locator('.p1-hhead h2.p1-hsub')).toHaveText('Prove it. Play K-pop quizzes and see where you rank.');
      const browse = page.locator('.p1-hcta a[href="/quizzes"]');
      await expect(browse).toHaveAttribute('aria-label', 'Browse K-pop quizzes');
      await expect(browse).toHaveText('Browse K-pop quizzes');
      await expect(page.locator('.p1-hcta a[href="/create"]')).toHaveText('Create a quiz');
      await expect(page).toHaveTitle('K-pop Quiz - 380+ Free Fan-Made Quizzes for Every Group');
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://kpopquiz.org');
      // Portuguese mirror retired (owner, 2026-10-23): no pt-BR alternate any more.
      await expect(page.locator('link[rel="alternate"][hreflang="pt-BR"]')).toHaveCount(0);
      const ld = await page.locator('script[type="application/ld+json"]').evaluateAll((s) => s.map((x) => (JSON.parse(x.textContent || '{}') as { '@type'?: string })['@type']));
      expect(ld).toEqual(expect.arrayContaining(['WebSite', 'ItemList', 'Organization', 'SiteNavigationElement']));

      // Layout: tops of the landmarks within 2px of the guest reference.
      for (const [sel, top] of Object.entries(GUEST_TOPS[w] ?? {})) {
        const box = await page.locator(sel).first().boundingBox();
        const y = (box?.y ?? -999) + (await page.evaluate(() => window.scrollY));
        expect(Math.abs(y - top), `${sel} top ${y} vs reference ${top}`).toBeLessThanOrEqual(2);
      }
      const qb = await page.locator('.p1-qotd').boundingBox();
      const sb = await page.locator('.p1-home .ux-sec').first().boundingBox();
      const gap = (sb?.y ?? 0) - ((qb?.y ?? 0) + (qb?.height ?? 0));
      expect(Math.abs(gap - (QOTD_TO_SECTION[w] ?? 0)), `quiz of the day to first section ${gap} vs reference ${QOTD_TO_SECTION[w]}`).toBeLessThanOrEqual(2);
      expect(await horizontalOverflow(page), 'no horizontal scroll').toBeLessThanOrEqual(0);

      // Computed styles equal to styles.json (C1).
      const lm = [...p1Landmarks(w), ...A0_LANDMARKS.filter((l) => l.proto === '.nav')];
      const cmp = await compareLandmarks(page, w, theme, lm);
      await info.attach('landmarks.json', { body: JSON.stringify(cmp, null, 1), contentType: 'application/json' });
      expect(cmp.missing, 'landmarks present').toEqual([]);
      expect(cmp.mismatches, 'computed styles equal to styles.json').toEqual([]);

      // Accessibility.
      expect(await basicA11y(page)).toEqual([]);
      const axe = await runAxe(page, { include: '.p1-home' });
      if (axe) expect(axe, 'axe serious / critical on the home').toEqual([]);
      else info.annotations.push({ type: 'axe', description: 'axe-core not resolvable; basic checks only' });

      await info.attach(`home-guest-${w}-${theme}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
      expect(calls, 'no mutating request from the home').toEqual([]);
    });

    test('live ticker: the live component and its two endpoints, restyled', async ({ page }) => {
      await guardWrites(page, env.supabaseUrl);
      const recent = page.waitForResponse((r) => r.url().includes('/api/activity/recent'));
      const live = page.waitForResponse((r) => r.url().includes('/api/stats/live'));
      test.skip(!(await openHome(page)), 'UX v1 flag is OFF on this build');
      const events = (await (await recent).json()) as { events: { text: string }[] };
      const online = (await (await live).json()) as { online: number | null };
      const bar = page.locator('.p1-ticker > div');
      if (events.events.length === 0 && !online.online) {
        await expect(bar, 'renders nothing when there is neither activity nor a count').toHaveCount(0);
        return;
      }
      await expect(bar).toBeVisible();
      const h = await bar.boundingBox();
      expect(Math.round(h?.height ?? 0)).toBe(widthOf(page) > 760 ? 44 : 40);
      const liveWord = bar.getByText('Live', { exact: true });
      await expect(liveWord).toHaveCSS('font-size', '11px');
      await expect(liveWord).toHaveCSS('font-weight', '800');
      await expect(bar).toHaveCSS('border-top-left-radius', '14px');
      const line = (await bar.locator('[aria-live="polite"]').textContent())?.trim() ?? '';
      if (events.events.length > 0) expect(events.events.map((e) => e.text)).toContain(line);
      else expect(line).toMatch(/^[\d,]+ fans playing now$/);
    });

    test('quiz of the day: the stored pick, real meta, truthful note, Play', async ({ page }) => {
      const calls = await guardWrites(page, env.supabaseUrl);
      test.skip(!(await openHome(page)), 'UX v1 flag is OFF on this build');
      const q = await expectedQotd();
      const row = page.locator('section.p1-qotd');
      if (!q) { await expect(row).toHaveCount(0); return; }
      await expect(row.locator('.p1-qlab')).toHaveText('Quiz of the day');
      await expect(row.locator('h2')).toHaveText(q.title);
      await expect(row).toHaveAttribute('aria-labelledby', 'p1-qotd-t');
      const meta = (await row.locator('.p1-qline').textContent()) ?? '';
      expect(meta).toContain(`${q.questions} questions`);
      if (q.avg != null) expect(meta).toContain(`${q.avg}% average`);
      else expect(meta).not.toContain('average');
      // No group tag, no question preview (17.10).
      await expect(row.locator('.ux-chip, .ux-qg, [class*="prev"]')).toHaveCount(0);
      const note = (await row.locator('.p1-note').textContent()) ?? '';
      if (q.date === today()) expect(note).toMatch(/^New quiz in (\d+h )?\d+m$/);
      else expect(note, 'a replayed pick says so, never presented as a new pick').toMatch(/^Replay of (yesterday's pick|the [A-Z][a-z]+ \d{1,2}(, \d{4})? pick) · New quiz in (\d+h )?\d+m$/);
      const play = row.getByRole('link', { name: /^Play the quiz of the day/ });
      await expect(play).toHaveAttribute('href', `/q/${q.slug}?daily=quiz`);
      await play.click();
      await expect(page).toHaveURL(new RegExp(`/q/${q.slug}\\?daily=quiz$`));
      expect(calls).toEqual([]);
    });

    test('groups rail: 10 real groups, published counts, hub links', async ({ page }) => {
      await guardWrites(page, env.supabaseUrl);
      test.skip(!(await openHome(page)), 'UX v1 flag is OFF on this build');
      const sec = page.locator('section[aria-labelledby="p1-groups-h"]');
      await expect(sec.locator('h2')).toHaveText('Groups');
      const all = sec.locator('.ux-sec-h a');
      await expect(all).toHaveAttribute('href', '/groups');
      const { count: groupRows } = await rest<unknown[]>('groups?select=id', true);
      // General K-pop is a category, not a group (owner, 2026-10-06): out of the count and the rail.
      await expect(all, 'visible groups = all rows minus the quarantine row and the General K-pop category').toHaveText(`All ${(groupRows ?? 2) - 2} groups`);
      const items = sec.locator('a.p1-gitem');
      expect(await items.count()).toBeGreaterThan(0);
      const hrefs = await items.evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
      // SEO: every hub the live home links (home-group-pills.tsx ORDER), in its order, first.
      const railHubs = LIVE_HUBS.filter((h) => h !== 'general-kpop');
      const { rows: known } = await rest<{ slug: string }[]>(`groups?select=slug&slug=in.(${railHubs.join(',')})`);
      const liveHrefs = railHubs.filter((h) => known.some((k) => k.slug === h)).map((h) => `/${h}-quiz`);
      expect(hrefs.slice(0, liveHrefs.length), 'the live hub links, in the live order').toEqual(liveHrefs);
      expect(hrefs.length).toBeLessThanOrEqual(liveHrefs.length + 3);
      // ...and they are in the SERVER HTML (crawlable without JS), with today's board link.
      const html = await (await page.request.get('/')).text();
      for (const h of [...liveHrefs, '/groups', '/blindtest/leaderboard', '/blindtest?daily=true']) {
        expect(html, `server HTML links ${h}`).toContain(`href="${h.replace('&', '&amp;')}"`);
      }
      for (const h of hrefs) expect(h).toMatch(/^\/[a-z0-9-]+-quiz$/);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      // Photos (C3-008): a fixed 80 x 80 image with 1x / 2x candidates only (96 / 220 w),
      // never a width list with `sizes` (a DPR 3 phone then took the 640 w file).
      const srcsets = await sec.locator('.p1-gav img').evaluateAll((is) => is.map((i) => i.getAttribute('srcset') ?? ''));
      expect(srcsets.length).toBeGreaterThan(0);
      for (const set of srcsets) {
        const cands = set.split(', ').map((c) => { const [u, d] = c.trim().split(' '); return `${new URL(u ?? '', 'http://x').searchParams.get('w')} ${d}`; });
        expect(cands, set).toEqual(['96 1x', '220 2x']);
      }
      await expect(sec.locator('.p1-gav img[sizes]')).toHaveCount(0);
      // X2-002: every label is clipped to its 88px tile with an ellipsis (prototype
      // .gitem .n), and at 1440 the rail at rest ends with the 10th tile: nothing of
      // the 11th (a long label starts at its tile's left edge) shows at the right edge.
      const geo = await sec.locator('.p1-grail').evaluate((rail) => {
        const clip = rail.getBoundingClientRect();
        return { clipL: clip.left, clipR: clip.right, items: [...rail.querySelectorAll('.p1-gitem')].map((a) => {
          const t = a.getBoundingClientRect(); const n = a.querySelector('.p1-gn') as HTMLElement; const nr = n.getBoundingClientRect(); const cs = getComputedStyle(n);
          return { name: n.textContent ?? '', l: t.left, r: t.right, nl: nr.left, nr: nr.right, over: n.scrollWidth > n.clientWidth, clipped: cs.overflowX === 'hidden' && cs.textOverflow === 'ellipsis' && cs.whiteSpace === 'nowrap' };
        }) };
      });
      for (const it of geo.items) {
        expect(it.clipped, `${it.name}: label clipped with an ellipsis`).toBe(true);
        expect(it.nl >= it.l - 0.5 && it.nr <= it.r + 0.5, `${it.name}: label box inside its tile`).toBe(true);
      }
      if (widthOf(page) >= 1440) {
        const shown = geo.items.filter((it) => it.l < geo.clipR);
        expect(shown.length, 'ten tiles in view at 1440, as the prototype').toBe(Math.min(10, geo.items.length));
        for (const it of shown) expect(it.r, `${it.name}: whole tile in view, none cut at the edge`).toBeLessThanOrEqual(geo.clipR + 0.5);
        expect(geo.items.some((it) => it.over), 'a label longer than its tile exists (BABYMONSTER): the case under test').toBe(true);
      }
      // Counts are PUBLISHED quizzes (16.10), checked on the first two groups.
      for (const i of [0, 1]) {
        const slug = hrefs[i]!.slice(1, -'-quiz'.length);
        const label = (await items.nth(i).locator('.p1-gc').textContent())?.trim() ?? '';
        if (label === 'New quiz') continue;
        const { rows: g } = await rest<{ id: number }[]>(`groups?select=id&slug=eq.${slug}`);
        const { count } = await rest<unknown[]>(`quizzes?select=id&status=eq.published&group_id=eq.${g[0]?.id}`, true);
        expect(label).toBe(`${count} ${count === 1 ? 'quiz' : 'quizzes'}`);
      }
      // "New quiz" is a word, never a dot alone.
      await expect(sec.locator('.p1-gc.is-new').first()).toHaveText(/^New quiz$|^$/);
      await items.first().click();
      await expect(page).toHaveURL(new RegExp(`${hrefs[0]}$`));
    });

    test('trending, all time best, new: real order, no quiz twice, no photo twice in a row', async ({ page }) => {
      await guardWrites(page, env.supabaseUrl);
      test.skip(!(await openHome(page)), 'UX v1 flag is OFF on this build');
      const trend = page.locator('section[aria-labelledby="p1-trend-h"]');
      await expect(trend.locator('.ux-sec-h a')).toHaveAttribute('href', '/quizzes/popular-this-week');
      const cards = trend.locator('a.ux-qcard');
      // v12 (owner, 2026-10-10): eight cards in two rows of four (styles/ux-v12/home.css).
      const v12 = (await page.request.post('/api/ux-v1/p8/photo', { data: '' })).status() !== 404;
      expect(await cards.count()).toBeLessThanOrEqual(v12 ? 8 : 6);
      const photos = await cards.evaluateAll((as) => as.map((a) => { const i = a.querySelector('img'); return i ? (new URL(i.currentSrc || i.src).searchParams.get('url') ?? i.src) : `fb:${a.querySelector('.ux-qg')?.textContent ?? ''}`; }));
      for (let i = 1; i < photos.length; i++) expect(photos[i], 'never the same photo twice side by side (16.8)').not.toBe(photos[i - 1]);
      if (widthOf(page) > 760 && !v12) {
        // Four in view as the prototype's grid, the rest in the same scrolling row.
        const inView = await cards.evaluateAll((as) => as.filter((a) => { const r = a.getBoundingClientRect(); const p = a.parentElement!.getBoundingClientRect(); return r.left >= p.left - 1 && r.right <= p.right + 1; }).length);
        expect(inView).toBe(Math.min(4, await cards.count()));
      }
      if (widthOf(page) > 1100 && v12) {
        // Two rows of four, all in view, filled left to right (DOM order = reading order).
        const boxes = await cards.evaluateAll((as) => as.map((a) => { const r = a.getBoundingClientRect(); const p = a.parentElement!.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), inside: r.left >= p.left - 1 && r.right <= p.right + 1 }; }));
        expect(boxes.every((b) => b.inside), 'every card in view').toBe(true);
        const rowsTop = [...new Set(boxes.map((b) => b.top))];
        expect(rowsTop.length, 'two rows at most').toBeLessThanOrEqual(2);
        if (boxes.length > 4) expect(boxes.slice(0, 4).every((b) => b.top === boxes[0]!.top) && boxes[4]!.top > boxes[0]!.top, 'first four on the first row').toBe(true);
      }

      const best = page.locator('.p1-two > div').filter({ has: page.locator('#p1-best-h') });
      await expect(best.locator('.ux-sec-h a')).toHaveAttribute('href', '/most-liked');
      await expect(best.locator('.ux-sec-h a')).toHaveText('Most liked');
      const rn = await best.locator('.ux-rn').allTextContents();
      expect(rn).toEqual(rn.map((_, i) => String(i + 1)));
      expect(await best.locator('.ux-rn.is-top').count()).toBe(Math.min(3, rn.length));
      // The live "All-time best" read: most liked (like_count, then play_count).
      const { rows: liked } = await rest<{ slug: string }[]>('quizzes?select=slug&status=eq.published&like_count=gt.0&order=like_count.desc,play_count.desc&limit=12');
      const bestSlugs = await best.locator('a.ux-row').evaluateAll((as) => as.map((a) => (a.getAttribute('href') ?? '').replace('/q/', '')));
      const ranks = bestSlugs.map((s) => liked.findIndex((l) => l.slug === s));
      expect(ranks.every((r) => r >= 0), 'every row is one of the most liked quizzes').toBe(true);
      expect([...ranks].sort((a, b) => a - b), 'in the most-liked order').toEqual(ranks);

      const fresh = page.locator('.p1-two > div').filter({ has: page.locator('#p1-new-h') });
      await expect(fresh.locator('.ux-sec-h a')).toHaveAttribute('href', '/new');
      // Each new quiz row leads with its picture (own cover, group photo or logo), else the type glyph.
      await expect(fresh.locator('.p1-glyph').first()).toBeVisible();
      expect(await fresh.locator('.p1-glyph').evaluateAll((ts) => ts.every((t) => t.querySelector('img, svg')))).toBe(true);
      expect((await fresh.locator('.ux-row-end').allTextContents()).every((t) => /ago$|^yesterday$|^just now$/.test(t.trim()))).toBe(true);

      const slugs = await page.locator('.p1-qotd a, .p1-home .ux-qcard, .p1-two a.ux-row').evaluateAll((as) => as.map((a) => (a.getAttribute('href') ?? '').replace(/\?.*$/, '')));
      expect(new Set(slugs).size, 'no quiz appears twice (16.7)').toBe(slugs.length);

      await cards.first().click();
      await expect(page).toHaveURL(/\/q\/[a-z0-9-]+$/);
    });

    test('blindtest band: real count, Play the daily, modes link, played state', async ({ page }) => {
      const calls = await guardWrites(page, env.supabaseUrl);
      test.skip(!(await openHome(page)), 'UX v1 flag is OFF on this build');
      const band = page.locator('.p1-band');
      await expect(band.locator('h2')).toHaveText('Ten songs. Same for everyone. One shot.');
      await expect(band.locator('.p1-kick')).toHaveText(/^Blindtest of the day · (\d+ hours?|\d+ minutes?) left$/);
      // Unplayed: the live pulse dot before the kicker (prototype #band-kick).
      await expect(band.locator('.p1-kick > .p1-pulse')).toHaveCount(1);
      const { count } = await rest<unknown[]>(`daily_blindtest_scores?select=user_id&date=eq.${today()}`, true);
      const p = (await band.locator('.p1-band-p').textContent()) ?? '';
      if ((count ?? 0) > 0) expect(p).toMatch(new RegExp(`^${(count ?? 0).toLocaleString('en-US')} fans? played today\\. `));
      else expect(p).not.toContain('played today');
      await expect(band.getByRole('link', { name: 'Play the daily' })).toHaveAttribute('href', '/blindtest?daily=true');
      await expect(band.getByRole('link', { name: 'All blindtest modes' })).toHaveAttribute('href', '/blindtest');
      await expect(band.getByRole('link', { name: 'see where you rank' })).toHaveAttribute('href', '/blindtest/leaderboard');
      await band.getByRole('link', { name: 'Play the daily' }).click();
      await expect(page).toHaveURL(/\/blindtest\?daily=true$/);

      // After playing (this browser's flag, as the daily game sets it): See today's board.
      await page.addInitScript((d) => { try { localStorage.setItem('kq_daily_blindtest_played', d); } catch { /* blocked */ } }, today());
      test.skip(!(await openHome(page)), 'flag off');
      await expect(band.locator('h2')).toHaveText("You played today's blindtest.");
      await expect(band.locator('.p1-kick')).toHaveText('Blindtest of the day · played');
      // X2-007: once played the prototype drops the pulse dot (markDaily).
      await expect(band.locator('.p1-kick .p1-pulse')).toHaveCount(0);
      await expect(band.getByRole('link', { name: "See today's board" })).toHaveAttribute('href', '/blindtest/leaderboard');
      expect(calls, 'the home writes nothing, played or not').toEqual([]);
    });

    test('community rows and continue (guest: the run kept on this device shows, UX-1 Q5)', async ({ page }) => {
      await guardWrites(page, env.supabaseUrl);
      await page.addInitScript(() => {
        try { localStorage.setItem('ux:continue:v1', JSON.stringify([{ quizId: 'q-any', slug: 'any-quiz', title: 'Any quiz', groupName: 'BTS', groupSlug: 'bts', quizType: 'multiple_choice', difficulty: 'easy', total: 8, answered: 3, savedAt: Date.now(), run: { questionIndex: 3, score: 2, answers: [], questions: [], settings: {}, quizType: 'multiple_choice', clueResults: [], elapsedMs: 0 }, perQuestionTimes: [], relaxed: false }])); } catch { /* blocked */ }
      });
      test.skip(!(await openHome(page)), 'UX v1 flag is OFF on this build');
      // UX-1 Q5 (prototype A): Continue playing is for guests too, the run lives on this device
      const cont = page.locator('section[aria-labelledby="p1-cont-h"]');
      await expect(cont.locator('a.p1-citem')).toHaveAttribute('href', '/q/any-quiz?resume=1');
      await expect(cont.locator('.ux-rs')).toHaveText('Question 4 of 8 · 2 correct');
      await expect(cont.locator('.p1-cgo')).toHaveText('Resume');
      const comm = page.locator('section[aria-labelledby="p1-comm-h"]');
      if (await comm.count() === 0) return; // min-gate: no community row today
      await expect(comm.locator('.ux-sec-h a')).toHaveAttribute('href', '/community');
      const rows = comm.locator('a.ux-row');
      expect(await rows.count()).toBeLessThanOrEqual(3);
      for (const sub of await rows.locator('.ux-rs').allTextContents()) expect(sub).toMatch(/^(Debate|Thread|Blog) · /);
      const hrefs = await rows.evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
      for (const h of hrefs) expect(h).toMatch(/^\/(community|verse\/[a-z0-9-]+\/(community|essays)\/[A-Za-z0-9-]+)$/);
      // While the Verse is public, the live home's Verse strip in one line: its sentence
      // (C3-006), the PUBLISHED spaces and Explore Verse (C2-005).
      const verseLine = comm.locator('.p1-spaces', { hasText: 'Fandom spaces on Verse' });
      if (await verseLine.count()) {
        await expect(verseLine.locator('.p1-vs')).toHaveText("Each fandom's home: members, discography, timeline and community, built on open data and run by fans.");
        const sh = await verseLine.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
        expect(sh[sh.length - 1]).toBe('/verse');
        for (const h of sh.slice(0, -1)) expect(h).toMatch(/^\/verse\/[a-z0-9-]+$/);
      }
      // No dead door: every Verse link on the home opens (GET, no redirect).
      const verseHrefs = await page.locator('.p1-home a[href^="/verse"]').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
      for (const h of new Set(verseHrefs)) {
        expect((await page.request.get(h, { maxRedirects: 0 })).status(), `${h} opens`).toBe(200);
      }
      // The live home's two Discord links (community strip + daily quiz line).
      const discord = await comm.locator('.p1-spaces', { hasText: 'On Discord' }).locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
      expect(discord.map((h) => new URL(h).searchParams.get('utm_campaign'))).toEqual(['home-strip', 'daily']);
    });

    test('keyboard reaches and operates every home control, pink focus ring', async ({ page }) => {
      await guardWrites(page, env.supabaseUrl);
      test.skip(!(await openHome(page)), 'UX v1 flag is OFF on this build');
      const controls = await page.locator('.p1-home a[href], .p1-home button').evaluateAll((els) => els
        .filter((e) => (e as HTMLElement).offsetParent !== null)
        .map((e) => e.getAttribute('href') ?? e.textContent ?? ''));
      const reached = new Set<string>();
      await page.locator('body').click({ position: { x: 1, y: 1 } });
      for (let i = 0; i < 90 && reached.size < controls.length; i++) {
        await page.keyboard.press('Tab');
        const href = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          return el && el.closest('.p1-home') ? (el.getAttribute('href') ?? el.textContent ?? '') : null;
        });
        if (href !== null) reached.add(href);
        if (href === '/quizzes') expect((await focusRing(page))?.outline).toMatch(PINK_RING);
      }
      for (const c of controls) expect(reached, `keyboard reaches ${c}`).toContain(c);
      // Enter operates a focused control (QOTD Play).
      const play = page.locator('.p1-qotd a');
      if (await play.count()) {
        await play.focus();
        expect((await focusRing(page))?.outline).toMatch(PINK_RING);
        const href = await play.getAttribute('href');
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(new RegExp(`${(href ?? '').replace('?', '\\?')}$`));
      }
    });
  });
}

signedInTest.describe('home signed in (test user, read only)', () => {
  for (const theme of THEMES) {
    signedInTest(`greeting, streak line, continue, band (${theme})`, async ({ page }, info) => {
      skipUnlessSignedIn();
      await preparePage(page, theme);
      const calls = await guardWrites(page, env.supabaseUrl);
      // /api/auth/me fails open (signed out) when Supabase auth answers slower than
      // 2.5 s; the first call on a cold server can: read it until it answers (GET).
      let me: { profile: { username: string; display_name: string | null } | null } = { profile: null };
      for (let i = 0; i < 4 && !me.profile; i++) me = await (await page.request.get('/api/auth/me')).json() as typeof me;
      expect(me.profile, 'GET /api/auth/me with the storage state = the test user').not.toBeNull();
      const name = (me.profile?.display_name || me.profile?.username || '').trim();
      // Three unfinished runs on this device (C2-004: a saved run always shows, also
      // when its quiz is listed on the home): a quiz the home does not list (older than
      // 60 days, least played), the quiz of the day, and the most liked quiz (All time
      // best #1, or #2 when #1 is the quiz of the day).
      const q = await expectedQotd();
      const before = new Date(Date.now() - 60 * 86_400_000).toISOString();
      const { rows: oldest } = await rest<{ slug: string }[]>(`quizzes?select=slug&status=eq.published&created_at=lt.${before}&order=play_count.asc,id.asc&limit=1`);
      const { rows: liked } = await rest<{ slug: string }[]>('quizzes?select=slug&status=eq.published&like_count=gt.0&order=like_count.desc,play_count.desc&limit=2');
      const runSlug = oldest[0]?.slug;
      const listedSlug = liked.map((l) => l.slug).find((x) => x !== q?.slug) ?? null;
      const expected = [runSlug, q?.slug, listedSlug].filter((x): x is string => !!x);
      if (runSlug) {
        // P4's stored format (lib/ux-v1/p4/continue.ts, key ux:continue:v1), as the quiz game writes it.
        await page.addInitScript((slugs) => {
          const entry = (x: string, i: number): Record<string, unknown> => ({
            quizId: `q-${x}`, slug: x, title: `Continue run ${i + 1}`, groupName: 'Stray Kids', groupSlug: 'stray-kids', quizType: 'multiple_choice', difficulty: 'medium',
            total: 8, answered: 3 - i, savedAt: Date.now() - i * 1000,
            run: { questionIndex: 3 - i, score: 2 - i, answers: [], questions: [], settings: {}, quizType: 'multiple_choice', clueResults: [], elapsedMs: 0 },
            perQuestionTimes: [], relaxed: false,
          });
          try { localStorage.setItem('ux:continue:v1', JSON.stringify(slugs.map(entry))); } catch { /* blocked */ }
        }, expected);
      }
      const band = page.waitForResponse((r) => r.url().includes('/api/ux-v1/p1/daily-band'));
      signedInTest.skip(!(await openHome(page)), 'UX v1 flag is OFF on this build');

      const h1 = page.locator('h1');
      await expect(h1).toHaveCount(1);
      await expect(h1).toHaveText(new RegExp(`^K-pop QuizGood (morning|afternoon|evening), ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
      await expect(h1.locator('em')).toHaveText(name);
      // The streak rule as it is (C2-002, A0's popover words): only the daily quiz or the daily blindtest.
      await expect(page.locator('.p1-hhead p.p1-hsub')).toHaveText(/^(Your quiz of the day is ready\. Play the daily quiz or the daily blindtest today to (start a streak|keep your \d+-day streak)\.|Streak saved: \d+ days?\. Come back tomorrow to make it \d+\.)$/);
      // Owner, 2026-11-09 (lot o1/next A): a signed-in fan gets the two hero buttons too, real links under the streak line.
      await expect(page.locator('.p1-hcta'), 'the two CTAs for a signed-in fan').toHaveCount(1);
      await expect(page.locator('.p1-hcta a[href="/quizzes"]')).toHaveText('Browse K-pop quizzes');
      await expect(page.locator('.p1-hcta a[href="/create"]')).toHaveText('Create a quiz');

      if (runSlug) {
        const cont = page.locator('section[aria-labelledby="p1-cont-h"]');
        await expect(cont.locator('h2')).toHaveText('Continue playing');
        const hrefs = await cont.locator('a.p1-citem').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
        expect(hrefs, 'every saved run, newest first, resuming at the saved question (P4)').toEqual(expected.map((x) => `/q/${x}?resume=1`));
        // UX-1 Q5: the row says the question the run resumes at and the score so far
        await expect(cont.locator('.ux-rs')).toHaveText(expected.map((_, i) => `Question ${4 - i} of 8 · ${2 - i} correct`));
        if (listedSlug) {
          await expect(page.locator(`.p1-trend a[href="/q/${listedSlug}"], .p1-two a[href="/q/${listedSlug}"]`), 'that quiz is also listed on the home').toHaveCount(1);
        }
      }

      const res = (await (await band).json()) as { signedIn: boolean; today: { score: number; rank: number; of: number } | null; best: number | null };
      expect(res.signedIn).toBe(true);
      if (res.today) {
        await expect(page.locator('.p1-band h2')).toHaveText(`You scored ${res.today.score}/10 today.`);
        await expect(page.locator('.p1-band').getByRole('link', { name: "See today's board" })).toBeVisible();
      }
      if (res.best != null && widthOf(page) > 760) await expect(page.locator('.p1-stat')).toHaveText(`Your best ${res.best}/10`);
      else await expect(page.locator('.p1-stat')).toHaveCount(0);

      const lm = p1Landmarks(widthOf(page)).filter((l) => l.state === 'home');
      const cmp = await compareLandmarks(page, widthOf(page), theme, lm);
      expect(cmp.mismatches, 'signed-in header styles equal to styles.json').toEqual([]);
      const axe = await runAxe(page, { include: '.p1-home' });
      if (axe) expect(axe).toEqual([]);
      await info.attach(`home-${widthOf(page)}-${theme}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
      expect(calls, 'zero write attempts while signed in').toEqual([]);
    });

    // X2-007, state x-home-daily-played: after today's daily the band shows the fan's
    // score and rank. The test user has not played (and must not: the daily submit
    // writes), so the band's read is answered with the audit's fixture (8/10, #212 of
    // 1,205, best 8/10) and every write stays stubbed by guardWrites.
    signedInTest(`band played state: score, rank, no pulse dot (${theme})`, async ({ page }, info) => {
      skipUnlessSignedIn();
      await preparePage(page, theme);
      const calls = await guardWrites(page, env.supabaseUrl);
      let me: { profile: unknown } = { profile: null };
      for (let i = 0; i < 4 && !me.profile; i++) me = await (await page.request.get('/api/auth/me')).json() as typeof me;
      expect(me.profile, 'GET /api/auth/me with the storage state = the test user').not.toBeNull();
      const day = today();
      await page.route((u) => u.pathname === '/api/ux-v1/p1/daily-band', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ signedIn: true, date: day, today: { score: 8, rank: 212, of: 1205 }, best: 8 }) }));
      await page.addInitScript((d) => { try { localStorage.setItem('kq_daily_blindtest_played', d); } catch { /* blocked */ } }, day);
      // The band asks for the fan's score once the browser knows the fan is signed in;
      // the guest flag already reads "played" before that, so wait for that read.
      const bandRead = page.waitForResponse((r) => r.url().includes('/api/ux-v1/p1/daily-band'), { timeout: 60_000 });
      signedInTest.skip(!(await openHome(page)), 'UX v1 flag is OFF on this build');
      await bandRead;

      const band = page.locator('.p1-band');
      await expect(band.locator('h2')).toHaveText('You scored 8/10 today.', { timeout: 15_000 });
      await expect(band.locator('.p1-kick')).toHaveText('Blindtest of the day · played');
      await expect(band.locator('.p1-kick .p1-pulse'), 'no pulse dot once played (prototype markDaily)').toHaveCount(0);
      await expect(band.locator('.p1-band-p')).toHaveText(/^You are #212 of 1,205 fans on today's board\. A new daily starts in (\d+h )?\d+m\.$/);
      await expect(band.getByRole('link', { name: "See today's board" })).toHaveAttribute('href', '/blindtest/leaderboard');
      await expect(band.getByRole('link', { name: 'Play the daily' })).toHaveCount(0);
      if (widthOf(page) > 760) await expect(page.locator('.p1-stat')).toHaveText('Your best 8/10');
      // The kicker text starts at the band's text edge, as the heading does (no dot gap).
      const [kx, hx] = await Promise.all([band.locator('.p1-kick').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().left; }), band.locator('h2').evaluate((e) => e.getBoundingClientRect().left)]);
      expect(Math.abs(kx - hx)).toBeLessThanOrEqual(1);
      await info.attach(`band-played-${widthOf(page)}-${theme}.png`, { body: await band.screenshot(), contentType: 'image/png' });
      expect(calls, 'zero write attempts').toEqual([]);
    });
  }
});
