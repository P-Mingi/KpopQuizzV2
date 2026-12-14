import Link from 'next/link';

import { UxPage } from '@/components/ux-v1/page';
import { Icon } from '@/components/ux-v1/icon';
import { Mascot } from '@/components/ui/mascot';

import { GuestDevice, PassportGuestSignIn } from './guest-islands';

import type { PassportWords } from '@/lib/passport-ui/words';

/** Where "Play a quiz first" goes: today's daily quiz (/daily redirects to it, or to
 *  /quizzes when there is none). The same target as every "play the daily" link. */
export const GUEST_PLAY_HREF = '/daily';

/** UX-1 T9 (prototype C): on kpopquiz.org the link is "Play today's quiz" and opens the quiz itself: /daily/play redirects
 *  to today's quiz in both states of /daily (the Today page with DAILY_HUB on, a redirect with it off). */
export const TODAY_QUIZ_HREF = '/daily/play';

/**
 * The passport for a signed-out fan (prototype view "you" with body.guest:
 * `#you section[data-auth=out]`): the mascot, "Your K-pop passport", the lead,
 * Sign in (A0's sign-in sheet, back to /me after sign-in) and "Play today's quiz" (a world site:
 * "Play a quiz first"), then on kpopquiz.org the "On this device" card (UX-1 T9).
 * Server component, no data read: /me renders it (flag on) instead of redirecting
 * a guest to the legacy /login page.
 */
export function UxPassportGuest({ words, more }: {
  words?: Pick<PassportWords, 'guestTitle' | 'guestLead'> | undefined;
  /** UX-1 T5: rendered under the invitation (kpopquiz.org's /me: the Community and Leaderboard rows that left the phone bar). */
  more?: React.ReactNode;
}): React.ReactElement {
  const invite = (
    <section className="p10-gst" aria-labelledby="p10-gst-h">
      {/* A world site (Run O1, lot b, P1) has no kpop mascot image: it shows none until its own brand art exists. */}
      {words ? null : <Mascot variant="celebrate" size={96} alt="" className="p10-gst-msc" priority />}
      <h1 id="p10-gst-h" className="ux-h1 p10-gst-h">{words ? words.guestTitle : 'Your K-pop passport'}</h1>
      <p className="p10-gst-lead">{words ? words.guestLead : 'Keep your scores, streak, badges and rank title in one place. Free, and no password: sign in with Google, Discord or an email link.'}</p>
      <div className="p10-gst-acts">
        <PassportGuestSignIn />
        {/* A0's text link (.ux-lnk + trailing icon); no prefetch: /daily is a redirect route that reads the database */}
        {words
          ? <Link href={GUEST_PLAY_HREF} prefetch={false} className="ux-lnk">Play a quiz first<Icon name="arrow" /></Link>
          : <Link href={TODAY_QUIZ_HREF} prefetch={false} className="ux-lnk">{"Play today's quiz"}<Icon name="arrow" /></Link>}
      </div>
      {/* UX-1 T9: kpopquiz.org only. A browser that played here as a guest gets the "On this device" card in place of the lead and
          the buttons above (client island, after hydration); the server HTML is the invitation. */}
      {words ? null : <GuestDevice />}
    </section>
  );
  // Without "more" the page holds the invitation alone, as it did before UX-1 T5.
  return (
    <UxPage width="wide" className="p10-guest">
      {more ? <>{invite}{more}</> : invite}
    </UxPage>
  );
}
