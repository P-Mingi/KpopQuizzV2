// UX-1 T9 (prototype C, "Passport invite"): a guest who already played on this browser gets the "On this device" card
// on /me ("Keep these 2 quizzes, sign in"); without runs, the invitation of today with "Play today's quiz".
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ href, children, prefetch: _p, ...rest }: { href: string; children: React.ReactNode; prefetch?: boolean }) => h('a', { href, ...rest }, children) }));
vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string, className: p.className as string }) }));
vi.mock('./guest-islands', () => ({ PassportGuestSignIn: () => h('button', null, 'Sign in'), GuestDevice: () => h('i', { 'data-guest-device': '' }) }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => () => {} }));

import { GuestDeviceCard, DEVICE_LEAD, DEVICE_SMALL } from './guest-device';
import { TODAY_QUIZ_HREF, UxPassportGuest } from './passport-guest';

import type { DeviceRuns } from '@/lib/ux-v1/p10/device-runs';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

// the prototype's example values
const RUNS: DeviceRuns = {
  plays: 2,
  more: false,
  best: { score: 3, max: 3 },
  recent: [
    { title: 'NCT 127: The Sticker Era', slug: 'synthetic-one', score: 3, max: 3 },
    { title: 'ENHYPEN debut and beyond quiz', slug: 'synthetic-two', score: 2, max: 3 },
  ],
};

describe('the "On this device" card', () => {
  const html = renderToStaticMarkup(h(GuestDeviceCard, { runs: RUNS }));

  it('the prototype words and figures, in order: lead, ON THIS DEVICE, 2 quizzes played, 3/3 best, the runs, the button, the line', () => {
    expect(DEVICE_LEAD).toBe('Keep your scores, streak, badges and rank title in one place.');
    expect(DEVICE_SMALL).toBe('No password. Google, Discord or email link.');
    expect(html.startsWith(`<div class="kq-c kqc-gdev"><p class="kqc-gdev-lead">${DEVICE_LEAD}</p><section class="kqc-dev" aria-labelledby="kqc-dev-h"><h2 id="kqc-dev-h" class="kqc-dev-h"><span>On this device</span><svg`)).toBe(true);
    expect(html).toContain('<div class="kqc-dstats"><div><b>2</b><span>quizzes played</span></div><div><b>3/3</b><span>best</span></div></div>');
    expect(html).toContain('<div class="kqc-drow"><span>NCT 127: The Sticker Era</span><b>3/3</b></div><div class="kqc-drow"><span>ENHYPEN debut and beyond quiz</span><b>2/3</b></div>');
    expect(html).toContain(`<button type="button" class="kqc-btn kqc-btn-p h48 kqc-keep" aria-haspopup="dialog">Keep these 2 quizzes, sign in</button><p class="kqc-gdev-small">${DEVICE_SMALL}</p></section></div>`);
  });

  it('no "XP pending": a claim credits no XP, so two figures only', () => {
    expect(html).not.toMatch(/XP/);
    expect(html.match(/<div><b>/g)).toHaveLength(2);
  });

  it('the device icon is the prototype one at 16 px', () => {
    expect(html).toMatch(/<svg[^>]*class="kq-ic"[^>]*width="16"[^>]*height="16"/);
    expect(html).toContain('<rect x="6" y="2.5" width="12" height="19" rx="2.5"></rect><path d="M11 18h2"></path>');
  });
});

describe('the guest passport', () => {
  it('kpopquiz.org: "Play today\'s quiz" to /daily/play, then the card slot inside the invitation', () => {
    const html = renderToStaticMarkup(h(UxPassportGuest));
    expect(TODAY_QUIZ_HREF).toBe('/daily/play');
    expect(html).toContain('<a href="/daily/play" class="ux-lnk">Play today&#x27;s quiz<svg');
    expect(html).not.toContain('Play a quiz first');
    expect(html).toMatch(/<\/a><\/div><i data-guest-device=""><\/i><\/section>/);
    // the server lead stays the invitation's
    expect(html).toContain('<p class="p10-gst-lead">Keep your scores, streak, badges and rank title in one place. Free, and no password: sign in with Google, Discord or an email link.</p>');
  });

  it('a world site keeps its invitation: "Play a quiz first" to /daily, no card', () => {
    const html = renderToStaticMarkup(h(UxPassportGuest, { words: { guestTitle: 'Your synthetic passport', guestLead: 'Synthetic lead.' } }));
    expect(html).toContain('<a href="/daily" class="ux-lnk">Play a quiz first<svg');
    expect(html).not.toContain('data-guest-device');
  });
});

describe('the wiring', () => {
  it('the island is loaded behind next/dynamic with the guest passport\'s other island', () => {
    expect(read('./guest-islands.tsx')).toContain("export const GuestDevice = dynamic(() => import('./guest-device').then((m) => m.GuestDevice));");
  });

  it('the card asks only when this browser already has its id, and trusts only the route\'s shape', () => {
    const src = read('./guest-device.tsx');
    expect(src).toContain('if (!peekAnonId()) return;');
    expect(src).toContain("fetch(`${BASE_PATH}/api/claim-runs`, { credentials: 'include', cache: 'no-store' })");
    expect(src).toContain('isDeviceRuns(d) && d.plays > 0');
    expect(src).toContain("action: { id: KEEP_ACTION }");
    expect(src).toContain("analytics.claimFunnel('shown', 'passport');");
    expect(src).toContain("analytics.claimFunnel('started', 'passport');");
  });

  it('back on /me signed in, the passport actions resume the keep once (owner "server" only)', () => {
    const src = read('./passport-actions.tsx');
    expect(src).toContain("if (owner !== 'server' || !takePendingAction(KEEP_ACTION)) return;");
    expect(src).toContain('void keepDeviceRuns().then((out) => {');
    expect(src).toContain("analytics.claimFunnel('completed', 'passport', { moved: out.moved });");
    expect(src).toContain('toast(keptToast(out.moved));');
    expect(src).toContain('router.refresh();');
  });

  it('the CSS: the prototype values, the card in place of the lead and buttons', () => {
    const css = read('../../../styles/kpop/proto-c.css');
    for (const rule of [
      'html.ux-v1 .p10-gst:has(.kqc-gdev) > .p10-gst-lead, html.ux-v1 .p10-gst:has(.kqc-gdev) > .p10-gst-acts { display: none; }',
      'html.ux-v1 .p10-gst:has(.kqc-gdev) .p10-gst-msc { width: 84px; height: auto; margin: 0 auto 10px; }',
      'html.ux-v1 .p10-gst:has(.kqc-gdev) .p10-gst-h { font-size: 24px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.12; margin: 4px 0 8px; }',
      'html.ux-v1 .kq-c .kqc-gdev-lead { font-size: 14.5px; line-height: 1.55; color: var(--c-ink-3); margin: 0; }',
      'html.ux-v1 .kq-c .kqc-dev { text-align: left; background: var(--c-card); border: 1px solid var(--c-dev-line); border-radius: 16px; padding: 16px; margin-top: 18px; line-height: normal; }',
      'html.ux-v1 .kq-c .kqc-dev-h { display: flex; justify-content: space-between; align-items: center; font-size: 13px; font-weight: 700; color: var(--c-muted); text-transform: uppercase; letter-spacing: .06em; margin: 0; line-height: normal; }',
      'html.ux-v1 .kq-c .kqc-dstats > div { background: var(--c-cell); border-radius: 12px; padding: 10px 8px; text-align: center; }',
      'html.ux-v1 .kq-c .kqc-dstats b { display: block; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; color: var(--c-ink); }',
      'html.ux-v1 .kq-c .kqc-drow { display: flex; justify-content: space-between; gap: 10px; font-size: 14.5px; padding: 9px 0; border-bottom: 1px solid var(--c-line); color: var(--c-ink); }',
      'html.ux-v1 .kq-c .kqc-keep { width: 100%; margin-top: 14px; }',
      'html.ux-v1 .kq-c .kqc-gdev-small { font-size: 13px; color: var(--c-muted); margin: 10px 0 0; text-align: center; }',
    ]) expect(css).toContain(rule);
    expect(css).toContain('html.ux-v1 .kq-c.kqc-gdev { --c-dev-line: #E6E0D7;');
  });
});
