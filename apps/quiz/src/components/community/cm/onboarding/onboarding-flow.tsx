'use client';

// COMMUNITY-1, lane C (CMC). OnboardingFlow (boards S13 to S16, corrections 4, 5 and 6): once per person, phone first.
//   1 The rules (a checkbox, never pre-ticked)   2 Your age (month and year, empty selects, then the confirmation line, locked server side)
//   3 Your look (nothing to fill)                4 Your spaces and alerts (all unticked; the space the fan came from is joined at Done)
// A returning fan on an older rules version sees "We updated the rules" and accepts through /api/community/rules/accept.
// Under 15 is the locked screen (S16); under 13 also starts the passport deletion (done by the route, owner decision O-2).

import { getLevelInfo } from '@/lib/constants';
import { REGISTRY, SITE } from '@/lib/site/registry';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { UxAvatar } from '@/components/ux-v1/avatar';
import { UxButton } from '@/components/ux-v1/button';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { call } from '@/lib/community/client';
import { MONTH_NAMES, birthYm, confirmLine, yearOptions } from '@/lib/community/age';
import { RULES_VERSION } from '@/lib/community/types';

import { RULES_SHORT } from '../copy';
import { Banner } from '../ui';
import { useCmRefresh, useCmViewer } from '../viewer';

import type { OnboardResponse } from '@/lib/community/contract.types';

export interface Suggestion { id: number; slug: string; name: string; why: string; kind: 'lounge' | 'fandom' }
interface Props {
  siteName: string;
  /** Where Done lands (an app path under /community, validated by the page). */
  next: string;
  /** The space the fan clicked Join on: joined at Done (correction 4). */
  joinSpaceId: number | null;
  joinSpaceName: string | null;
  suggestions: readonly Suggestion[];
  /** Rule codes changed since the version the fan accepted (a returning fan). */
  changed: readonly string[];
}

type Screen = 'rules' | 'rules-updated' | 'age' | 'confirm' | 'look' | 'spaces' | 'locked-13-14' | 'locked-u13' | 'done';

export function OnboardingFlow({ siteName, next, joinSpaceId, joinSpaceName, suggestions, changed }: Props): React.ReactElement {
  const router = useRouter();
  const viewer = useCmViewer();
  const refresh = useCmRefresh();
  const me = useUxMe();
  const signIn = useSignIn();
  const [screen, setScreen] = useState<Screen | null>(null);
  const [tick, setTick] = useState(false);
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [mentions, setMentions] = useState(true);
  const [digest, setDigest] = useState(false);
  const [picks, setPicks] = useState<Record<number, boolean>>({});
  const years = useMemo(() => yearOptions(Date.now()), []);

  // Where to start: a locked fan sees the locked screen, an onboarded fan with a stale version accepts, a fan who is done goes on.
  useEffect(() => {
    if (viewer.status === 'loading' || screen !== null) return;
    if (viewer.status === 'guest') return;
    const m = viewer.me;
    if (m.age_lock === 'under_13') setScreen('locked-u13');
    else if (m.age_lock === 'under_15') setScreen('locked-13-14');
    else if (m.onboarded && !m.rules.current) setScreen('rules-updated');
    else if (m.onboarded) setScreen('look');
    else setScreen('rules');
  }, [viewer, screen]);

  const stepNo = screen === 'rules' || screen === 'rules-updated' ? 1 : screen === 'age' || screen === 'confirm' ? 2 : screen === 'look' ? 3 : screen === 'spaces' ? 4 : 0;

  async function confirmAge(): Promise<void> {
    const ym = birthYm(Number(month), Number(year), Date.now());
    if (!ym) { setErr('We could not save your answer. Try again.'); return; }
    setBusy(true); setErr('');
    const r = await call<OnboardResponse>('POST', '/api/community/onboard', { birth_ym: ym, rules_version: RULES_VERSION, bell_mentions: mentions, digest_weekly: digest });
    setBusy(false);
    if (!r.ok) {
      if (r.error.error === 'age_locked') { refresh(); setScreen('look'); return; }
      setErr('We could not save your answer. Try again.');
      setScreen('age');
      return;
    }
    refresh();
    if (r.data.start_deletion) setScreen('locked-u13'); else if (r.data.locked) setScreen('locked-13-14'); else setScreen('look');
  }

  async function acceptRules(): Promise<void> {
    setBusy(true);
    const r = await call('POST', '/api/community/rules/accept', { version: RULES_VERSION });
    setBusy(false);
    if (r.ok) { refresh(); router.push(next); router.refresh(); } else setErr('We could not save your answer. Try again.');
  }

  async function finish(): Promise<void> {
    setBusy(true); setErr('');
    // The space the fan clicked Join on first (fixed line), then one call per ticked space (all unticked by default).
    const ids = [...(joinSpaceId ? [joinSpaceId] : []), ...suggestions.filter((s) => picks[s.id] && s.id !== joinSpaceId).map((s) => s.id)];
    for (const id of ids) {
      const r = await call('POST', `/api/community/spaces/${id}/join`);
      if (!r.ok && r.error.error !== 'space_not_open') { setErr('We could not join one of the spaces. Try again.'); setBusy(false); return; }
    }
    if (!mentions || digest) await call('PATCH', '/api/community/me/prefs', { bell_mentions: mentions, digest_weekly: digest });
    setBusy(false);
    refresh();
    router.push(next);
    router.refresh();
  }

  if (viewer.status === 'guest') {
    return (
      <div className="cm-onboard" data-testid="onboarding-guest">
        <h1 className="cm-h1" style={{ fontSize: 26 }}>Join the community</h1>
        <Banner icon="user"><p><b>Sign in to continue.</b></p><p className="cm-small cm-muted">One passport for every space. Reading stays open to everyone.</p></Banner>
        <UxButton variant="primary" onClick={() => signIn({ title: 'Sign in to join the community', sub: 'Keep your scores, streak and badges. No password needed.', returnTo: `/community/welcome?next=${encodeURIComponent(next)}` })}>Sign in</UxButton>
      </div>
    );
  }
  if (screen === null) return <div className="cm-onboard"><div className="cm-skel" aria-busy="true" /></div>;

  if (screen === 'locked-13-14' || screen === 'locked-u13') {
    return (
      <div className="cm-onboard" data-testid="age-locked" data-band={screen === 'locked-u13' ? 'u13' : '13_14'}>
        <h1 className="cm-h1" style={{ fontSize: 26 }}>Community</h1>
        <p className="cm-lead">The community is for fans 15 and over.</p>
        {screen === 'locked-13-14' ? (
          <>
            <p>You can keep playing quizzes and daily games.</p>
            <div className="cm-actions-row"><UxButton href="/" variant="primary">Play the quiz of the day</UxButton><UxButton href="/community" variant="ghost">Back</UxButton></div>
            <p className="cm-small cm-muted">Made a mistake? <Link href="/contact">Contact us</Link>.</p>
          </>
        ) : (
          <>
            <p>We cannot keep an account for you. Your account will be deleted in 7 days. A parent or guardian can contact us.</p>
            <div className="cm-actions-row"><UxButton href="/contact" variant="primary">Contact us</UxButton><UxButton href="/" variant="ghost">Back</UxButton></div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="cm-onboard" data-testid="onboarding" data-screen={screen}>
      <p className="cm-small cm-muted" style={{ margin: 0 }}>Joining once covers {REGISTRY.kpop.domain}, {REGISTRY.anime.brand.name} and the hub</p>
      {stepNo > 0 ? <p className="cm-steps">{stepNo} of 4</p> : null}

      {screen === 'rules' || screen === 'rules-updated' ? (
        <>
          <h1 className="cm-h1" style={{ fontSize: 26 }}>{screen === 'rules-updated' ? 'We updated the rules. Here is what changed.' : 'Welcome to the community'}</h1>
          <p className="cm-muted">{screen === 'rules-updated' ? 'Asked once, at your next message or post.' : 'Ten rules for every space. Short on purpose.'}</p>
          <ol className="cm-rules" aria-label="The ten rules">
            {RULES_SHORT.map((r) => <li key={r.code} data-changed={changed.includes(r.code)}><b>{r.code}</b><span>{r.text}{changed.includes(r.code) ? ' (changed)' : ''}</span></li>)}
          </ol>
          <Link className="cm-link-btn" href="/community/rules" target="_blank" rel="noopener">Read the full rules</Link>
          <label className="cm-check"><input type="checkbox" checked={tick} onChange={(e) => setTick(e.target.checked)} /> I will follow these rules</label>
          <div className="cm-actions-row">
            <UxButton variant="ghost" href={next.split('?')[0] ?? '/community'}>Back</UxButton>
            <UxButton variant="primary" disabled={!tick || busy} onClick={() => { if (screen === 'rules-updated') void acceptRules(); else setScreen('age'); }}>Continue</UxButton>
          </div>
          {err ? <p className="cm-field-error" role="alert">{err}</p> : null}
        </>
      ) : null}

      {screen === 'age' ? (
        <>
          <h1 className="cm-h1" style={{ fontSize: 26 }}>When were you born?</h1>
          <div className="cm-row" style={{ gap: 12 }}>
            <label className="cm-stack" style={{ gap: 4, flex: 1 }}><span className="cm-small">Month</span>
              <select className="cm-select" value={month} onChange={(e) => setMonth(e.target.value)}><option value="">Month</option>{MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></label>
            <label className="cm-stack" style={{ gap: 4, flex: 1 }}><span className="cm-small">Year</span>
              <select className="cm-select" value={year} onChange={(e) => setYear(e.target.value)}><option value="">Year</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>
          </div>
          <p className="cm-hint">We ask once. It keeps the community safe for younger fans.</p>
          {err ? <p className="cm-field-error" role="alert">{err}</p> : null}
          <div className="cm-actions-row"><UxButton variant="primary" disabled={!month || !year} onClick={() => { setErr(''); setScreen('confirm'); }}>Continue</UxButton></div>
        </>
      ) : null}

      {screen === 'confirm' ? (
        <>
          <h1 className="cm-h1" style={{ fontSize: 26 }}>When were you born?</h1>
          <p className="cm-lead" role="status">{confirmLine(Number(month), Number(year))} Is that right? You cannot change it later.</p>
          <div className="cm-actions-row"><UxButton variant="primary" disabled={busy} onClick={() => void confirmAge()}>Yes</UxButton><UxButton variant="ghost" disabled={busy} onClick={() => setScreen('age')}>Change</UxButton></div>
        </>
      ) : null}

      {screen === 'look' ? (
        <>
          <h1 className="cm-h1" style={{ fontSize: 26 }}>Your look</h1>
          <p className="cm-muted">This is how other fans see you in every space.</p>
          <div className="cm-card-head" style={{ margin: '16px 0' }}>
            <UxAvatar name={me?.profile?.display_name ?? me?.profile?.username ?? '?'} src={me?.profile?.avatar_url ?? null} size={56} />
            <div><div className="cm-h3">{me?.profile?.display_name ?? me?.profile?.username ?? ''}</div><div className="cm-meta">@{me?.profile?.username ?? ''}</div>{typeof me?.profile?.xp === 'number' ? <div className="cm-meta" data-testid="look-level">{`Lv ${getLevelInfo(me.profile.xp, SITE.id).level} · ${getLevelInfo(me.profile.xp, SITE.id).name}`}</div> : null}</div>
          </div>
          <Link className="cm-link-btn" href="/settings">Edit in your passport</Link>
          <div className="cm-actions-row"><UxButton variant="primary" onClick={() => setScreen('spaces')}>Continue</UxButton></div>
        </>
      ) : null}

      {screen === 'spaces' ? (
        <>
          <h1 className="cm-h1" style={{ fontSize: 26 }}>Your spaces and alerts</h1>
          {joinSpaceId && joinSpaceName ? <p className="cm-lead" role="status">Joining {joinSpaceName}</p> : null}
          {suggestions.filter((s) => s.id !== joinSpaceId).length === 0 && !joinSpaceId ? <p className="cm-muted">Play a few quizzes and we will suggest fan spaces here.</p> : <p className="cm-muted">From what you play. Tick the ones you want.</p>}
          <div className="cm-stack" style={{ gap: 8 }}>
            {suggestions.filter((s) => s.id !== joinSpaceId).map((s) => {
              const joined = viewer.status === 'in' && viewer.me.spaces.some((x) => x.space_id === s.id);
              return (
                <label key={s.id} className="cm-card" style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {joined ? <span className="cm-pill cm-pill-ok">Joined</span> : <input type="checkbox" checked={Boolean(picks[s.id])} onChange={(e) => setPicks((p) => ({ ...p, [s.id]: e.target.checked }))} style={{ width: 22, height: 22 }} />}
                  <span><span className="cm-h3">{s.name}</span><br /><span className="cm-small cm-muted">{s.why}</span></span>
                </label>
              );
            })}
          </div>
          <h2 className="cm-h3" style={{ marginTop: 20 }}>Alerts</h2>
          {([['Mentions and replies in the bell', mentions, setMentions], ['Weekly email digest', digest, setDigest]] as const).map(([label, on, set]) => (
            <div key={label} className="cm-switch"><span id={`sw-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{label}</span><button type="button" role="switch" aria-checked={on} aria-labelledby={`sw-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} onClick={() => set(!on)}><i /></button></div>
          ))}
          {err ? <Banner tone="no" role="alert"><p>{err}</p></Banner> : null}
          <div className="cm-actions-row"><UxButton variant="primary" disabled={busy} onClick={() => void finish()}>Done</UxButton></div>
        </>
      ) : null}
      <p className="cm-small cm-muted" style={{ marginTop: 24 }}>{siteName}</p>
    </div>
  );
}
