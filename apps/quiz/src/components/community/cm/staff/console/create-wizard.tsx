'use client';

// Create space wizard (board S29, states 2 to 8): 1 Pick, 2 Names, 3 Rooms, 4 Staff, 5 Check. "Create as planned" is always possible;
// "Open" needs the checklist green. The slug is checked live against the pattern, the reserved word and taken cases come back from the
// server as error codes. Staff are appointed after the space exists (the role needs a space). Lane D (CMD).

import { labelOfSpace } from '@/lib/community/space-name';
import { useEffect, useState } from 'react';

import {
  SITE_NAME, SLUG_PATTERN, checklistMissing, checklistReady, isHexColour, slugFromName, slugProblem, wizardChecklist,
} from '@/lib/community/console-view';
import { adminApi, modApi } from '@/lib/community/mod-client';
import { errorText } from '@/lib/community/mod-errors';

import { InviteBox } from './invite-box';
import { Btn, Chip, ErrorLine, Field, Initials, Panel, Radios, TextInput, textareaCls } from './ui';
import { failText } from './use-load';

import type { CmApplicationView, CmRequestRow } from '@/lib/community/contract.types';
import type { SiteId } from '@/lib/community/types';

export interface GroupPick { target: string; group_id: number | null; name: string; status: CmRequestRow['status'] }
export type WizardResult =
  | { kind: 'ok'; spaceId: number; name: string; fandomName?: string | null; opened: boolean; access: 'invite' | 'open'; notes: string[] }
  | { kind: 'err'; text: string; code: string };

export interface WizardState {
  step: 1 | 2 | 3 | 4 | 5;
  site: SiteId;
  kind: 'fandom' | 'lounge';
  pick: GroupPick | null;
  query: string;
  slug: string;
  slugTouched: boolean;
  name: string;
  fandom: string;
  tagline: string;
  welcome: string;
  color: string;
  textColor: string;
  access: 'invite' | 'open';
  staff: string[];
  result: WizardResult | null;
  busy: boolean;
}

export const WIZARD_START: WizardState = {
  step: 1, site: 'kpop', kind: 'fandom', pick: null, query: '', slug: '', slugTouched: false, name: '', fandom: '', tagline: '', welcome: '',
  color: '#1F1B17', textColor: '#F7A8C0', access: 'invite', staff: [], result: null, busy: false,
};

const STEP_NAME = ['Pick', 'Names', 'Rooms', 'Staff', 'Check'] as const;

export interface WizardProps {
  /** Seeded state and lists (tests, or a parent that has them). Without them the wizard loads its own lists. */
  init?: Partial<WizardState>;
  groups?: readonly GroupPick[];
  applicants?: readonly CmApplicationView[];
  /** The slug problem the server answered, shown under the slug field. */
  slugError?: string | null;
  /** Prefill the group by this name (from the unlock queue link). */
  prefill?: string | undefined;
  onClose: () => void;
  onChanged: () => void;
  /** Spaces that already exist: a group with one is listed but cannot be picked. */
  nowMs?: number;
}

export function CreateSpaceWizard({ init, groups: groupsIn, applicants: appsIn, slugError: slugErrorIn, prefill, onClose, onChanged }: WizardProps): React.ReactElement {
  const [w, setW] = useState<WizardState>({ ...WIZARD_START, ...init });
  const [groups, setGroups] = useState<readonly GroupPick[] | null>(groupsIn ?? null);
  const [apps, setApps] = useState<readonly CmApplicationView[] | null>(appsIn ?? null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [slugError, setSlugError] = useState<string | null>(slugErrorIn ?? null);
  const set = (p: Partial<WizardState>): void => setW((x) => ({ ...x, ...p }));

  // The groups of the chosen site come from the admin groups read.
  useEffect(() => {
    if (groupsIn || w.kind !== 'fandom' || w.site === 'hub') return;
    let live = true;
    // U3 #14: the groups of the site that have no space yet (`GET /api/admin/community/groups`).
    void adminApi.groups(w.site).then((r) => {
      if (!live) return;
      if (r.ok) {
        const g = r.data.groups.map((x): GroupPick => ({ target: x.slug, group_id: x.id, name: x.name, status: 'none' }));
        setGroups(g);
        setLoadErr(null);
        const hit = prefill ? g.find((x) => x.name.toLowerCase() === prefill.toLowerCase() && x.status === 'none') : undefined;
        if (hit) setW((x) => (x.pick ? x : { ...x, pick: hit, name: x.name || hit.name, slug: x.slugTouched ? x.slug : slugFromName(hit.name) }));
      } else setLoadErr(failText(r));
    });
    return () => {
      live = false;
    };
  }, [w.site, w.kind, groupsIn, prefill]);
  useEffect(() => {
    if (appsIn || w.step !== 4 || apps !== null) return;
    let live = true;
    void adminApi.applications('accepted').then((r) => {
      if (!live) return;
      if (r.ok) setApps(r.data.applications);
      else {
        setApps([]);
        setLoadErr(failText(r));
      }
    });
    return () => {
      live = false;
    };
  }, [w.step, appsIn, apps]);

  function pickGroup(g: GroupPick): void {
    setW((x) => ({ ...x, pick: g, name: x.name || g.name, slug: x.slugTouched ? x.slug : slugFromName(g.name) }));
  }

  const neededChecklist = wizardChecklist({ kind: w.kind, site: w.site, staffChosen: w.staff.length, welcome: w.welcome, rulesExtra: 0 });
  const ready = checklistReady(neededChecklist);
  const slugLocal = w.slug ? slugProblem(w.slug) : null;
  const stepOk: Record<number, boolean> = {
    1: w.kind === 'lounge' || (w.pick !== null && w.pick.status === 'none'),
    2: w.name.trim().length > 0 && w.name.length <= 60 && w.fandom.length <= 40 && !slugProblem(w.slug) && isHexColour(w.color) && isHexColour(w.textColor),
    3: true,
    4: true,
    5: true,
  };

  const create = async (open: boolean): Promise<void> => {
    set({ busy: true });
    const r = await adminApi.createSpace({
      site: w.site, kind: w.kind, slug: w.slug, name: w.name.trim(), group_id: w.kind === 'fandom' ? (w.pick?.group_id ?? null) : null,
      fandom_name: w.fandom.trim() || null, tagline: w.tagline.trim() || null, welcome: w.welcome.trim() || null, color: w.color, text_color: w.textColor, access: w.access,
    });
    if (!r.ok) {
      const code = r.error.error;
      if (code === 'slug_invalid' || code === 'slug_taken' || code === 'slug_reserved') {
        setSlugError(errorText(r.error));
        set({ busy: false, step: 2 });
        return;
      }
      set({ busy: false, result: { kind: 'err', code, text: code === 'group_taken' ? 'We could not create the space. That group already has one.' : `We could not create the space. ${failText(r)}` } });
      return;
    }
    const space = r.data.space;
    const notes: string[] = [];
    for (const uid of w.staff) {
      const a = (apps ?? []).find((x) => x.user_id === uid);
      const s = await modApi.setRole(space.id, uid, 'moderator');
      if (!s.ok) notes.push(`@${a?.applicant.handle ?? 'staff'} was not appointed: ${failText(s)}`);
    }
    let opened = false;
    if (open) {
      const o = await adminApi.setStatus(space.id, 'open', w.access);
      if (o.ok) opened = true;
      else notes.push(`The space was created as planned but did not open: ${failText(o)}`);
    }
    set({ busy: false, result: { kind: 'ok', spaceId: space.id, name: w.name.trim(), fandomName: w.fandom.trim() || null, opened, access: w.access, notes } });
    onChanged();
  };

  // ---- result states
  if (w.result?.kind === 'ok') {
    const r = w.result;
    return (
      <Panel label="Create space result">
        <div role="status">
          <p className="text-base font-bold text-primary">{r.opened ? `${r.name} space is open.` : `${r.name} space created as planned.`}</p>
          {r.opened ? null : <p className="mt-1 text-sm text-secondary">It shows on the request board as Planned. Open it from this table when the checklist is green.</p>}
          {r.notes.map((n) => <p key={n} className="mt-2 text-sm text-primary">{n}</p>)}
        </div>
        {r.access === 'invite' ? (
          <div className="mt-4 border-t border-default pt-4">
            <p className="mb-2 font-semibold text-primary">Invite code</p>
            <InviteBox spaceId={r.spaceId} spaceName={labelOfSpace({ name: r.name, fandom_name: r.fandomName ?? null })} />
          </div>
        ) : null}
        <div className="mt-4 flex justify-end"><Btn tone="primary" onClick={onClose}>Done</Btn></div>
      </Panel>
    );
  }
  if (w.result?.kind === 'err') {
    return (
      <Panel label="Create space result">
        <div role="alert">
          <p className="text-base font-bold text-primary">{w.result.text}</p>
          <p className="mt-1 text-sm text-secondary">Nothing was saved. Pick another group, or open the existing space.</p>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" onClick={() => set({ result: null, step: 1 })}>Pick another group</Btn>
        </div>
      </Panel>
    );
  }

  const q = w.query.trim().toLowerCase();
  const list = (groups ?? []).filter((g) => !q || g.name.toLowerCase().includes(q));

  return (
    <Panel label="Create space">
      <div className="flex items-baseline justify-between">
        <h3 className="text-base font-bold text-primary">Create space</h3>
        <p className="text-xs text-secondary" aria-live="polite">Step {w.step} of 5 {'·'} {STEP_NAME[w.step - 1]}</p>
      </div>
      <ErrorLine text={loadErr} />

      {w.step === 1 ? (
        <div className="mt-4 flex flex-col gap-4">
          <div className="flex flex-wrap gap-6">
            <Radios
              legend="Site"
              value={w.site}
              options={[{ id: 'kpop', label: SITE_NAME.kpop }, { id: 'anime', label: SITE_NAME.anime }, { id: 'hub', label: SITE_NAME.hub }]}
              onChange={(site) => set({ site, kind: site === 'hub' ? 'lounge' : w.kind, pick: null })}
            />
            <Radios legend="Kind" value={w.kind} options={[{ id: 'fandom', label: 'Space for a group or series', disabled: w.site === 'hub' }, { id: 'lounge', label: 'Lounge (no group)' }]} onChange={(kind) => set({ kind, pick: null })} />
          </div>
          {w.kind === 'fandom' ? (
            <>
              <Field label="Search groups and series">{(id) => <TextInput id={id} type="search" value={w.query} onChange={(e) => set({ query: e.target.value })} />}</Field>
              <ul className="flex max-h-72 flex-col gap-2 overflow-auto" aria-label="Groups and series">
                {list.map((g) => {
                  const taken = g.status !== 'none';
                  const on = w.pick?.target === g.target;
                  return (
                    <li key={g.target}>
                      <label className={`flex items-center gap-3 rounded-lg border border-default p-3 ${taken ? 'opacity-50' : ''} ${on ? 'border-accent border-2' : ''}`}>
                        <input type="radio" name="group" className="h-4 w-4" checked={on} disabled={taken} onChange={() => pickGroup(g)} />
                        <Initials name={g.name} />
                        <span className="flex flex-col">
                          <span className="font-semibold text-primary">{g.name}</span>
                          <span className="text-xs text-secondary">{taken ? 'Already has a space' : SITE_NAME[w.site]}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
                {groups !== null && list.length === 0 ? <li className="text-sm text-secondary">No group matches.</li> : null}
              </ul>
              <p className="text-xs text-secondary">Plays of the last 90 days come from the site's plays query, never a typed number.</p>
            </>
          ) : (
            <p className="text-sm text-secondary">A Lounge has no group. It never rests and does not count in the capacity formula.</p>
          )}
        </div>
      ) : null}

      {w.step === 2 ? (
        <div className="mt-4 grid grid-cols-2 gap-4">
          <Field label="Name (60)">
            {(id) => (
              <TextInput
                id={id}
                maxLength={60}
                value={w.name}
                onChange={(e) => setW((x) => ({ ...x, name: e.target.value, slug: x.slugTouched ? x.slug : slugFromName(e.target.value) }))}
              />
            )}
          </Field>
          <Field label="Slug" hint={w.slug && !slugLocal && !slugError ? 'Free, not a reserved word, as far as the pattern goes. The server checks the rest.' : 'Letters, digits and hyphens.'} error={slugLocal ?? slugError}>
            {(id, d) => (
              <TextInput
                id={id}
                aria-describedby={d}
                aria-invalid={!!(slugLocal ?? slugError) || undefined}
                value={w.slug}
                pattern={SLUG_PATTERN.source}
                onChange={(e) => {
                  setSlugError(null);
                  set({ slug: e.target.value.toLowerCase(), slugTouched: true });
                }}
              />
            )}
          </Field>
          <Field label="Fandom label (40)" hint="The full label fans read, for example STAY space.">{(id) => <TextInput id={id} maxLength={40} value={w.fandom} onChange={(e) => set({ fandom: e.target.value })} />}</Field>
          <Field label="Tagline (120)">{(id) => <TextInput id={id} maxLength={120} value={w.tagline} onChange={(e) => set({ tagline: e.target.value })} />}</Field>
          <div className="col-span-2">
            <Field label="Welcome line (280)" hint="Open needs a welcome line.">{(id, d) => <textarea id={id} aria-describedby={d} maxLength={280} rows={2} className={textareaCls} value={w.welcome} onChange={(e) => set({ welcome: e.target.value })} />}</Field>
          </div>
          <Field label="Display colour" error={isHexColour(w.color) ? null : 'Use a colour like #1F1B17.'}>{(id) => <TextInput id={id} value={w.color} onChange={(e) => set({ color: e.target.value })} />}</Field>
          <Field label="Text colour" error={isHexColour(w.textColor) ? null : 'Use a colour like #F7A8C0.'}>{(id) => <TextInput id={id} value={w.textColor} onChange={(e) => set({ textColor: e.target.value })} />}</Field>
          <div className="col-span-2 flex items-center gap-2 text-xs text-secondary">
            <Initials name={w.name || '?'} bg={isHexColour(w.color) ? w.color : null} fg={isHexColour(w.textColor) ? w.textColor : null} />
            <span>{w.color} {'·'} {w.textColor}</span>
          </div>
        </div>
      ) : null}

      {w.step === 3 ? (
        <div className="mt-4 flex flex-col gap-3">
          <ul className="flex flex-col gap-2">
            <li className="rounded-lg border border-default p-3"><p className="font-semibold text-primary">Posts</p><p className="text-xs text-secondary">Board, public read, preset</p></li>
            <li className="rounded-lg border border-default p-3"><p className="font-semibold text-primary">#general</p><p className="text-xs text-secondary">Live chat, members only, preset</p></li>
          </ul>
          <p className="text-sm text-secondary">Flairs: Discussion, Blog, Analysis, Question, Quiz talk, Comeback, Fan project, Meta. #comebacks and #quiz-talk open later by threshold; the space admin can add 1 event room.</p>
        </div>
      ) : null}

      {w.step === 4 ? (
        <div className="mt-4 flex flex-col gap-3">
          <p className="text-sm text-secondary">{neededChecklist[0]!.label.replace(' besides the owner', '')} needed besides you. Only accepted applicants are listed.</p>
          <ul className="flex flex-col gap-2" aria-label="Accepted applicants">
            {(apps ?? []).filter((a) => a.site_id === w.site).map((a) => {
              const on = w.staff.includes(a.user_id);
              return (
                <li key={a.id}>
                  <label className="flex items-center gap-3 rounded-lg border border-default p-3">
                    <input type="checkbox" className="h-4 w-4" checked={on} onChange={() => set({ staff: on ? w.staff.filter((x) => x !== a.user_id) : [...w.staff, a.user_id] })} />
                    <span className="flex flex-col"><span className="font-semibold text-primary">@{a.applicant.handle}</span><span className="text-xs text-secondary">Applied for {a.target}</span></span>
                  </label>
                </li>
              );
            })}
            {apps !== null && apps.filter((a) => a.site_id === w.site).length === 0 ? <li className="text-sm text-secondary">No accepted applicant on this site yet. Invite more from the request board.</li> : null}
          </ul>
        </div>
      ) : null}

      {w.step === 5 ? (
        <div className="mt-4 flex flex-col gap-4">
          <ul className="flex flex-col gap-2" aria-label="Checklist">
            {neededChecklist.map((c) => (
              <li key={c.id} className="flex items-center justify-between rounded-lg border border-default p-3">
                <span className="text-sm text-primary">{c.label}</span>
                <Chip tone={c.ok ? 'ok' : 'warn'}>{c.ok ? 'Met' : 'Not yet'}: {c.value}</Chip>
              </li>
            ))}
          </ul>
          <Radios legend="Access" value={w.access} options={[{ id: 'invite', label: 'Invite: fans need a code' }, { id: 'open', label: 'Open: any signed-in fan can join' }]} onChange={(access) => set({ access })} />
          {ready ? null : <p className="text-sm text-secondary">{checklistMissing(neededChecklist)}</p>}
        </div>
      ) : null}

      <div className="mt-5 flex items-center justify-between">
        <Btn onClick={onClose}>Cancel</Btn>
        <div className="flex gap-2">
          {w.step > 1 ? <Btn onClick={() => set({ step: (w.step - 1) as WizardState['step'] })}>Back</Btn> : null}
          {w.step < 5 ? (
            <Btn tone="primary" disabled={!stepOk[w.step]} onClick={() => set({ step: (w.step + 1) as WizardState['step'] })}>Next</Btn>
          ) : (
            <>
              <Btn disabled={w.busy} onClick={() => void create(false)}>Create as planned</Btn>
              <Btn tone="primary" disabled={w.busy || !ready} title={ready ? undefined : checklistMissing(neededChecklist)} onClick={() => void create(true)}>Open</Btn>
            </>
          )}
        </div>
      </div>
    </Panel>
  );
}
