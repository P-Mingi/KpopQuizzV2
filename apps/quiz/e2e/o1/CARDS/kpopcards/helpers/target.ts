import type { Page } from '@playwright/test';
import { openApp } from './app';
import { openProto } from './proto';
import { openControls } from './screens';

/** KC_TARGET=app (default) or proto: the journeys run on the app, and on the prototype to prove the spec itself. */
export const TARGET = (process.env.KC_TARGET || 'app') as 'app' | 'proto';

const HASH: Record<string, string> = { '': 'lobby', '/collection': 'collection', '/missions': 'missions', '/ranking': 'ranking', '/help': 'help' };

export async function go(page: Page, sub = '', opts: { state?: string } = {}) {
  if (TARGET === 'proto') {
    await openProto(page, HASH[sub] || 'lobby');
  } else {
    await openApp(page, sub, opts);
  }
}

/** The prototype's "Prototype controls" (force golden, Gold, Full Art, guest...). On the app the dev fixture installs them as
 *  window.__kcMock (forceGolden, forceRarity, forceFullArt, ...), which is what the harness calls. */
export async function control(page: Page, id: string) {
  if (TARGET === 'proto') {
    await openControls(page);
    await page.click('#' + id);
    await page.evaluate(() => scrollTo(0, 0));
    return;
  }
  await page.evaluate((cid) => {
    const m = (window as unknown as { __kcMock?: Record<string, (...a: unknown[]) => unknown> }).__kcMock;
    if (!m) throw new Error('window.__kcMock is missing (dev fixture mode?)');
    if (cid === 'force-golden') m.forceGolden?.();
    else if (cid === 'force-ur') m.forceRarity?.('UR');
    else if (cid === 'force-l') m.forceFullArt?.();
    else if (cid === 'cap-39') m.useTimerUpTo?.(39);
    else if (cid === 'dle-win') m.addDleWin?.();
    else throw new Error('no __kcMock control for ' + cid);
  }, id);
}

export async function packs(page: Page): Promise<number> {
  return Number((await page.locator('#w-packs').textContent())?.trim());
}
export async function shards(page: Page): Promise<number> {
  return Number((await page.locator('#w-shards').textContent())?.replace(/\D/g, ''));
}

/** The parts of the opening. The app has had its own opening since CARDS-DESIGN-2 (components/cards/v7-opening.tsx); the prototype keeps its ids. */
export const OPENING = TARGET === 'proto'
  ? { root: '#ov', title: '#ov-step', pack: '#opk', skip: '#ov-skip:not([hidden])', done: '#ov-add', signIn: '#ov-in', cards: '.fan .fc', pile: '.pile',
    parts: ['.ov-top', '.ov-top button', '#opk', '.pile', '.pile .card', '.pulled', '.pulled .slot', '.fan .fc .card', '.ov-actions button', '.ov-hint'] }
  : { root: '.kcu-v7', title: '.v7-path', pack: '.v7-packzone', skip: '.v7-ctrls .v7-ghost', done: '.v7-sum-act button:text-is("Done")', signIn: '.v7-sum-act .v7-btn-primary', cards: '.v7-sc', pile: '.v7-pile',
    parts: ['.v7-hud', '.v7-hud button', '.v7-pill', '.v7-packzone', '.v7-pile', '.v7-pile .card', '.v7-tray', '.v7-tray .card', '.v7-label', '.v7-hint', '.v7-ctrls button', '.v7-sum-title', '.v7-tot', '.v7-sum-prog a', '.v7-sc .card', '.v7-sum-act button', '.v7-sum-extra a'] };

/** The rarity codes of the summary, in the order of the screen. */
export async function summaryRarities(page: Page): Promise<(string | undefined)[]> {
  if (TARGET === 'proto') return page.$$eval('.fan .fc .card', (els) => els.map((e) => (e.className.match(/\br-(C|U|R|SR|UR|L)\b/) || [])[1]));
  const code: Record<string, string> = { Standard: 'C', Stage: 'U', Holo: 'R', Era: 'SR', Gold: 'UR', 'Full Art': 'L' };
  const names = await page.$$eval('.v7-sc', (els) => els.map((e) => (e.getAttribute('aria-label') || '').split(', ')));
  return names.map((parts) => code[parts.find((p) => p in code) ?? '']);
}

/** From the lobby: tear the pack, Reveal all, wait for the summary. */
export async function finishOpening(page: Page) {
  await page.waitForSelector(OPENING.pack, { state: 'visible' });
  await page.waitForTimeout(TARGET === 'proto' ? 0 : 1500);
  await page.click(OPENING.pack);
  await page.waitForSelector(OPENING.skip, { state: 'visible' });
  await page.waitForTimeout(1200);
  await page.click(OPENING.skip);
  await page.waitForSelector(`${OPENING.done}, ${OPENING.signIn}`, { state: 'visible', timeout: 20_000 });
  await page.waitForTimeout(1500);
}
