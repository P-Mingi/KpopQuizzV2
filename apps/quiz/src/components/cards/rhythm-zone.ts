'use client';

// KpopCards CARDS-UPGRADE-1, lane C (NET_CARDS_RHYTHM): the browser tells the server its zone (decision D-8), once per page visit, from the shell. The server keeps the
// stored zone when it changed less than 20 hours ago and answers without an error, so a second tab or a trip never breaks anything. Fire and forget.
import { useEffect, useRef } from 'react';

import { isApiError } from '@/lib/kpopcards/contract';
import { localZone } from '@/lib/cards/local-time';
import { newKey } from '@/lib/kpopcards/registry';

import { useUpgrade, useUpgradeApi } from './use-upgrade';

export const ZONE_SENT_KEY = 'kc:zone-sent';

/** Posts the browser's zone to POST /api/cards/zone when the rhythm is on and the player is signed in. `onChanged` runs when the server took a new zone (the days moved). */
export function useZonePost(signedIn: boolean, onChanged: () => void): void {
  const flags = useUpgrade();
  const kcu = useUpgradeApi();
  const sent = useRef(false);
  const cb = useRef(onChanged);
  cb.current = onChanged;
  useEffect(() => {
    if (!flags.rhythm || !kcu || !signedIn || sent.current) return;
    sent.current = true;
    const tz = localZone();
    let last: string | null = null;
    try { last = sessionStorage.getItem(ZONE_SENT_KEY); } catch { /* private mode */ }
    if (last === tz) return;
    void kcu.zone({ tz }).then((r) => {
      if (isApiError(r)) return;
      try { sessionStorage.setItem(ZONE_SENT_KEY, tz); } catch { /* private mode */ }
      if (r.changed) cb.current();
    });
  }, [flags.rhythm, kcu, signedIn]);
}

/* ------------------------------------------------------------------ the invite a visitor left waiting (rhythm-invite-landing.tsx) */

export const PENDING_INVITE_KEY = 'kc:invite-pending';

/** The landing page keeps the code of the link in this browser while a visitor opens a pack or signs in. A code is public (it is in the link); nothing else is kept. */
export function setPendingInvite(code: string): void {
  try { localStorage.setItem(PENDING_INVITE_KEY, code); } catch { /* private mode */ }
}

/** Once the visitor is signed in, in the shell: the friendship the link promised is made once, then the code is dropped (on any answer but a dropped connection). */
export function usePendingInvite(signedIn: boolean, onDone: (friend: string) => void): void {
  const flags = useUpgrade();
  const kcu = useUpgradeApi();
  const ran = useRef(false);
  const cb = useRef(onDone);
  cb.current = onDone;
  useEffect(() => {
    if (!flags.invites || !kcu || !signedIn || ran.current) return;
    let code: string | null = null;
    try { code = localStorage.getItem(PENDING_INVITE_KEY); } catch { /* private mode */ }
    if (!code) return;
    ran.current = true;
    void kcu.inviteAccept({ key: newKey(), code }).then((r) => {
      if (isApiError(r) && r.error === 'server') return;
      try { localStorage.removeItem(PENDING_INVITE_KEY); } catch { /* private mode */ }
      if (!isApiError(r) && !r.already) cb.current(r.friend);
    });
  }, [flags.invites, kcu, signedIn]);
}
