import { test, expect } from '@playwright/test';
import { APP_BASE, APP_ROOT } from './helpers/env';
import { TARGET } from './helpers/target';

// UX-1 T4 (prototype B, T4): the lobby does not move while the wallet loads. The sum of the layout-shift entries without a recent input over the first
// 6 s after the load, at 390 x 844 and 1440 x 900, for a visitor and for the fixture's example player. A signed-in player's browser holds a Supabase
// session cookie, which is what the head hint reads (KcStateHint): the test sets one under a project name no Supabase client reads, so only the hint sees it.
const observe = (): void => {
  const w = window as unknown as { __kcCls: number };
  w.__kcCls = 0;
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__kcCls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
};

for (const who of ['guest', 'example'] as const) {
  for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    test(`UX-1 T4: the lobby CLS stays under 0.05 while the wallet loads, ${who === 'guest' ? 'a visitor' : 'a signed-in player'} at ${vp.width} px (app only)`, async ({ page, context }) => {
      test.skip(TARGET === 'proto', 'the loading state is prototype B, not the v6 prototype');
      await page.setViewportSize(vp);
      if (who === 'example') await context.addCookies([{ name: 'sb-kc-e2e-auth-token', value: 'hint', url: APP_BASE }]);
      await page.addInitScript(observe);
      await page.goto(`${APP_BASE}${APP_ROOT}?kcstate=${who}`, { waitUntil: 'load', timeout: 120_000 });
      await page.waitForTimeout(6000);
      const cls = await page.evaluate(() => (window as unknown as { __kcCls: number }).__kcCls);
      expect(cls).toBeLessThan(0.05);
    });
  }
}
