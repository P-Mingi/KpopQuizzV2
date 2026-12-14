// UX-2 C: Continue playing on kpopquiz.org is one row (the newest run): thumbnail, title, a bar of answered over total, "Question n of total" and "Resume".
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string }) }));

const run = { slug: 'do-you-know-enhypen-memes', title: 'Do you know Enhypen memes?', groupSlug: 'enhypen', answered: 3, total: 10, score: 2 };

describe('ContinueOne', () => {
  it('shows the next question, a bar at answered over total, and Resume on one link to the saved question', async () => {
    const { ContinueOne } = await import('./continue-playing');
    const html = renderToStaticMarkup(h(ContinueOne, { run }));
    expect(html).toContain('Continue playing');
    expect(html).toContain('Question 4 of 10');
    expect(html).toContain('width:30%');
    expect(html).toContain('>Resume<');
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).not.toMatch(new RegExp('[\\u2013\\u2014\\u2026]'));
  });
  it('the server render of the island is its empty slot: the run is read on the device', async () => {
    const { ContinuePlaying } = await import('./continue-playing');
    expect(renderToStaticMarkup(h(ContinuePlaying))).toBe('<div class="kqh-cont-slot"></div>');
  });
});
