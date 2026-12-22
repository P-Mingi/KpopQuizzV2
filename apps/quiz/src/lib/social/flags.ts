// SOCIAL-1: the switches of the social queue. Read at call time, on the server.
import { SITE_ID } from '@/lib/site/registry';

/** The panel /admin/social and its import exist on kpopquiz.org only. */
export const socialSite = (): boolean => SITE_ID === 'kpop';

/**
 * SOCIAL_AUTOPUBLISH: read, but forced off in SOCIAL-1 (brief S1b: no automatic publishing in this lot). SOCIAL-2 (Instagram API) is the lot
 * that may honour it. `requested` says whether the variable asks for it, so the panel can say it is ignored.
 */
export function autopublish(value: string | undefined = process.env.SOCIAL_AUTOPUBLISH): { readonly on: false; readonly requested: boolean } {
  return { on: false, requested: value === '1' };
}
