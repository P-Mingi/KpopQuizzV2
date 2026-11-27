'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment } from 'react';

import { Icon } from '@/components/ux-v1/icon';
import { COMMUNITY_DOT, activeNav, navItemsFor } from '@/lib/ux-v1/a0/nav';

/**
 * Top-nav links (17.1): icon + label, Home first, the active item a filled pink
 * pill (38px, white 600) with aria-current="page". Client only for the active
 * state; usePathname resolves during the static render, so the HTML already
 * carries the right pill and every <a href>.
 *
 * Owner request (2026-09-27): room between the pills. An empty aria-hidden spacer
 * sits between two links (a0.css `.ux-lsp`: 8px, shrinking evenly when the right
 * cluster needs the room), so the gap is the largest that fits.
 */
// The Daily games badge (hub only): its own chunk, never loaded by a site without that tab.
const UxDailyBadge = dynamic(() => import('./ux-daily-badge'), { ssr: false });
// COMMUNITY-1: the unread dot of Community (its own chunk, never loaded with NEXT_PUBLIC_NET_COMMUNITY off).
// The condition is the inlined env itself, so the build drops the import() with the flag off.
const CommunityDot = (process.env.NEXT_PUBLIC_NET_COMMUNITY === '1' || process.env.NEXT_PUBLIC_NET_COMMUNITY === 'true') ? dynamic(() => import('@/components/community/cm/nav-dot'), { ssr: false }) : null;

export function UxNavLinks(): React.ReactElement {
  const active = activeNav(usePathname() || '/');
  return (
    <nav className="ux-links" aria-label="Main">
      {navItemsFor().map((it, i) => (
        <Fragment key={it.key}>
          {i > 0 && <span className="ux-lsp" aria-hidden="true" />}
          <Link href={it.href} data-nav={it.key} aria-current={active === it.key ? 'page' : undefined}>
            <Icon name={it.icon} />{it.label}
            {it.key === 'daily' ? <UxDailyBadge /> : null}
            {CommunityDot && COMMUNITY_DOT && it.key === 'community' ? <CommunityDot /> : null}
          </Link>
        </Fragment>
      ))}
    </nav>
  );
}
