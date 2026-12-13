// COMMUNITY-1, lane C (CMC): the OtakuQuiz and hub builds with the community flags on (COMMUNITY_E2E_SITE=anime or hub, the server of that build in
// PLAYWRIGHT_BASE_URL). The restructure: the twin pages answer under /anime/community and the hub's /community, the internal folders answer 404 when
// hit directly. Guest only, light and dark, axe on each page, no horizontal scroll.
import { expect, setTheme, test, THEMES } from './helpers';
import { runAxe } from '../ux-v1/helpers/a11y';
import { horizontalOverflow, waitHydrated } from '../ux-v1/helpers/setup-page';
import { precondition } from './run-mode';

const SITE = process.env.COMMUNITY_E2E_SITE;
const PREFIX = SITE === 'anime' ? '/anime' : '';
const PAGES = SITE === 'anime' ? ['/community', '/community/lounge', '/community/lounge/posts', '/community/requests', '/community/rules'] : ['/community', '/community/requests', '/community/rules'];

test.describe(`the ${SITE ?? 'other'} build`, () => {
  test.skip(SITE !== 'anime' && SITE !== 'hub', 'set COMMUNITY_E2E_SITE=anime or hub');

  test('the community pages answer 200 and the internal folders answer 404 when hit directly', async ({ request }) => {
    for (const p of PAGES) expect((await request.get(`${PREFIX}${p}`)).status(), `${PREFIX}${p}`).toBe(200);
    for (const p of ['/cm-k/community', '/cm/community', '/sites/anime/cm/community', '/sites/hub/cm/community', '/sites/anime/cm/community/rules']) {
      expect((await request.get(p)).status(), p).toBe(404);
    }
  });

  for (const theme of THEMES) {
    for (const p of PAGES) {
      test(`${p} ${theme}: axe clean, no overflow, one H1`, async ({ page }) => {
        await setTheme(page, theme);
        const res = await page.goto(`${PREFIX}${p}`, { waitUntil: 'domcontentloaded' });
        precondition(test, res?.status() !== 200, `${p} is not served`);
        await waitHydrated(page);
        expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
        const found = await runAxe(page);
        precondition(test, found === null, 'axe is not installed on this machine');
        expect((found ?? []).filter((f) => f.impact === 'serious' || f.impact === 'critical'), JSON.stringify(found)).toEqual([]);
      });
    }
  }
});
