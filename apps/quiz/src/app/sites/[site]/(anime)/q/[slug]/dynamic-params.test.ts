// OtakuQuiz (2027-01-02): every anime quiz published after the last build answered a 404 on bunnyverse.org/anime
// (x-matched-path /sites/[site]/[...rest]), and so did /anime/daily, which redirects to the quiz of the day.
// Cause: the [site] layout set dynamicParams = false (O1 guard), and Next applies a false of ANY segment to the whole
// route (next/dist/build/static-paths/app.js: segments.every(... !== false)), so the page's own true could not reopen it
// and a slug absent from the build params had no fallback. Fix: the layout no longer sets it (its isServedSite guard
// stays); the quiz page keeps its build list and its ISR window, so a new slug renders on its first request, then is cached.
// Proven with a production build and next start (docs in the PR): a published quiz absent from the build params
// answers 200 and indexable, then comes from the cache; an unknown slug is a real 404.
// The page keeps its own dynamicParams = true, so a future false in the layout would still be caught here (first test).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const page = readFileSync(join(__dirname, 'page.tsx'), 'utf8');
const layout = readFileSync(join(__dirname, '../../../layout.tsx'), 'utf8');

describe('/q/[slug] on a site answers a quiz published after the build', () => {
  it('the [site] layout does not close its children, and still refuses any site that is not this build\'s', () => {
    expect(layout).not.toMatch(/^export const dynamicParams = false;$/m);
    expect(layout).toMatch(/if \(!isServedSite\(site\)\) notFound\(\);/);
  });
  it('the page declares dynamicParams = true', () => {
    expect(page).toMatch(/^export const dynamicParams = true;$/m);
    expect(page).not.toMatch(/^export const dynamicParams = false;$/m);
  });
  it('the page keeps its build list and its hourly ISR, and is not rendered per request', () => {
    expect(page).toMatch(/^export async function generateStaticParams\(/m);
    expect(page).toMatch(/^export const revalidate = 3600;$/m);
    expect(page).not.toMatch(/^export const dynamic = /m);
    expect(page).not.toMatch(/generateStaticParams\([^)]*\)[^{]*\{\s*return \[\];\s*\}/);
  });
});
