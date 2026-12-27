'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useUnreadCount, refetchUnread } from '@/lib/notifications-store';
import { worldForPath, worldHref } from '@/lib/world';
import { useMe } from '@/lib/auth/use-me';

// Unread notification badge (Workstream M / O1). CLIENT island so the layout
// shell stays static/ISR. Renders nothing until it confirms the viewer is
// signed in. Reads the shared unread store (O1 item 5) so "mark all read",
// dismiss, and per-item read from the center update the bell instantly; refetches
// on mount, on tab focus, and on a slow backstop poll (no realtime channel).
const POLL_MS = 90_000;

export function NotificationBell(): React.ReactElement | null {
  const me = useMe();
  const signedIn = me === null ? null : !!me.profile;
  const unread = useUnreadCount();
  // Stay in-world: from Verse the bell opens /verse/notifications, from Play /notifications.
  const world = worldForPath(usePathname());

  useEffect(() => {
    if (!signedIn) return;
    void refetchUnread();
    const onVisible = (): void => { if (document.visibilityState === 'visible') void refetchUnread(); };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    // A hidden tab does not poll: coming back to it reads the count at once (onVisible).
    const t = window.setInterval(onVisible, POLL_MS);
    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(t);
    };
  }, [signedIn]);

  if (!signedIn) return null;

  return (
    <Link href={worldHref('/notifications', world)} aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'} style={{
      position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
      border: '1px solid var(--border)', color: 'var(--text-primary)', textDecoration: 'none',
    }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 01-3.46 0" />
      </svg>
      {unread > 0 && (
        <span style={{
          position: 'absolute', top: -2, right: -2, minWidth: 16, height: 16, padding: '0 4px',
          borderRadius: 9999, background: 'var(--brand-btn)', color: '#fff',
          fontSize: 9, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          fontVariantNumeric: 'tabular-nums',
        }}>{unread > 99 ? '99+' : unread}</span>
      )}
    </Link>
  );
}
