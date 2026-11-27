'use client';

// S28 "Audit log": AuditLogView (drawn from props, every state of the board is a prop) and AuditLog (loads cm_audit through modApi.log,
// 50 rows at a time). What each role may read is plan 6.2 (lib/community/audit-view.ts). Lane D (CMD), U2.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import {
  AUDIT_COLUMNS, DATE_RANGES, DEFAULT_FILTERS, EMPTY_LOG, END_LOG, FORBIDDEN_LOG, ACTION_FILTER_OPTIONS, applyLocalFilters, auditCsv, auditLine, canExportCsv, isDefaultFilters,
  rangeFrom, scopeNote, staffOptions, SYSTEM_VALUE,
} from '@/lib/community/audit-view';
import { errorText } from '@/lib/community/mod-errors';
import { CARD, cx, defaultApi, FIELD, FOCUS, Live, MUTED, Skeleton } from '../mod/mod-ui';

import type { AuditFilters, StaffOption } from '@/lib/community/audit-view';
import type { CmAuditRow, CmSpaceView } from '@/lib/community/contract.types';
import type { StaffRole } from '@/lib/community/permissions';
import type { ModApi } from '../mod/mod-ui';

export interface AuditLogViewProps {
  status: 'loading' | 'ready' | 'forbidden' | 'error';
  rows: readonly CmAuditRow[];
  role: StaffRole;
  filters: AuditFilters;
  staff: readonly StaffOption[];
  /** Another page exists. */
  hasMore: boolean;
  /** The last page was read: "This is the start of the log." */
  ended?: boolean;
  timeZone?: string;
  error?: string | null;
  basePath?: string;
  onFilters?: (f: AuditFilters) => void;
  onMore?: () => void;
  onExport?: () => void;
}

/** "/community/stray-kids/mod" + "members?q=x" gives "/community/stray-kids/mod/members?q=x"; a post path hangs off the space ("/community/stray-kids/p/9"). */
function targetHref(basePath: string | undefined, path: string): string {
  const mod = basePath ?? '';
  return path.startsWith('members') ? `${mod}/${path}` : `${mod.replace(/\/mod$/, '')}/${path}`;
}

const SELECT = cx(FIELD, 'min-h-[44px] md:min-h-[36px] w-auto');

export function AuditLogView(p: AuditLogViewProps): React.ReactElement {
  const note = scopeNote(p.role);
  const sentinel = useRef<HTMLDivElement>(null);
  const more = p.onMore;
  const canMore = p.status === 'ready' && p.hasMore;
  // Older rows load on scroll, 50 at a time (board S28); the button stays for keyboards and for browsers without IntersectionObserver.
  useEffect(() => {
    const el = sentinel.current;
    if (!canMore || !el || !more || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) more(); }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [canMore, more, p.rows.length]);
  const lines = p.rows.map((r) => auditLine(r, p.timeZone));
  const exportOk = canExportCsv(p.role);
  const set = (patch: Partial<AuditFilters>): void => p.onFilters?.({ ...p.filters, ...patch });

  return (
    <section aria-labelledby="audit-h" className="grid min-w-0 gap-4 [&>*]:min-w-0" data-testid="audit-log">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="audit-h" className="text-[20px] font-semibold">Log</h2>
        {p.status !== 'forbidden' ? (
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-[13px] font-semibold">Staff
              <select className={SELECT} value={p.filters.staff} onChange={(e) => set({ staff: e.target.value })}>
                {p.staff.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-[13px] font-semibold">Action
              <select className={SELECT} value={p.filters.action} onChange={(e) => set({ action: e.target.value as AuditFilters['action'] })}>
                <option value="all">All actions</option>
                {ACTION_FILTER_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-[13px] font-semibold">Date
              <select className={SELECT} value={p.filters.range} onChange={(e) => set({ range: e.target.value as AuditFilters['range'] })}>
                {DATE_RANGES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </label>
            <UxButton variant="ghost" onClick={p.onExport} disabled={!exportOk || !p.onExport} title={exportOk ? undefined : 'Owner only'}>Export CSV</UxButton>
          </div>
        ) : null}
      </div>

      {note ? (
        <div className={cx(CARD, 'p-4')} role="note">
          <p className="text-[15px] font-semibold">{note.title}</p>
          <p className={cx('text-[14px]', MUTED)}>{note.body}</p>
        </div>
      ) : null}

      {p.status === 'loading' ? <Skeleton rows={4} /> : null}
      {p.status === 'forbidden' ? (
        <div className={cx(CARD, 'p-6 text-center')} role="alert" data-testid="audit-forbidden">
          <p className="text-[18px] font-semibold">{FORBIDDEN_LOG.title}</p>
          <p className={MUTED}>{FORBIDDEN_LOG.body}</p>
        </div>
      ) : null}
      {p.status === 'error' ? <Live role="alert" className="text-[var(--ux-no)]">{p.error ?? errorText({ error: 'internal' })}</Live> : null}

      {p.status === 'ready' && lines.length === 0 ? (
        <div className={cx(CARD, 'p-6 text-center')} data-testid="audit-empty">
          <p className="text-[18px] font-semibold">{EMPTY_LOG.title}</p>
          <p className={MUTED}>{EMPTY_LOG.body}</p>
          {!isDefaultFilters(p.filters) ? <div className="mt-3"><UxButton variant="ghost" onClick={() => p.onFilters?.(DEFAULT_FILTERS)}>{EMPTY_LOG.button}</UxButton></div> : null}
        </div>
      ) : null}

      {p.status === 'ready' && lines.length > 0 ? (
        <div className={cx(CARD, 'overflow-x-auto', FOCUS)} role="region" aria-label="Moderation log, scrolls sideways" tabIndex={0}>
          <table className="w-full min-w-[960px] border-collapse text-left text-[14px]">
            <caption className="ux-sr">Moderation actions, newest first</caption>
            <thead>
              <tr className="border-b border-[var(--ux-line)] text-[13px]">
                {AUDIT_COLUMNS.map((c) => <th key={c} scope="col" className="px-3 py-2 font-semibold">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.key} className="border-b border-[var(--ux-line-2)] align-top">
                  <td className="whitespace-nowrap px-3 py-2">{l.at}</td>
                  <td className="px-3 py-2"><span className="font-medium">{l.who}</span><br /><span className={cx('text-[12px]', MUTED)}>{l.role}</span></td>
                  <td className="px-3 py-2">
                    <span className={cx('rounded-full px-2 py-0.5 text-[12px] font-semibold', l.tone === 'restrict' ? 'bg-[var(--ux-no-soft)] text-[var(--ux-no)]' : l.tone === 'restore' ? 'bg-[var(--ux-ok-soft)] text-[var(--ux-ok)]' : 'bg-[var(--ux-surface)]')}>{l.action}</span>
                  </td>
                  <td className="px-3 py-2">{l.targetPath ? <a className="underline underline-offset-2" href={targetHref(p.basePath, l.targetPath)}>{l.target}</a> : l.target}{l.targetUser ? <><br /><span className={cx('text-[12px]', MUTED)}>{l.targetUser}</span></> : null}</td>
                  <td className="px-3 py-2">{l.rule}</td>
                  <td className="max-w-[320px] px-3 py-2 break-words">{l.reason}</td>
                  <td className="px-3 py-2">{l.automated ? 'Yes' : 'No'}</td>
                  <td className="whitespace-nowrap px-3 py-2">{l.duration}</td>
                  <td className="whitespace-nowrap px-3 py-2">{l.linked}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {p.status === 'ready' && lines.length > 0 && p.hasMore ? <div ref={sentinel}><UxButton variant="ghost" onClick={p.onMore}>Show older rows</UxButton></div> : null}
      {p.status === 'ready' && lines.length > 0 && p.ended && !p.hasMore ? (
        <div className={cx(CARD, 'p-4 text-center')} data-testid="audit-end">
          <p className="text-[15px] font-semibold">{END_LOG.title}</p>
          <p className={cx('text-[14px]', MUTED)}>{END_LOG.body}</p>
        </div>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------

export interface AuditLogProps {
  space: Pick<CmSpaceView, 'id'>;
  viewer: { id: string; handle: string; role: StaffRole };
  readOnly?: boolean;
  basePath?: string;
  api?: ModApi;
  timeZone?: string;
  /** Rows already read (server render and tests): the first page is not fetched. */
  initialRows?: readonly CmAuditRow[];
}

const PAGE = 50;

export function AuditLog({ space, viewer, readOnly, basePath, api = defaultApi, timeZone, initialRows }: AuditLogProps): React.ReactElement {
  const [filters, setFilters] = useState<AuditFilters>(DEFAULT_FILTERS);
  const [rows, setRows] = useState<CmAuditRow[]>(initialRows ? [...initialRows] : []);
  const [cursor, setCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<AuditLogViewProps['status']>(readOnly ? 'forbidden' : initialRows ? 'ready' : 'loading');
  const [error, setError] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffOption[]>(staffOptions([]));
  const [ended, setEnded] = useState(false);
  const alive = useRef(true);
  const busy = useRef(false);
  useEffect(() => () => { alive.current = false; }, []);

  useEffect(() => {
    if (readOnly || viewer.role === 'probation' || viewer.role === 'moderator') return;
    void api.staff(space.id).then((r) => { if (alive.current && r.ok) setStaff(staffOptions(r.data.staff.filter((s) => s.role !== 'system').map((s) => ({ id: s.user.id, handle: s.user.handle })))); });
  }, [api, readOnly, space.id, viewer.role]);

  const fetchPage = useCallback(async (after: string | null): Promise<void> => {
    if (readOnly || (after && busy.current)) return;
    busy.current = true;
    if (!after) setStatus('loading');
    const r = await api.log({
      space: space.id, limit: PAGE, from: rangeFrom(filters.range, new Date()),
      ...(filters.staff !== 'all' && filters.staff !== SYSTEM_VALUE ? { staff: filters.staff } : {}),
      ...(filters.action !== 'all' ? { action: filters.action } : {}), ...(after ? { cursor: after } : {}),
    });
    busy.current = false;
    if (!alive.current) return;
    if (!r.ok) {
      if (r.error.error === 'forbidden' || r.status === 404) setStatus('forbidden'); else { setStatus('error'); setError(errorText(r.error)); }
      return;
    }
    setRows((l) => (after ? [...l, ...r.data.rows] : r.data.rows));
    setCursor(r.data.next_cursor);
    setEnded(r.data.next_cursor === null);
    setStatus('ready');
  }, [api, filters, readOnly, space.id]);
  useEffect(() => { if (!initialRows) void fetchPage(null); }, [fetchPage, initialRows]);

  const shown = useMemo(() => applyLocalFilters(rows, filters), [rows, filters]);
  const exportCsv = (): void => {
    const url = URL.createObjectURL(new Blob([auditCsv(shown)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'community-log.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AuditLogView
      status={status} rows={shown} role={viewer.role} filters={filters} staff={staff} hasMore={cursor !== null} ended={ended} error={error} {...(timeZone ? { timeZone } : {})} {...(basePath ? { basePath } : {})}
      onFilters={setFilters} onMore={() => void fetchPage(cursor)} {...(canExportCsv(viewer.role) ? { onExport: exportCsv } : {})}
    />
  );
}
