// COMMUNITY-1, lane C (CMC): the event card states of board S33 (crops 5 and 6) end to end on o1-scratch. Needs seed/scratch-events.sql (an ended and a
// cancelled event in STAY space, seeded through cm_event_upsert as the fixture mingi). The community home lists them for a guest.
import { expect, open, PATHS, setTheme, test, THEMES } from './helpers';
import { runAxe } from '../ux-v1/helpers/a11y';
import { horizontalOverflow, waitHydrated } from '../ux-v1/helpers/setup-page';
import { precondition } from './run-mode';

test.describe('event card states', () => {
  for (const theme of THEMES) {
    test(`${theme}: an ended event reads "Read the room", a cancelled one says by whom and why, axe is clean`, async ({ page }) => {
      precondition(test, !(await open(page, PATHS.home)), 'community home not served');
      await setTheme(page, theme);
      await waitHydrated(page);
      const ended = page.getByTestId('event-card').filter({ hasText: 'Office hours with Mingi' });
      const off = page.getByTestId('event-card').filter({ hasText: 'Quiz night, second round' });
      precondition(test, (await ended.count()) === 0 || (await off.count()) === 0, 'scratch-events.sql is not applied');
      await expect(ended).toContainText('Ended');
      await expect(ended.getByRole('link', { name: 'Read the room' })).toHaveAttribute('href', /\/community\/stray-kids\/chat\/general$/);
      await expect(off).toHaveAttribute('data-status', 'cancelled');
      await expect(off).toContainText('Cancelled by @mingi. See you next Friday.');
      await expect(off.getByRole('button')).toHaveCount(0);
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
      const found = await runAxe(page);
      precondition(test, found === null, 'axe is not installed on this machine');
      expect((found ?? []).filter((x) => x.impact === 'serious' || x.impact === 'critical'), JSON.stringify(found)).toEqual([]);
    });
  }
});
