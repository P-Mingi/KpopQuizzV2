// COMMUNITY-1, lane C (CMC): shared pieces of the community specs. They run against o1-dev in S3 (PLAYWRIGHT_BASE_URL), on a build with
// NET_COMMUNITY and NEXT_PUBLIC_NET_COMMUNITY on, after the SQL is applied and the cast of plan 14.1 is seeded. Guest and read-only
// specs run anywhere the space exists; every spec that WRITES runs only with COMMUNITY_E2E_WRITES=1 and a signed-in storage state.
// COMMUNITY_E2E=1 marks a community run: a missing precondition (flag, session, seeded row, axe) then FAILS instead of skipping (run-mode.ts, CM-1b REG3).
// Only the invented handles of plan 14.1 and `mingi` appear. Never a real handle, never an email.
import fs from 'node:fs';

import { test as base, expect } from '@playwright/test';

import { AUTH_FILE } from '../ux-v1/helpers/env';

import type { Page } from '@playwright/test';

export const WRITES = process.env.COMMUNITY_E2E_WRITES === '1';
/** The space the specs read (kpopquiz.org/community/{SPACE}); the seed of S3 opens it. */
export const SPACE = process.env.COMMUNITY_E2E_SPACE ?? 'stray-kids';
export const HAS_AUTH = fs.existsSync(AUTH_FILE);
export const THEMES = ['light', 'dark'] as const;

export const test = base;
export { expect };

/** The pages of the community that exist on every build with the flag on. */
export const PATHS = {
  home: '/community',
  space: `/community/${SPACE}`,
  board: `/community/${SPACE}/posts`,
  about: `/community/${SPACE}/about`,
  requests: '/community/requests',
  welcome: '/community/welcome',
} as const;

export async function setTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript((t) => { try { localStorage.setItem('theme', t); } catch { /* blocked */ } }, theme);
}

/** The page answers 200 with the community flag on; a 404 means the flag or the seed is missing (the spec says so and skips). */
export async function open(page: Page, path: string): Promise<boolean> {
  const res = await page.goto(path, { waitUntil: 'domcontentloaded' });
  return res?.status() === 200;
}

/** No request of a community page goes to a GIF provider (plan 17.10): the browser talks to our origin only. */
export function watchProviderRequests(page: Page): string[] {
  const hits: string[] = [];
  page.on('request', (r) => { if (/klipy|giphy|tenor/i.test(new URL(r.url()).hostname)) hits.push(r.url()); });
  return hits;
}
