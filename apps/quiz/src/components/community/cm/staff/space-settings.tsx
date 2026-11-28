'use client';

// S27 "Space settings": six sub-tabs (Rooms, Welcome, Rules, Staff, Notices, Stats) of the Settings tab of the staff container.
// Rooms with slow mode and lock, the event room editor with its limit and its inline errors, the welcome line and tagline, three space
// rules that wait for the owner, appoint and revoke with the probation confirm, the join notices switch. Lane D (CMD), U2.

import { useCallback, useEffect, useRef, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { siteLabel } from '@/lib/community/site-names';
import { errorText } from '@/lib/community/mod-errors';
import { can } from '@/lib/community/permissions';
import { SIZES } from '@/lib/community/types';

import { CARD, cx, defaultApi, FIELD, FOCUS, Live, MUTED, PersonDot, Switch, TOUCH, ToggleChip, useNow } from '../mod/mod-ui';
import { StatsTab } from '../mod/stats-tab';
import { ProposeForm } from './propose-form';
import {
  APPOINT_BODY, APPOINT_CONFIRM, EVENT_KIND_CHOICES, EVENT_LIMIT_TEXT, JOIN_PREVIEW, ROOM_THRESHOLD_LINE, RULE_MAX, SLOW_OPTIONS, belowThreshold, canAppoint, canRemove, eligibleForStaff,
  eventLimit, hasErrors, reorder, roomRows, ruleRows, slugify, staffNote, staffRoleWord, thresholdToday, validateEvent,
} from './staff-view';

import type { CmChannelRow, CmSpaceView, CmStaffRowView, EventBody } from '@/lib/community/contract.types';
import type { MemberRowView } from '@/lib/community/mod-client';
import type { StaffRole } from '@/lib/community/permissions';
import type { EventErrors, EventForm, RoomThreshold } from './staff-view';
import type { ModApi } from '../mod/mod-ui';

export const SETTINGS_TABS = ['Rooms', 'Welcome', 'Rules', 'Staff', 'Notices', 'Stats'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** Lane C's events route has no typed client in mod-client.ts yet (request 3 of U2): a host passes it, or the editor says it is not available. */
export type SaveEvent = (b: EventBody) => Promise<{ ok: true } | { ok: false; error: { error: string } }>;

export interface SpaceSettingsProps {
  space: CmSpaceView;
  channels: readonly CmChannelRow[];
  viewer: { id: string; handle: string; role: StaffRole };
  readOnly?: boolean;
  /** Numbers behind "Create room": messages and posters a day in #general (null: the server page has no numbers, the button stays on). */
  roomThreshold?: RoomThreshold | null;
  api?: ModApi;
  saveEvent?: SaveEvent;
  timeZone?: string;
  /** The clock the first render uses (server render and tests); the page ticks from real time after mount. */
  initialNow?: number;
  /** Board states. */
  initialTab?: SettingsTab;
  initialEditor?: boolean;
  initialErrors?: EventErrors;
  initialForm?: Partial<EventForm>;
  initialStaff?: readonly CmStaffRowView[];
  initialAppoint?: MemberRowView | null;
  initialSaved?: boolean;
}

/** The value of a datetime-local input for an ISO time, in the reader's zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const z = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
}

const EMPTY_FORM: EventForm = { title: '', kind: 'comeback', name: '', starts: '', ends: '', spoiler: false };

export function SpaceSettings(props: SpaceSettingsProps): React.ReactElement {
  const { space: space0, viewer, readOnly = false, roomThreshold = null, api = defaultApi, saveEvent, timeZone } = props;
  const now = useNow(60000, props.initialNow);
  const [tab, setTab] = useState<SettingsTab>(props.initialTab ?? 'Rooms');
  const [space, setSpace] = useState(space0);
  const [channels, setChannels] = useState<readonly CmChannelRow[]>(props.channels);
  const [saved, setSaved] = useState(props.initialSaved ?? false);
  const [err, setErr] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const mayRooms = !readOnly && can(viewer.role, 'manage_rooms').allowed;
  const mayTexts = !readOnly && can(viewer.role, 'edit_space_texts').allowed;
  // Moderators and space admins propose filter terms and links; global staff edit them in the console (a probation moderator cannot).
  const mayPropose = !readOnly && can(viewer.role, 'edit_filters').reason === 'propose_only';
  const failed = (r: { error: { error: string } }): void => { setErr(errorText(r.error)); setSaved(false); };
  const ok = (): void => { setErr(null); setSaved(true); };

  // ---- rooms
  const rows = roomRows(channels, now, timeZone, siteLabel(space.site_id));
  const limit = eventLimit(space, channels);
  const [editor, setEditor] = useState(props.initialEditor ?? false);
  const [limitOpen, setLimitOpen] = useState(false);
  const [roomForm, setRoomForm] = useState<{ name: string } | null>(null);
  const [form, setForm] = useState<EventForm>({ ...EMPTY_FORM, ...props.initialForm });
  const [errors, setErrors] = useState<EventErrors>(props.initialErrors ?? {});
  const [dragId, setDragId] = useState<number | null>(null);
  const [rowEdit, setRowEdit] = useState<{ id: number; name: string; starts: string; ends: string } | null>(null);
  const belowRooms = roomThreshold ? belowThreshold(roomThreshold) : false;

  const patchChannel = async (id: number, patch: Parameters<ModApi['patchChannel']>[1]): Promise<void> => {
    const r = await api.patchChannel(id, patch);
    if (!r.ok) return failed(r);
    setChannels((l) => l.map((c) => (c.id === id ? r.data.channel : c)));
    ok();
  };
  const move = async (id: number, dir: -1 | 1): Promise<void> => {
    const order = reorder(rows, id, dir);
    if (!order) return;
    for (let i = 0; i < order.length; i++) {
      const cid = order[i]!;
      const c = channels.find((x) => x.id === cid);
      if (c && c.sort !== i + 1) await patchChannel(cid, { sort: i + 1 });
    }
  };
  const createEvent = async (): Promise<void> => {
    const e = validateEvent(form, channels, timeZone);
    setErrors(e);
    if (hasErrors(e)) return;
    const c = await api.createChannel({
      space: space.id, kind: 'event', slug: slugify(form.name), name: form.name.trim(), spoiler_room: form.spoiler,
      starts_at: new Date(form.starts).toISOString(), ends_at: new Date(form.ends).toISOString(),
    });
    if (!c.ok) { setErrors(c.error.error === 'slug_taken' ? { name: 'This room name is taken in this space.' } : {}); return failed(c); }
    setChannels((l) => [...l, c.data.channel]);
    if (saveEvent) {
      const ev = await saveEvent({ space: space.id, kind: form.kind, title: form.title.trim(), starts_at: new Date(form.starts).toISOString(), ends_at: new Date(form.ends).toISOString(), channel: c.data.channel.id });
      if (!ev.ok) return failed(ev);
    }
    setSpace((s) => ({ ...s, open_event_room: c.data.channel.id }));
    setEditor(false);
    setForm(EMPTY_FORM);
    ok();
  };
  const archiveEvent = async (id: number): Promise<void> => {
    await patchChannel(id, { status: 'archived' });
    setSpace((s) => (s.open_event_room === id ? { ...s, open_event_room: null } : s));
  };
  const saveRow = async (): Promise<void> => {
    if (!rowEdit) return;
    const c = channels.find((x) => x.id === rowEdit.id);
    const name = rowEdit.name.trim();
    if (!c || !name) return;
    const patch: Parameters<ModApi['patchChannel']>[1] = { name };
    if (c.kind === 'event' && rowEdit.starts && rowEdit.ends) { patch.starts_at = new Date(rowEdit.starts).toISOString(); patch.ends_at = new Date(rowEdit.ends).toISOString(); }
    await patchChannel(rowEdit.id, patch);
    setRowEdit(null);
  };
  const createRoom = async (): Promise<void> => {
    if (!roomForm) return;
    const slug = slugify(roomForm.name);
    const c = await api.createChannel({ space: space.id, kind: 'chat', slug, name: roomForm.name.trim() });
    if (!c.ok) return failed(c);
    setChannels((l) => [...l, c.data.channel]);
    setRoomForm(null);
    ok();
  };

  // ---- welcome and rules
  const [welcome, setWelcome] = useState(space0.welcome ?? '');
  const [tagline, setTagline] = useState(space0.tagline ?? '');
  const [posts, setPosts] = useState<readonly { id: number; title: string; pinned: boolean }[]>([]);
  const [pinId, setPinId] = useState<number | null>(null);
  useEffect(() => {
    if (tab !== 'Welcome' || readOnly) return;
    void api.posts(space0.id).then((r) => {
      if (!alive.current || !r.ok) return;
      const l = r.data.posts.slice(0, 5).map((p) => ({ id: p.id, title: p.title, pinned: p.pinned }));
      setPosts(l);
      setPinId(l.find((p) => p.pinned)?.id ?? null);
    });
  }, [tab, readOnly, api, space0.id]);
  const [ruleText, setRuleText] = useState<string[]>(() => ruleRows(space0).map((r) => r.text));
  const patchSpace = async (patch: Parameters<ModApi['patchSpace']>[1]): Promise<void> => {
    const r = await api.patchSpace(space.id, patch);
    if (!r.ok) return failed(r);
    setSpace((s) => ({ ...s, ...r.data.space }));
    ok();
  };

  const saveWelcome = async (): Promise<void> => {
    await patchSpace({ welcome: welcome.trim() || null, tagline: tagline.trim() || null });
    const was = posts.find((p) => p.pinned)?.id ?? null;
    if (pinId !== null && pinId !== was) {
      if (was !== null) await api.pinPost(was, false);
      const r = await api.pinPost(pinId, true);
      if (!r.ok) return failed(r);
      setPosts((l) => l.map((p) => ({ ...p, pinned: p.id === pinId })));
    }
  };

  // ---- staff
  const [staff, setStaff] = useState<readonly CmStaffRowView[]>(props.initialStaff ?? []);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<MemberRowView[]>([]);
  const [confirm, setConfirm] = useState<MemberRowView | null>(props.initialAppoint ?? null);
  const loadStaff = useCallback(async () => {
    const r = await api.staff(space.id);
    if (alive.current && r.ok) setStaff(r.data.staff);
  }, [api, space.id]);
  useEffect(() => { if (tab === 'Staff' && !readOnly && !props.initialStaff) void loadStaff(); }, [tab, readOnly, loadStaff, props.initialStaff]);
  const search = async (): Promise<void> => {
    const r = await api.members(space.id, { q });
    if (r.ok) setFound(r.data.members.filter((m) => m.role === 'member').slice(0, SIZES.memberSearchRows)); else failed(r);
  };
  const appoint = async (m: MemberRowView): Promise<void> => {
    const r = await api.setRole(space.id, m.user.id, 'moderator');
    setConfirm(null);
    if (!r.ok) return failed(r);
    ok();
    setFound([]);
    void loadStaff();
  };
  const revoke = async (r0: CmStaffRowView): Promise<void> => {
    const r = await api.setRole(space.id, r0.user.id, null);
    if (!r.ok) return failed(r);
    ok();
    void loadStaff();
  };

  const h = (t: string): React.ReactElement => <h3 className="text-[18px] font-semibold">{t}</h3>;

  return (
    <section aria-labelledby="set-h" className="grid min-w-0 gap-4 [&>*]:min-w-0" data-testid="space-settings">
      <h2 id="set-h" className="ux-sr">Settings</h2>
      <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
        {SETTINGS_TABS.map((t) => (
          <button key={t} type="button" aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); setErr(null); setSaved(false); }}
            className={cx('rounded-full border px-4 text-[15px]', TOUCH, FOCUS, tab === t ? 'border-[var(--ux-pink-fill)] bg-[var(--ux-pink-soft)] font-bold text-[var(--ux-pink-soft-ink)]' : 'border-[var(--ux-edge)] font-medium')}>{t}</button>
        ))}
      </nav>
      <Live className="min-h-[1.5em] font-semibold text-[var(--ux-ok)]">{saved && !err ? 'Saved' : ''}</Live>
      {err ? <Live role="alert" className="text-[var(--ux-no)]">{err}</Live> : null}
      {!mayRooms && !readOnly ? <p className={cx('text-[14px]', MUTED)}>Space admins change these settings.</p> : null}

      {tab === 'Rooms' ? (
        <div className="grid min-w-0 gap-4 [&>*]:min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>{h('Rooms')}<p className={cx('text-[14px]', MUTED)}>Drag to reorder. The board and #general are always there.</p></div>
            <div className="flex flex-wrap gap-2">
              <UxButton variant="ghost" disabled={!mayRooms || belowRooms} onClick={() => setRoomForm({ name: '' })}>Create room</UxButton>
              <UxButton variant="primary" disabled={!mayRooms} onClick={() => (limit.reached ? setLimitOpen(true) : setEditor(true))}>Create event room</UxButton>
            </div>
          </div>
          <p className={cx('text-[13px]', MUTED)}>{ROOM_THRESHOLD_LINE}{roomThreshold && thresholdToday(roomThreshold) ? ` ${thresholdToday(roomThreshold)}` : ''}</p>

          {roomForm ? (
            <div className={cx(CARD, 'grid gap-2 p-4')}>
              <label className="grid gap-1 text-[14px] font-semibold">Room name ({SIZES.channelName})
                <input className={FIELD} maxLength={SIZES.channelName} value={roomForm.name} onChange={(e) => setRoomForm({ name: e.target.value })} />
              </label>
              <div className="flex justify-end gap-2"><UxButton variant="ghost" onClick={() => setRoomForm(null)}>Cancel</UxButton><UxButton variant="primary" disabled={!roomForm.name.trim()} onClick={() => void createRoom()}>Create</UxButton></div>
            </div>
          ) : null}

          {rowEdit ? (
            <form className={cx(CARD, 'grid gap-2 p-4')} aria-label="Edit room" onSubmit={(e) => { e.preventDefault(); void saveRow(); }}>
              <label className="grid gap-1 text-[14px] font-semibold">Room name ({SIZES.channelName})
                <input className={FIELD} maxLength={SIZES.channelName} value={rowEdit.name} onChange={(e) => setRowEdit({ ...rowEdit, name: e.target.value })} />
              </label>
              {channels.find((x) => x.id === rowEdit.id)?.kind === 'event' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1 text-[14px] font-semibold">Starts<input type="datetime-local" className={FIELD} value={rowEdit.starts} onChange={(e) => setRowEdit({ ...rowEdit, starts: e.target.value })} /></label>
                  <label className="grid gap-1 text-[14px] font-semibold">Ends ({SIZES.eventRoomMaxDays} days at most)<input type="datetime-local" className={FIELD} value={rowEdit.ends} onChange={(e) => setRowEdit({ ...rowEdit, ends: e.target.value })} /></label>
                </div>
              ) : null}
              <div className="flex justify-end gap-2"><UxButton variant="ghost" onClick={() => setRowEdit(null)}>Cancel</UxButton><UxButton variant="primary" type="submit" disabled={!rowEdit.name.trim()}>Save</UxButton></div>
            </form>
          ) : null}

          <div className={cx(CARD, 'overflow-x-auto', FOCUS)} role="region" aria-label="Rooms of the space, scrolls sideways" tabIndex={0}>
            <table className="w-full min-w-[640px] border-collapse text-left text-[14px]">
              <caption className="ux-sr">Rooms of the space</caption>
              <thead><tr className="border-b border-[var(--ux-line)] text-[13px]"><th scope="col" className="px-3 py-2">Room</th><th scope="col" className="px-3 py-2">Status</th><th scope="col" className="px-3 py-2">Slow mode</th><th scope="col" className="px-3 py-2">Lock</th><th scope="col" className="relative px-3 py-2"><span className="ux-sr">Actions</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} draggable={r.movable && mayRooms} onDragStart={() => setDragId(r.id)} onDragOver={(e) => { if (dragId !== null && r.movable) e.preventDefault(); }}
                    onDrop={() => { if (dragId !== null && dragId !== r.id) { const from = rows.findIndex((x) => x.id === dragId); const to = rows.findIndex((x) => x.id === r.id); void move(dragId, to > from ? 1 : -1); } setDragId(null); }}
                    className="border-b border-[var(--ux-line-2)] align-top">
                    <td className="px-3 py-2">
                      <div className="flex items-start gap-2">
                        {r.movable && mayRooms ? (
                          <span className="flex items-center gap-1">
                            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={MUTED}><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" /></svg>
                            <button type="button" aria-label={`Move up ${r.name}`} className={cx('px-1', FOCUS)} onClick={() => void move(r.id, -1)}>Up</button>
                            <button type="button" aria-label={`Move down ${r.name}`} className={cx('px-1', FOCUS)} onClick={() => void move(r.id, 1)}>Down</button>
                          </span>
                        ) : <span className={cx('w-8 text-[12px]', MUTED)}>Fixed</span>}
                        <div><p className="font-semibold">{r.name}</p><p className={cx('text-[13px]', MUTED)}>{r.sub}</p></div>
                      </div>
                    </td>
                    <td className="px-3 py-2"><span className="rounded-full bg-[var(--ux-surface)] px-2 py-0.5 text-[12px] font-semibold">{r.status}</span></td>
                    <td className="px-3 py-2">
                      {r.slowable ? (
                        <select aria-label={`Slow mode for ${r.name}`} className={cx(FIELD, 'w-auto', TOUCH)} value={r.slow} disabled={!mayRooms} onChange={(e) => void patchChannel(r.id, { slow_mode_s: Number(e.target.value) })}>
                          {SLOW_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      ) : <span className={MUTED}>{r.slowNote}</span>}
                    </td>
                    <td className="px-3 py-2">
                      {r.lockable ? <Switch on={r.locked} label={`Lock ${r.name}`} disabled={!mayRooms} onChange={(v) => void patchChannel(r.id, { status: v ? 'locked' : 'open' })} /> : <span className={MUTED}>-</span>}
                    </td>
                    <td className="px-3 py-2">
                      <span className="flex justify-end gap-2">
                        {mayRooms && r.kind === 'chat' ? <UxButton variant="ghost" size="sm" aria-label={`Rename ${r.name}`} onClick={() => setRowEdit({ id: r.id, name: r.name.replace(/^#/, ''), starts: '', ends: '' })}>Rename</UxButton> : null}
                        {mayRooms && r.kind === 'event' && r.status !== 'Archived' ? (
                          <>
                            <UxButton variant="ghost" size="sm" aria-label={`Edit ${r.name}`} onClick={() => { const c = channels.find((x) => x.id === r.id); setRowEdit({ id: r.id, name: r.name, starts: toLocalInput(c?.starts_at ?? null), ends: toLocalInput(c?.ends_at ?? null) }); }}>Edit</UxButton>
                            <UxButton variant="ghost" size="sm" aria-label={`Archive ${r.name}`} onClick={() => void archiveEvent(r.id)}>Archive</UxButton>
                          </>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={cx('text-[13px]', MUTED)}>A lock makes the room read-only for members and notifies the owner.</p>

          {limitOpen && limit.reached ? (
            <div className={cx(CARD, 'grid gap-2 p-4')} role="alert" data-testid="event-limit">
              {h('Create event room')}
              <p className="font-semibold">{EVENT_LIMIT_TEXT}</p>
              <p className={MUTED}>{limit.line}</p>
              <div><UxButton variant="ghost" onClick={() => setLimitOpen(false)}>Close</UxButton></div>
            </div>
          ) : null}

          {editor ? (
            <form className={cx(CARD, 'grid gap-3 p-4')} aria-labelledby="ev-h" onSubmit={(e) => { e.preventDefault(); void createEvent(); }} data-testid="event-editor">
              <h3 id="ev-h" className="text-[18px] font-semibold">Create event room</h3>
              <Field label={`Title (${SIZES.eventTitle})`} error={errors.title}><input className={FIELD} maxLength={SIZES.eventTitle} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-invalid={!!errors.title || undefined} /></Field>
              <fieldset className="grid gap-2 border-0 p-0"><legend className="mb-1 text-[14px] font-semibold">Kind</legend>
                <div className="flex flex-wrap gap-2">{EVENT_KIND_CHOICES.map((k) => <ToggleChip key={k.value} on={form.kind === k.value} onClick={() => setForm({ ...form, kind: k.value })}>{k.label}</ToggleChip>)}</div>
              </fieldset>
              <Field label={`Room name (${SIZES.channelName})`} error={errors.name}><input className={FIELD} maxLength={SIZES.channelName} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-invalid={!!errors.name || undefined} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Starts" error={errors.starts}><input type="datetime-local" className={FIELD} value={form.starts} onChange={(e) => setForm({ ...form, starts: e.target.value })} /></Field>
                <Field label={`Ends (${SIZES.eventRoomMaxDays} days at most)`} error={errors.ends}><input type="datetime-local" className={FIELD} value={form.ends} onChange={(e) => setForm({ ...form, ends: e.target.value })} /></Field>
              </div>
              <label className="flex min-h-[44px] items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5" checked={form.spoiler} onChange={(e) => setForm({ ...form, spoiler: e.target.checked })} />Spoiler room (asks once on entry)</label>
              <p className={cx('text-[13px]', MUTED)}>Read-only after the end, archived 7 days later.</p>
              <div className="flex justify-end gap-2"><UxButton variant="ghost" onClick={() => setEditor(false)}>Cancel</UxButton><UxButton variant="primary" type="submit">Create</UxButton></div>
            </form>
          ) : null}
        </div>
      ) : null}

      {tab === 'Welcome' ? (
        <div className="grid max-w-xl gap-3">
          {h('Welcome')}
          <Field label={`Welcome line (${SIZES.welcome})`}>
            <textarea className={FIELD} rows={3} maxLength={SIZES.welcome} value={welcome} disabled={!mayTexts} onChange={(e) => setWelcome(e.target.value)} />
            <span className={cx('text-right text-[13px]', MUTED)}>{welcome.length} / {SIZES.welcome}</span>
          </Field>
          <Field label={`Tagline (${SIZES.tagline})`}>
            <input className={FIELD} maxLength={SIZES.tagline} value={tagline} disabled={!mayTexts} onChange={(e) => setTagline(e.target.value)} />
            <span className={cx('text-right text-[13px]', MUTED)}>{tagline.length} / {SIZES.tagline}</span>
          </Field>
          {posts.length > 0 ? (
            <fieldset className="grid gap-2 border-0 p-0" disabled={!mayTexts}>
              <legend className="mb-1 text-[14px] font-semibold">Pinned post on the overview</legend>
              {posts.map((p) => (
                <label key={p.id} className={cx(CARD, 'flex min-h-[44px] items-center gap-2 px-3 py-2 text-[14px]', pinId === p.id ? 'border-[var(--ux-ink)]' : '')}>
                  <input type="radio" name="pin-post" className="h-5 w-5" checked={pinId === p.id} onChange={() => setPinId(p.id)} />{p.title}
                </label>
              ))}
            </fieldset>
          ) : null}
          <div><UxButton variant="primary" disabled={!mayTexts} onClick={() => void saveWelcome()}>Save</UxButton></div>
        </div>
      ) : null}

      {tab === 'Rules' ? (
        <div className="grid max-w-xl gap-3">
          {h('Space rules')}
          <p className={cx('text-[14px]', MUTED)}>Up to {SIZES.rulesExtraMax}, on top of R1 to R10. A change waits for the owner.</p>
          {ruleRows(space).map((r, i) => (
            <div key={r.code} className={cx(CARD, 'grid gap-1 p-3')}>
              <label className="text-[14px] font-semibold" htmlFor={`rule-${r.code}`}>{r.code}</label>
              <input id={`rule-${r.code}`} className={FIELD} maxLength={RULE_MAX} placeholder={r.placeholder} value={ruleText[i] ?? ''} disabled={!mayTexts} onChange={(e) => setRuleText((l) => l.map((x, j) => (j === i ? e.target.value : x)))} />
              <p className={cx('text-[13px]', r.status === 'Approved' ? 'text-[var(--ux-ok)]' : MUTED)}>{r.status}</p>
            </div>
          ))}
          <div><UxButton variant="primary" disabled={!mayTexts} onClick={() => void patchSpace({ rules_extra: ruleText.map((t) => t.trim()).filter(Boolean) })}>Save</UxButton></div>
          {mayPropose ? <ProposeForm api={api} /> : null}
        </div>
      ) : null}

      {tab === 'Staff' ? (
        <div className="grid max-w-2xl gap-4">
          {h('Staff')}
          <ul className="grid gap-2" aria-label="Staff of this space">
            {staff.filter((s) => s.role !== 'system').map((s) => {
              const note = staffNote(s, viewer.id, now, timeZone);
              return (
                <li key={`${s.user.id}-${s.role}`} className={cx(CARD, 'flex items-center gap-3 p-3')}>
                  <PersonDot handle={s.user.handle} size={36} />
                  <div className="min-w-0 flex-1"><p className="font-semibold">@{s.user.handle} <span className={cx('font-normal', MUTED)}>· {staffRoleWord(s.role)}</span></p>{note ? <p className={cx('text-[13px]', MUTED)}>{note}</p> : null}</div>
                  {!readOnly && canRemove(viewer, s) ? <UxButton variant="ghost" size="sm" onClick={() => void revoke(s)} aria-label={`Remove @${s.user.handle}`}>Remove</UxButton> : null}
                </li>
              );
            })}
          </ul>
          {canAppoint(viewer.role) ? (
            <div className="grid gap-2">
              <form className="flex flex-wrap items-end gap-2" role="search" onSubmit={(e) => { e.preventDefault(); void search(); }}>
                <label className="grid min-w-0 flex-1 gap-1 text-[14px] font-semibold">Appoint from members
                  <input type="search" className={FIELD} placeholder="Search by handle" value={q} onChange={(e) => setQ(e.target.value)} disabled={readOnly} />
                </label>
                <UxButton variant="ghost" type="submit" disabled={readOnly}>Search</UxButton>
              </form>
              <ul className="grid gap-2">
                {found.map((m) => (
                  <li key={m.user.id} className={cx(CARD, 'flex items-center gap-3 p-3')}>
                    <PersonDot handle={m.user.handle} size={36} />
                    <div className="min-w-0 flex-1"><p className="font-semibold">@{m.user.handle}</p><p className={cx('text-[13px]', MUTED)}>Eligible for staff: {eligibleForStaff(m) ? 'yes' : 'not yet'}</p></div>
                    <UxButton variant="primary" size="sm" disabled={readOnly || !eligibleForStaff(m)} onClick={() => setConfirm(m)} aria-label={`Appoint @${m.user.handle}`}>Appoint</UxButton>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {confirm ? (
            <div role="alertdialog" aria-labelledby="appoint-t" aria-describedby="appoint-b" className={cx(CARD, 'grid gap-3 p-4')} data-testid="appoint-confirm">
              <h4 id="appoint-t" className="text-[17px] font-semibold">{APPOINT_CONFIRM(confirm.user.handle)}</h4>
              <p id="appoint-b" className="text-[14px]">{APPOINT_BODY}</p>
              <div className="flex justify-end gap-2"><UxButton variant="ghost" onClick={() => setConfirm(null)}>Cancel</UxButton><UxButton variant="primary" onClick={() => void appoint(confirm)}>Appoint</UxButton></div>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'Notices' ? (
        <div className="grid max-w-xl gap-3">
          {h('Join notices')}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[15px]">One line a day in #general when fans join</span>
            <Switch on={space.settings.join_notices} label="Join notices" disabled={!mayTexts} onChange={(v) => void patchSpace({ join_notices: v })} />
          </div>
          <p className={cx('text-[14px]', space.settings.join_notices ? '' : 'opacity-40')}>{JOIN_PREVIEW}</p>
          <p className={cx('text-[13px]', MUTED)}>Real joins only, never padded. At most one line per day.</p>
        </div>
      ) : null}

      {tab === 'Stats' ? <StatsTab /> : null}
    </section>
  );
}

function Field({ label, error, children }: { label: string; error?: string | undefined; children: React.ReactNode }): React.ReactElement {
  return (
    <label className="grid gap-1 text-[14px] font-semibold">
      {label}
      {children}
      {error ? <span role="alert" className="text-[13px] font-normal text-[var(--ux-no)]">{error}</span> : null}
    </label>
  );
}
