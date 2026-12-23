// COMMUNITY-V2 CM-1. /community/challenges: "My challenges", only the viewer sees it (validated screen, pixel to the prototype). The header of the site is
// KpopQuiz's own; the sheet below is the prototype's. Every figure comes from `battles` and `battle_results`; "Waiting for you" (duels from friends) joins with
// the DMs (CM-6) and is not drawn before there is something real to show. Signed out: the sign-in page.

import Link from 'next/link';
import { redirect } from 'next/navigation';

import { UxPage } from '@/components/ux-v1/page';
import { MY_CHALLENGES_PATH, readMyChallenges } from '@/lib/community/server/challenges';
import { verifiedUser } from '@/lib/community/server/session';
import { SITE } from '@/lib/site/registry';

import { SendAgain } from './send-again';

import type { ChallengeStatus, ResultRow, SentRow } from '@/lib/community/server/challenges';

import '@/styles/community/challenges.css';

const ICON = {
  back: <path d="m15 5-7 7 7 7" />,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r=".8" /></>,
  duel: <><path d="M5 19 15 9M15 9V5h4v4h-4M19 19 9 9M9 9V5H5v4h4" /><path d="M5 19l2-2M19 19l-2-2" /></>,
  bell: <><path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
};
function Svg({ name, small }: { name: keyof typeof ICON; small?: boolean }): React.ReactElement {
  return <svg className={small ? 'i s' : 'i'} viewBox="0 0 24 24" aria-hidden="true">{ICON[name]}</svg>;
}

const Pill = ({ s }: { s: ChallengeStatus }): React.ReactElement => <span className={`st ${s.tone}`}>{s.label}</span>;

function Row({ icon, title, meta, status, cta }: { icon: boolean; title: string; meta: string; status: ChallengeStatus; cta?: React.ReactNode }): React.ReactElement {
  return (
    <li className="row" style={{ listStyle: 'none' }}>
      <span className={`ic${icon ? ' k' : ''}`}><Svg name={icon ? 'target' : 'duel'} small /></span>
      <span className="tx"><b>{title}</b><small>{meta}</small></span>
      <Pill s={status} />
      {cta}
    </li>
  );
}

const List = ({ children }: { children: React.ReactNode }): React.ReactElement => <ul className="card rows" style={{ margin: 0, padding: 0 }}>{children}</ul>;

export function MyChallengesView({ sent, results }: { sent: SentRow[]; results: ResultRow[] }): React.ReactElement {
  const empty = sent.length === 0 && results.length === 0;
  return (
    <div className="cmx" data-testid="my-challenges">
      <div className="shd">
        <Link className="ib" href="/community" aria-label="Back to community"><Svg name="back" /></Link>
        <div className="nm"><h1>My challenges</h1><small>Only you see this page</small></div>
      </div>
      <main className="p">
        {empty ? (
          <div className="card empty"><b>No challenges yet</b>Finish a quiz and use Challenge a friend. It shows up here.</div>
        ) : null}
        {sent.length ? (
          <>
            <div className="sec-h" style={{ marginTop: 4 }}><h2>You sent</h2></div>
            <List>{sent.map((r) => <Row key={r.id} icon title={r.title} meta={r.meta} status={r.status} cta={r.link ? <SendAgain link={r.link} title={r.title} /> : null} />)}</List>
          </>
        ) : null}
        {results.length ? (
          <>
            <div className="sec-h"><h2>Results</h2></div>
            <List>{results.map((r) => <Row key={r.id} icon={false} title={r.title} meta={r.meta} status={r.status} />)}</List>
          </>
        ) : null}
        <div className="callout"><Svg name="bell" small /><span>When someone plays a challenge you shared by link, you get a notice with their score. No name is shown.</span></div>
      </main>
    </div>
  );
}

export async function MyChallengesPage(): Promise<React.ReactElement> {
  const user = await verifiedUser();
  if (!user) redirect(`/login?returnTo=${encodeURIComponent(MY_CHALLENGES_PATH)}`);
  const origin = (process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ?? SITE.url).replace(/\/$/, '');
  const data = await readMyChallenges(user.id, { origin });
  return (
    <UxPage width="full" padded={false} className="cm-page">
      {data === null ? (
        <div className="cmx"><main className="p"><div className="card empty"><b>We could not load your challenges</b>Try again in a moment.</div></main></div>
      ) : <MyChallengesView sent={data.sent} results={data.results} />}
    </UxPage>
  );
}
