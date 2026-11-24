// The art. 16 decision email of a public notice (DSA): the address is read by report id (`cm_report_notifier`, service only, request F5 and F11 of the
// security review), never from a queue page, and the decision is mailed wherever it is taken: the action sheet and the owner console's escalation resolve.
// Nothing the sender typed goes into the mail (F4): only our own reference number. Lane D (CMD).

import { SITE } from '@/lib/site/registry';

import { emailOn } from '../flags';

import { ackMail, sendToAddress } from './email';
import { defer } from './notify';
import { cmService } from './rpc';

export interface NotifierRef {
  email: string;
  reference: string | null;
}

type Untyped = { call(name: string, args: unknown): Promise<unknown> };

/** The address and reference of the notifier of a report, or null (a fan report, no address, email off, the read failed).
 *  `cm_report_notifier(p_actor, p_report)` returns `{ email, reference }`; until it exists the queue item's `notifier_email` is the fallback. */
export async function notifierOfReport(staff: string, report: number, space: number | null = null): Promise<NotifierRef | null> {
  if (!emailOn()) return null;
  try {
    const r = (await (cmService() as unknown as Untyped).call('cm_report_notifier', { p_actor: staff, p_report: report })) as { email?: string | null; reference?: string | null } | null;
    if (r?.email) return { email: r.email, reference: r.reference ?? null };
    if (r) return null;
  } catch {
    /* the RPC is not live yet: the fallback below */
  }
  try {
    const page = await cmService().call('cm_queue', { p_actor: staff, p_space: space, p_site: SITE.id, p_filter: 'all', p_limit: 100 });
    const item = page.items.find((i) => i.report_ids.includes(report));
    if (!item) return null;
    const d = await cmService().call('cm_queue_item', { p_actor: staff, p_key: item.key });
    return d.item.notifier_email ? { email: d.item.notifier_email, reference: null } : null;
  } catch {
    return null;
  }
}

/** Mails the decision after the response. `actioned` or `dismissed`; an escalation is not a decision and sends nothing. */
export function mailDecision(n: NotifierRef | null, kind: 'actioned' | 'dismissed'): void {
  if (!n) return;
  defer(() => sendToAddress(n.email, ackMail(SITE.brand.name, kind, n.reference)));
}
