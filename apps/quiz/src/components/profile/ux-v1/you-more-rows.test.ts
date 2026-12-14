// UX-1 T5 (prototype C): Community and Leaderboard left the kpopquiz.org phone bar, so the You page (/me, guest and signed in)
// carries them as two rows under "More", shown up to 900 px where the bar is.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h('a', { href, ...rest }, children) }));
vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string }) }));
// UX-1 T9: the guest passport has a second island, the "On this device" card (renders nothing on the server).
vi.mock('./guest-islands', () => ({ PassportGuestSignIn: () => h('button', null, 'Sign in'), GuestDevice: () => null }));

import { UxPassportGuest } from './passport-guest';
import { YouMoreRows } from './you-more-rows';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe('YouMoreRows', () => {
  const html = renderToStaticMarkup(h(YouMoreRows));

  it('"More", then Community and Leaderboard with the prototype words, two real links', () => {
    expect(html).toMatch(/^<section class="kq-c kqc-youmore" aria-labelledby="kqc-youmore-h"><h2 id="kqc-youmore-h" class="kqc-seclab">More<\/h2>/);
    const rows = [...html.matchAll(/<a href="([^"]+)" class="kqc-row"><span class="kqc-av kqc-av-pink" aria-hidden="true"><svg[^>]*>.*?<\/svg><\/span><span class="kqc-grow"><span class="kqc-t1">([^<]+)<\/span><span class="kqc-sub">([^<]+)<\/span><\/span><svg[^>]*class="kq-ic kqc-chev"/g)]
      .map((m) => [m[1], m[2], m[3]]);
    expect(rows).toEqual([
      ['/community', 'Community', 'Debates and fan posts'],
      ['/leaderboard', 'Leaderboard', 'Fandoms, players and creators'],
    ]);
  });

  it('shows up to 900 px only (the computer bar keeps both links)', () => {
    const css = read('../../../styles/kpop/proto-c.css');
    expect(css).toContain('html.ux-v1 .kqc-youmore { display: none; }');
    expect(css).toMatch(/@media \(max-width: 900px\) \{\n\s+html\.ux-v1 \.kqc-youmore \{ display: block; margin: 8px 0 4px; \}/);
  });
});

describe('the You page', () => {
  it('the guest invitation takes the rows under it; without them it is the page it was', () => {
    const plain = renderToStaticMarkup(h(UxPassportGuest));
    expect(plain).not.toContain('kqc-youmore');
    const withRows = renderToStaticMarkup(h(UxPassportGuest, { more: h(YouMoreRows) }));
    expect(withRows.indexOf('p10-gst')).toBeLessThan(withRows.indexOf('kqc-youmore'));
    expect(withRows).toContain('href="/community"');
  });

  it('/me passes the rows on kpop, to the guest and to the signed-in passport (above its tabs)', () => {
    const me = read('../../../app/(site)/me/page.tsx');
    expect(me).toContain("return <UxPassportGuest more={SITE_ID === 'kpop' ? <YouMoreRows /> : null} />;");
    expect(me).toContain("const more = SITE_ID === 'kpop' ? <YouMoreRows /> : null;");
    const passport = read('./passport.tsx');
    expect(passport).toContain('{p.more ? <>{p.more}<PassportTabs items={tabs} panels={panels} /></> : <PassportTabs items={tabs} panels={panels} />}');
  });
});
