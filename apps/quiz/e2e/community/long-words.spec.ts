// CM-1b UX3: a 60 character word and a long URL in a post title, the post body and a card title never widen the page at 390 px.
// Self-contained: the real `cm.css` is injected into a static page, so the spec needs no server, no database and no secret.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';

const CSS = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../src/styles/community/cm.css'), 'utf8');
const WORD = 'A'.repeat(60);
const URL = `https://example.test/${'path-segment/'.repeat(8)}index.html?utm=${'x'.repeat(40)}`;

test.use({ viewport: { width: 390, height: 844 } });

test('long words and URLs stay inside a 390 px viewport', async ({ page }) => {
  await page.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>
    :root { --ux-text: 720px; --ux-ink: #111; --ux-muted: #666; } body { margin: 0; padding: 0 16px; font-family: sans-serif; }
    ${CSS}
  </style></head><body><main class="cm-page">
    <article class="cm-post"><h1 id="t">${WORD} ${URL}</h1>
      <div class="cm-prose" id="p"><p>${WORD}</p><p><a href="${URL}">${URL}</a></p><p>${URL}</p></div></article>
    <a class="cm-post-row" href="#"><span class="cm-post-title" id="row">${WORD}${WORD}</span></a>
    <div class="cm-card" id="card"><span class="cm-h3" id="h3">${URL}</span></div>
  </main></body></html>`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  for (const id of ['t', 'p', 'row', 'card', 'h3']) {
    const box = await page.locator(`#${id}`).boundingBox();
    expect(box, id).not.toBeNull();
    expect(box!.x, id).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, id).toBeLessThanOrEqual(width);
  }
});
