// Community emails (plan 8.9, 9.3, 9.5, 11.9; owner click: weekly digest after the first clean week). The digest only with
// NET_COMMUNITY_EMAIL on; the safety mails (alerts, notices, the art. 16 form) as soon as NET_COMMUNITY is on (CM-1b MOD1). All go
// through the sender the daily reminders use (Resend, same from address), plain links to our own pages, NO open or click tracking,
// one-click HMAC unsubscribe on the digest (L27 pattern). Texts here are lane D's (the RPCs return structure, never prose).
//
//   noticeMail      the statement of reasons of a heavy case (mute of 24 h or more, any ban, a removed post), after the 10 s undo window
//   digestMail      the weekly digest (opt-in only)
//   p0AlertMail     the P0 alert to the owner and on-call staff (no fan text, a link to the queue)
//   ackMail         the public notice form: acknowledgement, then the decision (DSA art. 16)

import { createHmac, timingSafeEqual } from 'node:crypto';

import { esc } from '@/lib/passport/email/render';

import { emailOn, safetyMailOn } from '../flags';

import { buildStatement, formatUtc } from './notices';

import type { CmNotice, DigestUser } from '../contract.types';
import type { SiteId } from '../types';

export interface Mail {
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
}

const p = (s: string): string => `<p>${esc(s)}</p>`;
const link = (url: string, label: string): string => `<p><a href="${esc(url)}">${esc(label)}</a></p>`;
const small = (s: string): string => `<p style="color:#666;font-size:12px">${s}</p>`;

export const NOTICE_PATH = (id: number): string => `/community/notices/${id}`;

/** The statement of reasons by email: title, the six parts as plain text, the link, the UTC line. No fan content is repeated beyond the notice. */
export function noticeMail(n: CmNotice, origin: string, brand: string): Mail {
  const s = buildStatement(n);
  const url = `${origin}${NOTICE_PATH(n.id)}`;
  const lines = s.parts.filter((x) => x.key !== 'content').flatMap((x) => [x.label, ...x.lines, '']);
  const text = [s.title, '', ...lines, `Read it and appeal: ${url}`, '', `Sent ${formatUtc(n.at)}. You get this email because a moderator acted on your ${brand} account. The same notice is in your bell.`].join('\n');
  const html =
    `<h2 style="margin:0 0 12px">${esc(s.title)}</h2>` +
    s.parts.filter((x) => x.key !== 'content').map((x) => `<p><strong>${esc(x.label)}</strong><br>${x.lines.map(esc).join('<br>')}</p>`).join('') +
    link(url, 'Read the notice and appeal') +
    small(`Sent ${esc(formatUtc(n.at))}. You get this email because a moderator acted on your ${esc(brand)} account. The same notice is in your bell.`);
  return { subject: s.title.replace(/\.$/, ''), html, text, headers: {} };
}

/** The email of a heavy case when the route cannot read the fan's notice (`cm_my_notice` runs as the fan): a plain pointer to the notice
 *  page, which carries the six parts. The full statement by email (`noticeMail`) needs a service-level read of the notice (request to lane A). */
export function noticeLinkMail(noticeId: number, at: string, origin: string, brand: string): Mail {
  const url = `${origin}${NOTICE_PATH(noticeId)}`;
  const t = 'A moderator took action on your account.';
  const text = [t, '', 'Read what we did, why, and how to appeal (within 6 months, decided within 7 days by another moderator, or by the site owner when the owner took the decision):', url, '', `Sent ${formatUtc(at)}. The same notice is in your bell on ${brand}.`].join('\n');
  return {
    subject: `A moderator acted on your ${brand} account`,
    html: `${p(t)}${p('Read what we did, why, and how to appeal (within 6 months, decided within 7 days by another moderator, or by the site owner when the owner took the decision).')}${link(url, 'Read the notice')}${small(`Sent ${esc(formatUtc(at))}. The same notice is in your bell on ${esc(brand)}.`)}`,
    text,
    headers: {},
  };
}

/** The unsubscribe token of the digest: an HMAC of the account id (nothing to store, every mail keeps a working link). */
export function digestUnsubToken(userId: string, secret: string | undefined): string | null {
  if (!secret) return null;
  return createHmac('sha256', secret).update(`community-digest-unsub:${userId}`).digest('base64url');
}
export function digestUnsubValid(userId: string, token: string, secret: string | undefined): boolean {
  const want = digestUnsubToken(userId, secret);
  if (!want || want.length !== token.length) return false;
  return timingSafeEqual(Buffer.from(want), Buffer.from(token));
}

/** The weekly digest: what happened in your spaces, never a streak threat, never a count of people online. */
export function digestMail(u: DigestUser, origin: string, brand: string, unsubUrl: string): Mail {
  const lines: string[] = [];
  const html: string[] = [];
  if (u.top_posts.length) {
    lines.push('Top posts this week', ...u.top_posts.map((x) => `- ${x.title}`), '');
    html.push(`<p><strong>Top posts this week</strong></p><ul>${u.top_posts.map((x) => `<li>${esc(x.title)}</li>`).join('')}</ul>`);
  }
  if (u.missed_replies > 0) {
    const t = u.missed_replies === 1 ? '1 reply is waiting for you.' : `${u.missed_replies} replies are waiting for you.`;
    lines.push(t, '');
    html.push(p(t));
  }
  if (u.events.length) {
    lines.push('Next 7 days', ...u.events.map((e) => `- ${e.title}, ${formatUtc(e.starts_at)}`), '');
    html.push(`<p><strong>Next 7 days</strong></p><ul>${u.events.map((e) => `<li>${esc(e.title)}, ${esc(formatUtc(e.starts_at))}</li>`).join('')}</ul>`);
  }
  const home = `${origin}/community`;
  const text = [`Your week on ${brand}`, '', ...lines, `Open the community: ${home}`, '', `You get this email because you turned on the weekly digest. Stop it in one click: ${unsubUrl}`].join('\n');
  return {
    subject: `Your week on ${brand}`,
    html: `<h2 style="margin:0 0 12px">${esc(`Your week on ${brand}`)}</h2>${html.join('')}${link(home, 'Open the community')}${small(`You get this email because you turned on the weekly digest. <a href="${esc(unsubUrl)}">Stop it in one click</a>.`)}`,
    text,
    headers: { 'List-Unsubscribe': `<${unsubUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  };
}

export interface AlertInfo {
  kind: 'raid' | 'p0' | 'escalation' | 'lockdown' | 'brigade';
  space_name: string | null;
  ref: string;
}

const ALERT_WORD: Record<AlertInfo['kind'], string> = { raid: 'Raid guard', p0: 'P0 item', escalation: 'Escalation', lockdown: 'Room lockdown', brigade: 'Possible brigade' };

/** An alert to staff: where and what kind, a link to the queue, no fan text and no handle. */
export function p0AlertMail(a: AlertInfo, origin: string, brand: string): Mail {
  const where = a.space_name ? ` in ${a.space_name}` : '';
  const url = a.kind === 'escalation' || a.kind === 'p0' ? `${origin}/admin/community?tab=escalations` : `${origin}/community`;
  const subject = `${ALERT_WORD[a.kind]}${where} on ${brand}`;
  return {
    subject,
    html: `${p(subject)}${link(url, 'Open it')}${small('Alert of the moderation queue. The content is in the queue, never in this email.')}`,
    text: [subject, '', `Open it: ${url}`, '', 'Alert of the moderation queue. The content is in the queue, never in this email.'].join('\n'),
    headers: {},
  };
}

/** The public notice form (art. 16): the acknowledgement, and later the decision. */
export function ackMail(brand: string, kind: 'received' | 'actioned' | 'dismissed', reference: string | null): Mail {
  // Security review F4: nothing the sender typed (the URL, the explanation, the name) is ever put in an email. Only our own reference number is.
  const ref = reference ? ` (reference ${reference})` : '';
  const body =
    kind === 'received'
      ? `We received your notice${ref}. A moderator will look at it. You will get the decision by email.`
      : kind === 'actioned'
        ? `We looked at your notice${ref} and took action.`
        : `We looked at your notice${ref} and did not find a reason to act. If you disagree, you can send a new notice with more detail.`;
  const subject = kind === 'received' ? `We received your notice on ${brand}` : `Our decision on your notice on ${brand}`;
  return { subject, html: p(body), text: body, headers: {} };
}

// ---------------------------------------------------------------------------------------------
// Sending (the port is replaced by tests; the default talks to Supabase auth and Resend, fail soft)

export interface MailPort {
  emailOf(userId: string): Promise<string | null>;
  staffEmails(): Promise<string[]>;
  send(to: string, mail: Mail): Promise<boolean>;
}

let port: MailPort | null = null;
export function useMailPort(p: MailPort | null): void {
  port = p;
}

async function defaultPort(): Promise<MailPort> {
  const { createServiceRoleClient } = await import('@/lib/supabase/server');
  const { sendMail } = await import('@/lib/daily-reminders');
  const { SITE } = await import('@/lib/site/registry');
  const db = createServiceRoleClient();
  const emailOf = async (id: string): Promise<string | null> => (await db.auth.admin.getUserById(id)).data.user?.email ?? null;
  return {
    emailOf,
    async staffEmails() {
      const { data } = await db.from('cm_staff').select('user_id');
      const out: string[] = [];
      for (const r of (data ?? []) as Array<{ user_id: string }>) {
        const e = await emailOf(r.user_id);
        if (e) out.push(e);
      }
      return out;
    },
    send: (to, mail) => sendMail(to, { ...mail }, SITE.brand.name, SITE.domain, process.env, fetch),
  };
}

export const mailPort = async (): Promise<MailPort> => port ?? (await defaultPort());

async function sendToUser(userId: string, mail: Mail): Promise<boolean> {
  try {
    const pt = await mailPort();
    const to = await pt.emailOf(userId);
    return to ? await pt.send(to, mail) : false;
  } catch {
    return false;
  }
}

/** Sends one safety mail (a notice of a heavy case) when NET_COMMUNITY is on (MOD1). Never throws, never logs an address. */
export async function sendTo(userId: string, mail: Mail): Promise<boolean> {
  if (!safetyMailOn()) return false;
  return sendToUser(userId, mail);
}

/** Sends one weekly digest when NET_COMMUNITY_EMAIL is on. Never throws, never logs an address. */
export async function sendDigestTo(userId: string, mail: Mail): Promise<boolean> {
  if (!emailOn()) return false;
  return sendToUser(userId, mail);
}

/** Sends one mail to an address the fan typed (the public notice form, DSA art. 16), when NET_COMMUNITY is on (MOD1). */
export async function sendToAddress(to: string, mail: Mail): Promise<boolean> {
  if (!safetyMailOn()) return false;
  try {
    return await (await mailPort()).send(to, mail);
  } catch {
    return false;
  }
}

/** The alert (P0, escalation, raid guard, lockdown) to the owner and on-call staff, when NET_COMMUNITY is on (MOD1). */
export async function sendAlert(a: AlertInfo, origin: string, brand: string): Promise<number> {
  if (!safetyMailOn()) return 0;
  try {
    const pt = await mailPort();
    const mail = p0AlertMail(a, origin, brand);
    let n = 0;
    for (const to of await pt.staffEmails()) if (await pt.send(to, mail)) n += 1;
    return n;
  } catch {
    return 0;
  }
}

/** Hosts a brand name for a site, for texts built outside a request. */
export const SITE_BRAND: Record<SiteId, string> = { kpop: 'KpopQuiz', anime: 'OtakuQuiz', hub: 'Bunnyverse' };
