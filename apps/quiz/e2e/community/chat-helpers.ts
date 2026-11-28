// COMMUNITY-1 lane B: shared helpers of the chat specs (e2e/community/chat-*.spec.ts, gifs.spec.ts). They run against o1-dev in S3 with the
// community flags on; writes only with COMMUNITY_E2E_WRITES=1 in the `access invite` test space of o1-dev. Nothing here needs a secret in the
// repo: the signed-in sessions are Playwright storage-state files that ORCH makes for the test fans (the invented handles of plan 14.1).
//
//   COMMUNITY_E2E_WRITES=1          allow writes (messages, reactions)
//   COMMUNITY_E2E_SPACE=/community/stray-kids    the space path of the site under test (the anime twin: /anime/community/lounge)
//   COMMUNITY_E2E_ROOM=general
//   COMMUNITY_E2E_STATE_A, _B       storage-state files of two members (hanbyul_skz, sol_moa)
//   COMMUNITY_E2E_STATE_NEW         a fan inside the 72 hours of the new-member window (jae_newbie)
//   COMMUNITY_E2E_STATE_STAFF       a moderator at aal2 (lucie_stay)
//   COMMUNITY_E2E_FLAGS=off         run the flag-off checks (every route 404) instead

import { expect, test } from '@playwright/test';

import { waitHydrated } from '../ux-v1/helpers/setup-page';

import type { Browser, BrowserContext, Page } from '@playwright/test';

export const WRITES = process.env.COMMUNITY_E2E_WRITES === '1';
export const FLAGS_OFF = process.env.COMMUNITY_E2E_FLAGS === 'off';
// COMMUNITY_E2E_SPACE is a slug (lane C's helpers) or a path; the anime twin passes /anime/community/<slug> through PLAYWRIGHT_BASE_URL.
const RAW_SPACE = process.env.COMMUNITY_E2E_SPACE ?? 'stray-kids';
export const SPACE = RAW_SPACE.startsWith('/') ? RAW_SPACE : `/community/${RAW_SPACE}`;
export const ROOM = process.env.COMMUNITY_E2E_ROOM ?? 'general';
export const ROOM_URL = `${SPACE}/chat/${ROOM}`;
export const STATES = {
  a: process.env.COMMUNITY_E2E_STATE_A, b: process.env.COMMUNITY_E2E_STATE_B,
  fresh: process.env.COMMUNITY_E2E_STATE_NEW, staff: process.env.COMMUNITY_E2E_STATE_STAFF,
} as const;

export const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } } as const;

/** Skips the file unless the flags are on and the needed sessions exist. */
export function needs(t: typeof test, ...keys: Array<keyof typeof STATES>): void {
  t.skip(FLAGS_OFF, 'flags are off in this run');
  for (const k of keys) t.skip(!STATES[k], `COMMUNITY_E2E_STATE_${k === 'fresh' ? 'NEW' : k.toUpperCase()} is not set`);
}

export async function as(browser: Browser, key: keyof typeof STATES, size: keyof typeof SIZES = 'desktop', scheme: 'light' | 'dark' = 'light'): Promise<{ ctx: BrowserContext; page: Page }> {
  const state = STATES[key];
  const ctx = await browser.newContext({ ...(state ? { storageState: state } : {}), viewport: SIZES[size], colorScheme: scheme, serviceWorkers: 'block' });
  return { ctx, page: await ctx.newPage() };
}

/** The message box (the attached GIF has its own text field, so `textbox` alone is ambiguous). */
export const composerBox = (page: Page) => page.getByTestId('composer').locator('textarea');

/**
 * Opens the room and waits until the page is the signed-in, hydrated one. The server HTML of a room is the same for everybody (the "Sign in" header, no
 * chat): the chat island and every handler (the GIF button among them) exist only after hydration and the viewer read. A click before that is lost,
 * which is how "Add a GIF" did not open the picker on a loaded machine. Navigation-bound waits get 30 s instead of the 5 s of a plain expect.
 */
export async function openRoom(page: Page): Promise<void> {
  await page.goto(ROOM_URL);
  await waitHydrated(page);
  await expect(page.getByTestId('chat-room')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('composer')).toBeVisible({ timeout: 30_000 });
}

/** A text nobody sent before (the duplicate rule would refuse a repeat). */
export const unique = (w = 'e2e'): string => `${w} ${Date.now().toString(36)} ${Math.random().toString(36).slice(2, 7)} about the stage`;

export async function send(page: Page, text: string): Promise<void> {
  const box = composerBox(page);
  await box.fill(text);
  await box.press('Enter');
}

/** The same checks axe makes that matter here, when `@axe-core/playwright` is not installed; with it, axe runs in full. */
export async function a11y(page: Page, scope = '[data-testid="chat-room"]'): Promise<void> {
  const pkg = '@axe-core/playwright';
  const mod = (await import(pkg).catch(() => null)) as { default: new (a: { page: Page }) => { include: (s: string) => { analyze: () => Promise<{ violations: Array<{ id: string; nodes: unknown[] }> }> } } } | null;
  if (mod) {
    const r = await new mod.default({ page }).include(scope).analyze();
    expect(r.violations.map((v) => `${v.id} x${v.nodes.length}`)).toEqual([]);
    return;
  }
  const bad = await page.evaluate((s) => {
    const root = document.querySelector(s); if (!root) return ['no root'];
    const out: string[] = [];
    for (const b of root.querySelectorAll('button, [role="button"]')) if (!(b.textContent ?? '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('aria-labelledby')) out.push(`button without a name: ${b.className}`);
    for (const i of root.querySelectorAll('img')) if (i.getAttribute('alt') === null) out.push('img without alt');
    for (const i of root.querySelectorAll('input:not([type=hidden]), textarea')) if (!i.getAttribute('aria-label') && !i.id && !i.closest('label')) out.push('field without a label');
    return out;
  }, scope);
  expect(bad).toEqual([]);
}

export { expect, test };
