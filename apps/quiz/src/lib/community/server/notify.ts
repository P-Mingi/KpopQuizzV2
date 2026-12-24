// What a route does with the `effects` an RPC returns (FREEZE ruling 6): Realtime events and staff alerts, never the route's own guess.
// The Realtime sender is lane B's (`server/send.ts`: `dispatch` and `gifRemovedMessages`, request R7 of lane B). Without a test sink,
// every effect goes through that one sender. The sender never fails the write; every call here is wrapped as well.
// The heavy-case email waits for the 10 second undo window (`UNDO_WINDOW_SECONDS`), then sends unless the decision was undone.

import { after } from 'next/server';

import { SITE } from '@/lib/site/registry';

import { safetyMailOn } from '../flags';
import { UNDO_WINDOW_SECONDS } from '../types';

import { modAlert } from './discord';
import { noticeLinkMail, noticeMail, sendAlert, sendTo } from './email';
import { cmService } from './rpc';

import type { CmEffects, ModActResult } from '../contract.types';
import type { AlertInfo } from './email';

/** Run after the response when Next allows it (`after`), else right away (tests, scripts). Never throws. */
export function defer(fn: () => Promise<unknown>): void {
  const go = (): Promise<void> => fn().then(() => undefined, () => undefined);
  try {
    after(go);
  } catch {
    void go();
  }
}

/** What lane B's `send.ts` implements: one method per effect list. Every method is optional. */
export interface EffectSink {
  removed?(items: NonNullable<CmEffects['removed']>): Promise<void> | void;
  restored?(items: NonNullable<CmEffects['restored']>): Promise<void> | void;
  kicks?(items: NonNullable<CmEffects['kicks']>): Promise<void> | void;
  pings?(items: NonNullable<CmEffects['pings']>): Promise<void> | void;
  roomState?(items: NonNullable<CmEffects['room_state']>): Promise<void> | void;
  /** `gif_removed { p, id }` on each channel topic. */
  gifChannels?(channels: number[], gif: { p: string; id: string }): Promise<void> | void;
}

let sink: EffectSink = {};
let injected = false;
/** A test replaces the sender (null restores lane B's `dispatch`). */
export function useEffectSink(s: EffectSink | null): void {
  sink = s ?? {};
  injected = s !== null;
}
const hasSink = (): boolean => injected;

async function safe(fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
  } catch {
    /* a failed broadcast never fails the write */
  }
}

function safeSync(fn: () => void): void {
  try { fn(); } catch { /* an alert never fails the write */ }
}

/** Sends every effect and returns the alerts that were raised (already mailed when email is on). */
export async function applyEffects(e: CmEffects | undefined, opts: { gif?: { p: string; id: string }; spaceName?: string | null } = {}): Promise<void> {
  if (!e) return;
  if (!hasSink()) {
    try {
      const { dispatch, gifRemovedMessages } = await import('./send');
      const { kit } = await import('./chat-kit');
      const extra = e.gif_channels?.length && opts.gif ? gifRemovedMessages(e.gif_channels, { p: opts.gif.p as 'klipy' | 'fixture', id: opts.gif.id }) : [];
      await dispatch(e, extra, kit().loaders);
    } catch {
      /* the client catches up by seq */
    }
    await raiseAlerts(e, opts.spaceName ?? null);
    return;
  }
  if (e.removed?.length) await safe(() => sink.removed?.(e.removed!));
  if (e.restored?.length) await safe(() => sink.restored?.(e.restored!));
  if (e.kicks?.length) await safe(() => sink.kicks?.(e.kicks!));
  if (e.pings?.length) await safe(() => sink.pings?.(e.pings!));
  if (e.room_state?.length) await safe(() => sink.roomState?.(e.room_state!));
  if (e.gif_channels?.length && opts.gif) await safe(() => sink.gifChannels?.(e.gif_channels!.slice(0, 50), opts.gif!));
  await raiseAlerts(e, opts.spaceName ?? null);
}

/** Mails the staff alerts of an effects object (raid, lock, brigade, P0). Never throws; no mail unless the safety mail flag is on. */
export async function raiseAlerts(e: CmEffects, spaceName: string | null): Promise<void> {
  for (const a of e.alerts ?? []) {
    const info: AlertInfo = { kind: a.kind, space_name: spaceName, ref: a.ref };
    await safe(async () => {
      await sendAlert(info, siteOrigin(), SITE.brand.name);
    });
    // CM-7: the private Discord alert, no text and no handle, after the answer. It never changes the e-mail above and a failure is counted, never raised.
    safeSync(() => modAlert(a.kind, { ref: a.ref, space: spaceName }, siteOrigin()));
  }
}

function siteOrigin(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ?? `https://${SITE.domain}`;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Was the bundle undone? The audit view says so (`undone`, request D2); a bundle with no row at all counts as gone. */
export async function bundleUndone(actor: string, space: number | null, bundle: number, _target?: { type: string; id: string }): Promise<boolean> {
  const rows = (await cmService().call('cm_audit', { p_actor: actor, p_space: space, p_staff: actor, p_limit: 50 })).rows;
  const mine = rows.filter((r) => r.bundle_id === bundle);
  if (!mine.length) return true;
  return mine.some((r) => r.undone === true);
}

export interface NoticeEmailJob {
  actor: string;
  space: number | null;
  target: { type: string; id: string };
  result: Pick<ModActResult, 'notice_id' | 'notify_email' | 'target_user' | 'bundle_id'>;
  /** Test hook: do not sleep. */
  waitMs?: number;
}

/** Waits for the undo window, then mails the notice of a heavy case to its target. Returns whether a mail left. */
export async function sendNoticeEmailAfterUndo(job: NoticeEmailJob): Promise<boolean> {
  const r = job.result;
  if (!safetyMailOn() || !r.notify_email || r.notice_id === null || !r.target_user) return false;
  await sleep(job.waitMs ?? (UNDO_WINDOW_SECONDS + 1) * 1000);
  try {
    if (await bundleUndone(job.actor, job.space, r.bundle_id, job.target)) return false;
    // D1: the service-level read of the notice, so the mail carries the six parts. The pointer mail is the fallback when the read fails.
    try {
      const notice = await cmService().call('cm_notice_of', { p_actor: job.actor, p_user: r.target_user, p_id: r.notice_id });
      return await sendTo(r.target_user, noticeMail(notice, siteOrigin(), SITE.brand.name));
    } catch {
      return await sendTo(r.target_user, noticeLinkMail(r.notice_id, new Date().toISOString(), siteOrigin(), SITE.brand.name));
    }
  } catch {
    return false;
  }
}
