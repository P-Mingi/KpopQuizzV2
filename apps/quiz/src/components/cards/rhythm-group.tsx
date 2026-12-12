'use client';

// KpopCards CARDS-UPGRADE-1, lane C (NET_CARDS_RHYTHM): "My group" (decision 5). The card pinned under the stack: the group, today's group pack, the starter goal
// ("Starter set: 3 of 6. Finish it for 2 packs.") and the way to change the group (once in 7 days, the first choice is free). No group chosen yet: "Who's your group?".
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { kcPath } from '@/lib/cards/kc-paths';
import { PARIS_TZ } from '@/lib/cards/rules';
import { filterGroups, groupChangeText, localWhen, starterLine, starterState } from '@/lib/cards/rhythm-view';
import { isApiError } from '@/lib/kpopcards/contract';
import { newKey } from '@/lib/kpopcards/registry';

import { Ico } from './card-art';
import { useCards } from './cards-provider';
import { RhythmDialog } from './rhythm-dialog';
import { useLocalZone } from './rhythm-today';
import { useUpgradeApi } from './use-upgrade';

import type { GroupOption, LobbyUpgrade, MyGroupState } from '@/lib/kpopcards/upgrade-contract';

import '@/styles/cards/cards-rhythm.css';

const WORDS: Record<string, string> = {
  group_unknown: 'That group is not on the list.',
  group_locked: 'You changed your group less than 7 days ago.',
  group_none: 'Choose your group first.',
  starter_not_done: 'The starter set is not finished yet.',
  rate_limited: 'Too many tries. Wait a little and try again.',
};

function GroupPicker({ current, onClose, onPicked }: { current: string | null; onClose: () => void; onPicked: () => void }): React.ReactElement {
  const kcu = useUpgradeApi();
  const { toast } = useCards();
  const [state, setState] = useState<MyGroupState | null>(null);
  const [failed, setFailed] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true;
    void kcu?.group().then((r) => { if (!live) return; if (isApiError(r)) setFailed(true); else setState(r); });
    return () => { live = false; };
  }, [kcu]);
  const shown = useMemo(() => filterGroups(state?.options ?? [], typed), [state, typed]);
  const pick = async (o: GroupOption): Promise<void> => {
    if (!kcu || busy) return;
    setBusy(true); setMsg('');
    const r = await kcu.groupSet({ entity: o.id });
    setBusy(false);
    if (isApiError(r)) { setMsg(WORDS[r.error] ?? 'Could not save your group. Try again.'); return; }
    toast(`${o.name} is your group.`);
    onPicked();
  };
  return (
    <RhythmDialog title="Choose your group" onClose={onClose} id="kcu-group-dialog">
      <p className="fr-note">You get one free pack of your group every day, and a starter set to finish. You can change your group once in 7 days.</p>
      <label className="sr-only" htmlFor="kcu-group-search">Search groups</label>
      <input id="kcu-group-search" className="search-in" type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Search groups" autoComplete="off" spellCheck={false} />
      {msg ? <p className="fr-err" role="alert">{msg}</p> : null}
      {failed ? <p className="fr-err" role="alert">The groups are not available right now. Try again in a few minutes.</p> : null}
      {!state && !failed ? <p className="fr-note" role="status">Loading the groups.</p> : null}
      <ul className="kcu-picker" aria-label="Groups">
        {shown.map((o) => (
          <li key={o.id}>
            <button type="button" className="kcu-pick" aria-pressed={o.id === current} disabled={busy} onClick={() => void pick(o)}>
              <b>{o.name}</b><small>{o.members} member{o.members === 1 ? '' : 's'} {'·'} {o.cards} cards</small>
            </button>
          </li>
        ))}
      </ul>
      {state && shown.length === 0 ? <p className="fr-note">No group matches that name.</p> : null}
    </RhythmDialog>
  );
}

export function RhythmMyGroup({ up }: { up: LobbyUpgrade | undefined }): React.ReactElement | null {
  const router = useRouter();
  const kcu = useUpgradeApi();
  const { now, refresh, toast, byN } = useCards({ clock: true });
  const zone = useLocalZone() ?? PARIS_TZ;
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const done = useCallback(() => { setPicker(false); void refresh(); }, [refresh]);
  if (!up || !kcu) return null;
  const g = up.myGroup;
  if (!g) {
    return (
      <section className="kcu-group kcu-empty" aria-labelledby="kcu-group-h" data-testid="kcu-group">
        <div className="mx-head"><span className="mx-ico"><Ico name="goals" /></span><h2 className="h2" id="kcu-group-h">Who&apos;s your group?</h2></div>
        <p>Pick one group. You get a free pack of it every day, and a starter set to finish.</p>
        <button type="button" className="btn-primary" id="kcu-group-choose" onClick={() => setPicker(true)}>Choose your group</button>
        {picker ? <GroupPicker current={null} onClose={() => setPicker(false)} onPicked={done} /> : null}
      </section>
    );
  }
  const st = starterState(g.starter);
  const change = now === null ? null : groupChangeText(g, now, zone);
  const claim = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    const r = await kcu.starterClaim({ key: newKey() });
    setBusy(false);
    if (isApiError(r)) { toast(WORDS[r.error] ?? 'Could not claim the packs. Try again.'); return; }
    toast(`Starter set done: ${r.packs} packs in your stack.`);
    void refresh();
  };
  return (
    <section className="kcu-group" aria-labelledby="kcu-group-h" data-testid="kcu-group">
      <div className="mx-head"><span className="mx-ico"><Ico name="goals" /></span><h2 className="h2" id="kcu-group-h">My group: {g.group.name}</h2></div>
      <div className="kcu-grp-pack">
        {g.packReady
          ? <><p><b>Your {g.group.name} pack is ready.</b> Free once a day. 2 of its 5 cards are {g.group.name}, with the same odds as every pack.</p><button type="button" className="btn-primary" id="kcu-group-open" onClick={() => router.push(kcPath.open('group'))}>Open your group pack</button></>
          : <p><b>Your group pack is opened for today.</b> {now !== null ? `The next one comes ${localWhen(Date.parse(g.nextAt), now, zone)}.` : ''}</p>}
      </div>
      <div className="kcu-starter">
        <p className="kcu-starter-line" id="kcu-starter-line">{starterLine(g.starter)}</p>
        <span className="bar"><i style={{ width: `${g.starter.total ? Math.round((g.starter.owned / g.starter.total) * 100) : 0}%` }} /></span>
        {st === 'going' && g.starter.missing.length > 0 ? (
          <p className="kcu-missing">Missing: {g.starter.missing.slice(0, 6).map((m) => byN.get(m.n)?.name ?? m.name).join(', ')}{g.starter.missing.length > 6 ? ` and ${g.starter.missing.length - 6} more` : ''}.</p>
        ) : null}
        {st === 'claim' ? <button type="button" className="btn-primary" id="kcu-starter-claim" disabled={busy} onClick={() => void claim()}>Claim {g.starter.rewardPacks} packs</button> : null}
        {st === 'claimed' ? <p className="kcu-missing">Starter set done. The packs are in your stack.</p> : null}
      </div>
      <div className="kcu-grp-links">
        <Link className="btn-quiet" href={kcPath.group(g.group.slug)}>Open the {g.group.name} binder</Link>
        {change ? <span className="why">{change}</span> : <button type="button" className="btn-quiet" id="kcu-group-change" onClick={() => setPicker(true)}>Change group</button>}
      </div>
      {picker ? <GroupPicker current={g.group.id} onClose={() => setPicker(false)} onPicked={done} /> : null}
    </section>
  );
}
