'use client';

// KpopCards CARDS-UPGRADE-1, lane C (NET_CARDS_RHYTHM): the browser tells the server its zone (decision D-8), once per page visit, from the shell. The server keeps the
// stored zone when it changed less than 20 hours ago and answers without an error, so a second tab or a trip never breaks anything. Fire and forget.
import { useCallback, useEffect, useRef, useState } from 'react';

import { isApiError } from '@/lib/kpopcards/contract';
import { localZone } from '@/lib/cards/local-time';
import { newKey } from '@/lib/kpopcards/registry';
import { INVITE } from '@/lib/kpopcards/upgrade-contract';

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
/** A waiting invite is dropped after this long (review R3-3): a later sign-in in the same browser, by anyone, never acts on an old link. */
export const PENDING_INVITE_MS = 24 * 60 * 60 * 1000;

/** What the landing page leaves in this browser: the code and the nickname of the link (both public, on the page), when, and whether to ask first. */
export interface PendingInvite { code: string; nick: string; at: number; ask: boolean }

/** The landing page keeps the link in this browser while a visitor signs in (`ask` false: they pressed "Sign in to add") or opens a free pack (`ask`
 *  true: the friendship waits for a tap once they are signed in). */
export function setPendingInvite(code: string, nick: string, ask: boolean, now: number = Date.now()): void {
  const v: PendingInvite = { code, nick, at: now, ask };
  try { localStorage.setItem(PENDING_INVITE_KEY, JSON.stringify(v)); } catch { /* private mode */ }
}

/** The waiting invite stored as `raw`, or null when there is none, it is not one, or it is older than PENDING_INVITE_MS (or from the future). Pure. */
export function readPendingInvite(raw: string | null, now: number): PendingInvite | null {
  if (!raw) return null;
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return null; }
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.code !== 'string' || typeof o.nick !== 'string' || typeof o.at !== 'number' || typeof o.ask !== 'boolean') return null;
  if (!new RegExp(INVITE.codePattern).test(o.code)) return null;
  if (o.at > now || now - o.at > PENDING_INVITE_MS) return null;
  return { code: o.code, nick: o.nick, at: o.at, ask: o.ask };
}

function dropPending(): void {
  try { localStorage.removeItem(PENDING_INVITE_KEY); } catch { /* private mode */ }
}

/** Once the visitor is signed in, in the shell. An invite of the sign-in button is made at once; an invite of the free pack is returned as `ask`, for
 *  the shell to show with Add and Not now. Either way the waiting entry is dropped after one answer (but a dropped connection), and an old or broken one
 *  is dropped unread. Off (NET_CARDS_INVITES), nothing is read and `ask` stays null. */
export function usePendingInvite(signedIn: boolean, onDone: (friend: string) => void): { ask: PendingInvite | null; accept: () => void; dismiss: () => void } {
  const flags = useUpgrade();
  const kcu = useUpgradeApi();
  const ran = useRef(false);
  const cb = useRef(onDone);
  cb.current = onDone;
  const [ask, setAsk] = useState<PendingInvite | null>(null);
  const send = useCallback((code: string): void => {
    if (!kcu) return;
    void kcu.inviteAccept({ key: newKey(), code }).then((r) => {
      if (isApiError(r) && r.error === 'server') return;
      dropPending();
      setAsk(null);
      if (!isApiError(r) && !r.already) cb.current(r.friend);
    });
  }, [kcu]);
  useEffect(() => {
    if (!flags.invites || !kcu || !signedIn || ran.current) return;
    let raw: string | null = null;
    try { raw = localStorage.getItem(PENDING_INVITE_KEY); } catch { /* private mode */ }
    if (!raw) return;
    ran.current = true;
    const p = readPendingInvite(raw, Date.now());
    if (!p) { dropPending(); return; }
    if (p.ask) setAsk(p);
    else send(p.code);
  }, [flags.invites, kcu, signedIn, send]);
  const accept = useCallback((): void => { if (ask) send(ask.code); }, [ask, send]);
  const dismiss = useCallback((): void => { dropPending(); setAsk(null); }, []);
  return { ask, accept, dismiss };
}
