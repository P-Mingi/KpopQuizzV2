// The art. 16 decision email of a public notice (DSA): the address is read by report id (`cm_report_notifier`, service only, request F5 and F11 of the
// security review), never from a queue page, and the decision is mailed wherever it is taken: the action sheet and the owner console's escalation resolve.
// Nothing the sender typed goes into the mail (F4): only our own reference number. Lane D (CMD).

import { SITE } from '@/lib/site/registry';

import { safetyMailOn } from '../flags';

import { ackMail, sendToAddress } from './email';
import { defer } from './notify';
import { cmService } from './rpc';

export interface NotifierRef {
  email: string;
  reference: string | null;
}

/** The address and reference of the notifier of a report, or null (a fan report, no address, email off, the read failed). One read by report id through
 *  `cm_report_notifier` (service only): `notifier_email` is gone from the queue items. */
export async function notifierOfReport(staff: string, report: number): Promise<NotifierRef | null> {
  if (!safetyMailOn()) return null;
  try {
    const r = await cmService().call('cm_report_notifier', { p_actor: staff, p_report: report });
    return r.email ? { email: r.email, reference: r.reference } : null;
  } catch {
    return null;
  }
}

/** Mails the decision after the response. `actioned` or `dismissed`; an escalation is not a decision and sends nothing. */
export function mailDecision(n: NotifierRef | null, kind: 'actioned' | 'dismissed'): void {
  if (!n) return;
  defer(() => sendToAddress(n.email, ackMail(SITE.brand.name, kind, n.reference)));
}
