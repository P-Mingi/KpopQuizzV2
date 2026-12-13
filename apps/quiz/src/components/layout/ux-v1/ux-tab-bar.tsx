'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Icon } from '@/components/ux-v1/icon';
import { useUxMe } from '@/components/ux-v1/use-ux-me';
import dynamic from 'next/dynamic';

import { COMMUNITY_DOT, activeTab, tabItemsFor } from '@/lib/ux-v1/a0/nav';

// COMMUNITY-1: the unread dot of Community (its own chunk, never loaded with NEXT_PUBLIC_NET_COMMUNITY off).
// The condition is the inlined env itself, so the build drops the import() with the flag off.
const CommunityDot = (process.env.NEXT_PUBLIC_NET_COMMUNITY === '1' || process.env.NEXT_PUBLIC_NET_COMMUNITY === 'true') ? dynamic(() => import('@/components/community/cm/nav-dot'), { ssr: false }) : null;

/**
 * Mobile tab bar (16.5 / 17.1): Home, Quizzes, Blindtest, Community, You; 64px +
 * safe area, shown up to 900px by CSS (phones and tablets in portrait: A0 fix 6). The
 * active icon sits in a pink-soft pill.
 * Every tab is a real <a href> and follows it, "You" included: a guest lands on the
 * passport invitation (P10, /me signed out; prototype `go('you')` for every visitor).
 */
export function UxTabBar(): React.ReactElement {
  // The signed-in username (the shared /api/auth/me read, null on the server and while loading):
  // "You" lights on a profile page only when it is one's own (KQ-FIX-1 P8).
  const me = useUxMe();
  const active = activeTab(usePathname() || '/', undefined, undefined, undefined, me?.profile?.username ?? null);

  return (
    <nav className="ux-tabbar ux-chrome" aria-label="Main mobile">
      <div className="ux-tabbar-in">
        {tabItemsFor().map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className="ux-tab"
            aria-current={active === t.key ? 'page' : undefined}
          >
            <span className="ux-tpill"><Icon name={t.icon} /></span>
            {t.label}
            {CommunityDot && COMMUNITY_DOT && t.key === 'community' ? <CommunityDot /> : null}
          </Link>
        ))}
      </div>
    </nav>
  );
}
