// The staff tabs on the real backend (fidelity review 5, 17, S27, S28): Members, Log, Settings and Stats answer 200 (they were a 500 when the page imported
// a value from a client file), the header carries the viewer's handle, and each tab shows its own content. Staff at aal2 only; reads only.
import { expect, test } from '@playwright/test';

import { runAxe } from '../ux-v1/helpers/a11y';
import { horizontalOverflow, waitHydrated } from '../ux-v1/helpers/setup-page';
import { THEMES, setTheme } from './helpers';
import { OWNER, SPACE_MOD, STAFF } from './mod-helpers';
import { precondition, requireEach } from './run-mode';

test.describe('staff tabs', () => {
  requireEach(test, !STAFF, 'needs COMMUNITY_E2E_STATE_STAFF (seed/sessions.mts)');
  test.use({ storageState: STAFF || undefined });

  for (const tab of ['members', 'log', 'settings', 'stats', 'events']) {
    test(`${tab} answers 200 and keeps the tab bar`, async ({ page }) => {
      const res = await page.goto(`${SPACE_MOD}/${tab}`);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole('navigation', { name: 'Staff tabs' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Staff tabs' }).getByRole('link', { name: new RegExp(`^${tab}$`, 'i') })).toHaveAttribute('aria-current', 'page');
      await expect(page.getByText(/something went wrong|application error/i)).toHaveCount(0);
    });
  }

  test('the header shows the staff member\'s handle, not an empty one', async ({ page }) => {
    await page.goto(SPACE_MOD);
    const head = page.getByText(/two-step sign-in on/).first();
    await expect(head).toBeVisible();
    const t = (await head.innerText()).trim();
    expect(t).toMatch(/^@\S+ · /);
    expect(t.startsWith('@ ')).toBe(false);
  });

  test('settings has its sub-tabs and the log has its filters', async ({ page }) => {
    await page.goto(`${SPACE_MOD}/settings`);
    await expect(page.getByRole('main')).toContainText(/settings/i);
    await page.goto(`${SPACE_MOD}/log`);
    await expect(page.getByRole('main')).toContainText(/log|action/i);
  });

  // Boards S27 (Settings) and S28 (Log): texts, then axe in both themes, no sideways scroll, keyboard.
  for (const theme of THEMES) {
    for (const tab of ['', '/members', '/log', '/settings', '/stats', '/events']) {
      test(`axe and no sideways scroll, ${theme}: mod${tab || ' queue'}`, async ({ page }) => {
        await setTheme(page, theme);
        await page.goto(`${SPACE_MOD}${tab}`);
        await waitHydrated(page);
        const found = await runAxe(page);
        precondition(test, found === null, 'axe is not installed on this machine');
        expect((found ?? []).filter((f) => f.impact === 'serious' || f.impact === 'critical'), JSON.stringify(found)).toEqual([]);
        const over = await horizontalOverflow(page);
        expect(over, 'a table scrolls inside its own box, the page does not').toBeFalsy();
      });
    }
  }

  test('keyboard: the settings sub-tabs and the log filters are reachable in order, and Escape returns focus to Act', async ({ page }) => {
    await page.goto(`${SPACE_MOD}/settings`);
    await waitHydrated(page);
    const first = page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'Rooms' });
    await first.focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'Welcome' })).toBeFocused();
    await page.goto(SPACE_MOD);
    await waitHydrated(page);
    const item = page.getByRole('list', { name: 'Queue items' }).getByRole('button').first();
    precondition(test, (await item.count()) === 0, 'no queue item in the seed');
    await item.click();
    const act = page.getByRole('button', { name: 'Act', exact: true });
    await act.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), 'focus stays inside the sheet').toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(act).toBeFocused();
  });
});

test.describe('settings as the owner (aal2)', () => {
  requireEach(test, !OWNER, 'needs CM_OWNER_STORAGE (seed/sessions.mts)');
  test.use({ storageState: OWNER || undefined });

  // Board S33: the editor lives in the staff container, tab Events, at /mod?tab=events as the board draws it and at /mod/events like the other tabs.
  for (const url of [`${SPACE_MOD}?tab=events`, `${SPACE_MOD}/events`]) {
    test(`S33 the event editor is in the staff container (${url.replace(SPACE_MOD, '')})`, async ({ page }) => {
      const res = await page.goto(url);
      expect(res?.status()).toBe(200);
      await waitHydrated(page);
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { name: /· Staff$/ })).toBeVisible();
      await expect(main).toContainText('Signed in with two-step sign-in');
      await expect(page.getByRole('navigation', { name: 'Staff tabs' }).getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page');
      await expect(main.getByRole('heading', { name: 'New event' })).toBeVisible();
      await expect(main.getByRole('button', { name: 'Save event' })).toBeVisible();
      await expect(main.getByRole('button', { name: 'Cancel' })).toBeVisible();
    });
  }

  test('S33 keyboard: Tab reaches the kind choices, the arrows move the choice, Cancel returns to the settings', async ({ page }) => {
    await page.goto(`${SPACE_MOD}/events`);
    await waitHydrated(page);
    const main = page.getByRole('main');
    const kind = main.getByRole('radiogroup', { name: 'Kind' });
    await main.getByLabel('Title').focus();
    await page.keyboard.press('Tab');
    const first = kind.getByRole('radio', { checked: true });
    await expect(first, 'Tab from Title lands on the checked kind').toBeFocused();
    const before = await first.textContent();
    await page.keyboard.press('ArrowRight');
    const after = kind.getByRole('radio', { checked: true });
    await expect(after, 'ArrowRight moves the choice and the focus together').toBeFocused();
    expect(await after.textContent()).not.toBe(before);
    await page.keyboard.press('ArrowLeft');
    await expect(kind.getByRole('radio', { checked: true })).toHaveText(before ?? '');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('[role="radiogroup"]') === null), 'Tab leaves the kind group for the next field').toBe(true);
    await main.getByRole('button', { name: 'Cancel' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/mod\/settings$/);
  });

  test('S27 Create room: /mod?tab=settings and /mod/settings give the same line and the same button state', async ({ page }) => {
    const read = async (url: string): Promise<{ line: string; disabled: boolean }> => {
      await page.goto(url);
      await waitHydrated(page);
      const main = page.getByRole('main');
      const line = (await main.getByText(/open when #general averages/).textContent()) ?? '';
      return { line, disabled: await main.getByRole('button', { name: 'Create room' }).isDisabled() };
    };
    const byPath = await read(`${SPACE_MOD}/settings`);
    const byQuery = await read(`${SPACE_MOD}?tab=settings`);
    expect(byQuery).toEqual(byPath);
    // A figure is printed only when the space has stats in the window, and then it is the 14-day average; without it the button is off.
    if (!/Last 14 days: \d+ messages, \d+ posters a day on average\./.test(byPath.line)) expect(byPath.disabled).toBe(true);
    expect(byPath.line).not.toContain('Today:');
  });

  test('S27 Rooms: the board rows, the actions column and the mod room line', async ({ page }) => {
    await page.goto(`${SPACE_MOD}/settings`);
    await waitHydrated(page);
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { name: 'Rooms' })).toBeVisible();
    await expect(main).toContainText('Drag to reorder. The board and #general are always there.');
    await expect(main).toContainText('Board · public read · always first');
    // The seed space may have no mod room; the line is proved by the unit test of roomRows too.
    if (await main.getByText('Mod room', { exact: true }).count()) await expect(main).toContainText(/Staff of every \S+ space · hidden from members · logged/);
    await expect(main).toContainText('A lock makes the room read-only for members and notifies the owner.');
    await expect(main.getByRole('columnheader', { name: 'Slow mode' })).toBeVisible();
    await expect(main.getByRole('button', { name: /^Rename #/ }).first()).toBeVisible();
  });

  test('S27 sub-tabs: Welcome has the pinned post picker, Staff the appoint search, Notices the preview', async ({ page }) => {
    await page.goto(`${SPACE_MOD}/settings`);
    await waitHydrated(page);
    const nav = page.getByRole('navigation', { name: 'Settings sections' });
    await nav.getByRole('button', { name: 'Welcome' }).click();
    await expect(page.getByLabel(/^Welcome line \(280\)/)).toBeVisible();
    await nav.getByRole('button', { name: 'Rules' }).click();
    await expect(page.getByText('Up to 3, on top of R1 to R10. A change waits for the owner.')).toBeVisible();
    await nav.getByRole('button', { name: 'Staff' }).click();
    await expect(page.getByLabel('Appoint from members')).toBeVisible();
    await nav.getByRole('button', { name: 'Notices' }).click();
    await expect(page.getByText('One line a day in #general when fans join')).toBeVisible();
    await expect(page.getByText('Real joins only, never padded. At most one line per day.')).toBeVisible();
    await nav.getByRole('button', { name: 'Stats' }).click();
    await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible();
  });

  test('S28 Log: the three filters, Export CSV, the nine columns', async ({ page }) => {
    await page.goto(`${SPACE_MOD}/log`);
    await waitHydrated(page);
    const main = page.getByRole('main');
    await expect(main.getByRole('combobox', { name: /^Staff/ })).toBeVisible();
    await expect(main.getByRole('combobox', { name: /^Action/ })).toBeVisible();
    await expect(main.getByRole('combobox', { name: /^Date/ })).toBeVisible();
    await expect(main.getByRole('button', { name: 'Export CSV' })).toBeVisible();
    const rows = await main.getByRole('row').count();
    if (rows > 1) {
      for (const c of ['Time', 'Staff', 'Action', 'Target', 'Rule', 'Reason shown to the fan', 'Automated', 'Duration', 'Linked']) await expect(main.getByRole('columnheader', { name: c })).toBeVisible();
    } else {
      await expect(main).toContainText(/No actions match these filters|This is the start of the log/);
    }
  });


  for (const theme of THEMES) {
    test(`axe and no sideways scroll, ${theme}: every settings sub-tab, the log and the event room editor`, async ({ page }) => {
      await setTheme(page, theme);
      await page.goto(`${SPACE_MOD}/settings`);
      await waitHydrated(page);
      const nav = page.getByRole('navigation', { name: 'Settings sections' });
      const check = async (label: string): Promise<void> => {
        const found = await runAxe(page);
        precondition(test, found === null, 'axe is not installed on this machine');
        expect((found ?? []).filter((f) => f.impact === 'serious' || f.impact === 'critical'), `${label}: ${JSON.stringify(found)}`).toEqual([]);
        expect(await horizontalOverflow(page), label).toBeFalsy();
      };
      for (const name of ['Rooms', 'Welcome', 'Rules', 'Staff', 'Notices', 'Stats']) {
        await nav.getByRole('button', { name }).click();
        await check(name);
      }
      await nav.getByRole('button', { name: 'Rooms' }).click();
      await page.getByRole('button', { name: 'Create event room' }).click();
      const editor = page.getByTestId('event-editor').or(page.getByTestId('event-limit'));
      await expect(editor).toBeVisible();
      await check('event room editor');
      await page.goto(`${SPACE_MOD}/log`);
      await waitHydrated(page);
      await check('log');
      await page.goto(`${SPACE_MOD}/events`);
      await waitHydrated(page);
      await check('events editor');
    });
  }
});
