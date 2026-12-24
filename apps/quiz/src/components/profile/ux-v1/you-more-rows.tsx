import Link from 'next/link';

import { CmLink } from '@/components/community/cm/doc-link';

import { CIcon } from '@/components/ux-v1/c-icon';

// UX-1 T5: the values of prototype C (every rule under .kq-c).
import '@/styles/kpop/proto-c.css';

/**
 * UX-1 T5 and T9 (prototype C): Community and Leaderboard left the kpopquiz.org phone bar (Home, Quizzes, Groups, Blind test,
 * You), so the You page carries them as two rows under "More", for a guest as for a signed-in fan. Phones and tablets only
 * (up to 900 px, where the bar shows): on a computer the top bar keeps both links. Server component, two real links.
 */
export function YouMoreRows(): React.ReactElement {
  return (
    <section className="kq-c kqc-youmore" aria-labelledby="kqc-youmore-h">
      <h2 id="kqc-youmore-h" className="kqc-seclab">More</h2>
      <CmLink href="/community" className="kqc-row">
        <span className="kqc-av kqc-av-pink" aria-hidden="true"><CIcon name="msg" /></span>
        <span className="kqc-grow"><span className="kqc-t1">Community</span><span className="kqc-sub">Debates and fan posts</span></span>
        <CIcon name="chev" className="kqc-chev" />
      </CmLink>
      <Link href="/leaderboard" className="kqc-row">
        <span className="kqc-av kqc-av-pink" aria-hidden="true"><CIcon name="trophy" /></span>
        <span className="kqc-grow"><span className="kqc-t1">Leaderboard</span><span className="kqc-sub">Fandoms, players and creators</span></span>
        <CIcon name="chev" className="kqc-chev" />
      </Link>
    </section>
  );
}
