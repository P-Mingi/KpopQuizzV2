import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { IconMark } from './icon-mark';

const cfg = { mode: 'png', icon: 'idol', circle: true, color: 'k' } as const;
const draw = (png: string | null): string => renderToString(h(IconMark, { cfg, png, state: 'done', size: 64, glyph: 32, slot: 'today-kpopdle' }));

describe('the Kpopdle PNGs with brand characters', () => {
  it.each(['icon/kpopdle-idol', 'icon/today-kpopdle'])('hub/%s is never drawn: the magnifying glass takes its place', (folder) => {
    const html = draw(`https://x.test/storage/v1/object/public/assets/hub/${folder}/a-96.webp`);
    expect(html).toContain('/art/home/todays-idol.svg');
    expect(html).not.toContain('a-96.webp');
    expect(html).not.toContain('<img');
  });
  it('a PNG of another folder is drawn as before', () => {
    expect(draw('https://x.test/storage/v1/object/public/assets/hub/icon/k-group/a-96.webp')).toContain('a-96.webp');
  });
});
