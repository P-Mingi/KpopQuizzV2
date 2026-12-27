'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { useUxMe } from '@/components/ux-v1/use-ux-me';

/**
 * COUTS-1: /u/<username> is an ISR page (3 hours). When its owner opens it and it shows less XP than they have now, the page
 * is made again and read again, so a player always sees their own passport up to date, and everyone after them does too. Renders nothing,
 * asks once per visit, and does nothing for a visitor.
 */
export function OwnPassportRefresh({ username, xp }: { username: string; xp: number }): null {
  const me = useUxMe();
  const router = useRouter();
  const asked = useRef(false);
  const mine = me?.profile && me.profile.username === username ? me.profile.xp : null;

  useEffect(() => {
    if (typeof mine !== 'number' || mine <= xp || asked.current) return;
    asked.current = true;
    fetch('/api/auth/refresh-passport', { method: 'POST', credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { refreshed?: boolean } | null) => { if (d?.refreshed) router.refresh(); })
      .catch(() => undefined);
  }, [mine, xp, router]);

  return null;
}
