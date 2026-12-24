// CM-ADS: a page that can carry ads must reach a community page with a real document load. The AdSense script a quiz page put in the head
// stays there through a client-side navigation, so a plain link would keep ads (and their requests) alive on a page that must have none.
// Pure, no imports beyond the base-path constant, so the nav, the footer, the bell and the islands share one decision.
//
// Community paths: /community and everything under it (the route registry row `/community/**`). Links inside the community may stay client-side:
// no ad script runs there. The decision is on only with the public flag (the navigation is client code; off, every link is today's next/link
// and the page HTML does not change by a byte).

import { withClientBase } from '@/lib/site/client-base-path';

/** True for `/community`, `/community/...`, `/community?...` and `/community#...` (a site path, no origin). */
export function isCommunityHref(href: string): boolean {
  if (!href.startsWith('/community')) return false;
  const next = href.charAt('/community'.length);
  return next === '' || next === '/' || next === '?' || next === '#';
}

/** The public twin of NET_COMMUNITY, read with the full `process.env.NAME` so Next inlines it in client code. Off: no link changes. */
export function docLoadOn(): boolean {
  const v = process.env.NEXT_PUBLIC_NET_COMMUNITY;
  return v === '1' || v === 'true';
}

/** What a link to `href` renders as: a plain anchor (real load, base path added by hand) or the client-side next/link. */
export type LinkPlan = { readonly kind: 'anchor'; readonly href: string } | { readonly kind: 'link' };

export function linkPlan(href: unknown, on: boolean = docLoadOn()): LinkPlan {
  if (on && typeof href === 'string' && isCommunityHref(href)) return { kind: 'anchor', href: withClientBase(href) };
  return { kind: 'link' };
}

/**
 * Programmatic navigation: a community href is a real load (window.location.assign), anything else goes through `push` (router.push or replace).
 * Returns true when it did the document load itself.
 */
export function goDocAware(href: string, push: (href: string) => void, on: boolean = docLoadOn()): boolean {
  const plan = linkPlan(href, on);
  if (plan.kind === 'anchor') {
    window.location.assign(plan.href);
    return true;
  }
  push(href);
  return false;
}
