'use client';

// S25 "Moderator queue": ModQueueView (the list, drawn from props: every numbered state is a prop) and ModQueue (loads the data, claims an
// item, opens the context view, the action sheet and the appeal review). Lane D (CMD), U2.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { approveBody, dismissBody, escalateBody } from '@/lib/community/action-sheet';
import { errorText } from '@/lib/community/mod-errors';
import {
  P0_EMAIL_LINE, QUEUE_FILTERS, SOURCE_LABEL, ageText, bulkState, claimLine, itemNote, itemTitle, p0Banner, priorityChips, selectable, sheetTargetOf, slaCountdown, sortQueue,
} from '@/lib/community/mod-view';
import { pollWhileVisible } from '@/lib/community/visible-poll';

import { AppealReview } from './appeal-review';
import { ModActionHost } from './action-sheet';
import { QueueItemView } from './queue-item-view';
import { CARD, cx, defaultApi, FOCUS, Live, MUTED, PersonDot, PriorityChip, Skeleton, slaClass, TOUCH, ToggleChip, useNow } from './mod-ui';

import type { ActionId, SheetContext } from '@/lib/community/action-sheet';
import type { CmQueueDetail, CmQueueItem } from '@/lib/community/contract.types';
import type { QueueFilterId, SpaceFacts } from '@/lib/community/mod-view';
import type { StaffRole } from '@/lib/community/permissions';
import type { ModApi } from './mod-ui';

export const EMPTY_QUEUE = { title: 'All clear.', body: (space: string): string => `Nothing is waiting in ${space}.` } as const;
export const READ_ONLY_BANNER = { title: 'Turn on two-step sign-in', body: 'You can read the queue. Every staff action needs two-step sign-in first.', button: 'Turn it on', note: 'Approve, Hide, Act, Dismiss and Escalate are disabled until then.' } as const;

export interface ModQueueViewProps {
  status: 'loading' | 'ready' | 'error';
  items: readonly CmQueueItem[];
  filter: QueueFilterId;
  now: Date;
  viewerId: string;
  /** "STAY space", for the empty state. */
  spaceLabel: string;
  openKey?: string | null;
  selected?: readonly string[];
  readOnly?: boolean;
  error?: string | null;
  channelSlug?: (id: number) => string | null | undefined;
  /** The context view, drawn beside the list (desktop) or over it (phone). */
  detail?: React.ReactNode;
  onFilter?: (f: QueueFilterId) => void;
  onOpen?: (key: string) => void;
  onToggle?: (key: string) => void;
  onBulkAct?: () => void;
  onBulkClear?: () => void;
  onRetry?: () => void;
}

export function ModQueueView(p: ModQueueViewProps): React.ReactElement {
  const items = useMemo(() => sortQueue(p.items), [p.items]);
  const selected = p.selected ?? [];
  const bulk = bulkState(items, selected);
  const banner = p0Banner(items, p.now);
  const chips = priorityChips(items);
  const titleCtx = p.channelSlug ? { channelSlug: p.channelSlug } : {};
  const detailOpen = !!p.detail;

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,420px)_1fr] md:items-start" data-testid="mod-queue">
      <section aria-labelledby="mod-q-h" className={cx('grid gap-3', detailOpen && 'hidden md:grid')}>
        <h2 id="mod-q-h" className="ux-sr">Queue</h2>
        {banner ? (
          <p role="status" className="rounded-xl border border-[var(--ux-no)] bg-[var(--ux-no-soft)] p-3 text-[14px] font-semibold text-[var(--ux-no)]" data-testid="p0-banner">
            {banner} <span className="hidden font-normal md:inline">{P0_EMAIL_LINE}</span>
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Priority targets">
          {chips.map((c) => (
            <span key={c.key} aria-label={c.label} className="inline-flex items-center gap-1 rounded-full border border-[var(--ux-edge)] px-2 py-0.5 text-[12px] font-semibold">
              {c.key} <span className={MUTED}>{c.target}</span>
            </span>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter the queue">
          {QUEUE_FILTERS.map((f) => <ToggleChip key={f.id} on={p.filter === f.id} onClick={() => p.onFilter?.(f.id)}>{f.label}</ToggleChip>)}
        </div>
        {p.readOnly ? <p className={cx('text-[13px]', MUTED)}>{READ_ONLY_BANNER.note}</p> : null}

        {bulk.label ? (
          <div className={cx(CARD, 'flex flex-wrap items-center justify-between gap-2 p-3')} role="region" aria-label="Bulk actions">
            <span className="text-[14px] font-semibold">{bulk.label}</span>
            <span className="flex gap-2">
              <UxButton variant="primary" size="sm" onClick={p.onBulkAct} disabled={!bulk.ok || p.readOnly}>{bulk.actLabel}</UxButton>
              <UxButton variant="ghost" size="sm" onClick={p.onBulkClear}>Clear</UxButton>
            </span>
            {bulk.warning ? <Live className="basis-full text-[var(--ux-no)]">{bulk.warning}</Live> : null}
          </div>
        ) : items.some(selectable) && !p.readOnly ? <p className={cx('text-[13px]', MUTED)}>Select several items of the same author to act on them at once.</p> : null}

        {p.status === 'loading' ? <Skeleton rows={3} /> : null}
        {p.status === 'error' ? (
          <div role="alert" className={cx(CARD, 'grid gap-2 p-4')}>
            <p>{p.error ?? errorText({ error: 'internal' })}</p>
            {p.onRetry ? <UxButton variant="ghost" size="sm" onClick={p.onRetry}>Try again</UxButton> : null}
          </div>
        ) : null}
        {p.status === 'ready' && items.length === 0 ? (
          <div className={cx(CARD, 'p-6 text-center')}>
            <p className="text-[18px] font-semibold">{EMPTY_QUEUE.title}</p>
            <p className={MUTED}>{EMPTY_QUEUE.body(p.spaceLabel)}</p>
          </div>
        ) : null}

        {p.status === 'ready' && items.length > 0 ? (
          <ul className="grid gap-2" aria-label="Queue items">
            {items.map((q) => {
              const sla = slaCountdown(q, p.now);
              const claim = claimLine(q.assigned_to, p.viewerId);
              const note = itemNote(q);
              const open = p.openKey === q.key;
              const title = itemTitle(q, titleCtx);
              return (
                <li key={q.key} className={cx(CARD, 'flex items-start gap-2 p-3', open && 'border-[var(--ux-pink-fill)]')}>
                  {selectable(q) && !p.readOnly ? (
                    <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" aria-label={`Select ${title}`} checked={selected.includes(q.key)} onChange={() => p.onToggle?.(q.key)} />
                  ) : <span className="w-5 shrink-0" aria-hidden="true" />}
                  <button type="button" onClick={() => p.onOpen?.(q.key)} aria-current={open ? 'true' : undefined} className={cx('grid min-w-0 flex-1 gap-1 text-left', TOUCH, FOCUS)}>
                    <span className="flex flex-wrap items-center gap-2">
                      <PriorityChip priority={q.priority} />
                      <span className={cx('text-[13px]', slaClass(sla.tone))}>{sla.label}</span>
                      <span className="rounded-full bg-[var(--ux-surface)] px-2 text-[12px]">{SOURCE_LABEL[q.source]}</span>
                    </span>
                    <span className="break-words text-[15px] font-semibold">{title}</span>
                    {note ? <span className={cx('break-words text-[13px]', MUTED)}>{note}</span> : null}
                    <span className={cx('text-[12px]', MUTED)}>{ageText(q.created_at, p.now)}</span>
                    {claim ? <span className="flex items-center gap-2 text-[13px]"><PersonDot handle={q.assigned_to?.handle ?? '?'} size={20} />{claim}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>
      {p.detail ? <div>{p.detail}</div> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

export interface ModQueueProps {
  space: SpaceFacts & { label: string };
  viewer: { id: string; handle: string; role: StaffRole };
  spaceRules: readonly string[];
  /** The rooms of the space: the queue only knows channel ids. */
  channels: ReadonlyArray<{ id: number; slug: string }>;
  /** aal1: the list is the one the server page passed, nothing is fetched (the routes answer 404) and every action is off. */
  readOnly?: boolean;
  initial?: readonly CmQueueItem[];
  api?: ModApi;
  timeZone?: string;
}

export function ModQueue({ space, viewer, spaceRules, channels, readOnly = false, initial, api = defaultApi, timeZone }: ModQueueProps): React.ReactElement {
  const now = useNow(30000);
  const [filter, setFilter] = useState<QueueFilterId>('all');
  const [items, setItems] = useState<readonly CmQueueItem[]>(initial ?? []);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(initial || readOnly ? 'ready' : 'loading');
  const [error, setError] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [detail, setDetail] = useState<CmQueueDetail | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [radius, setRadius] = useState(10);
  const [sheet, setSheetRaw] = useState<{ ctx: SheetContext; picks: ActionId[]; bulk?: SheetContext[] } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const setSheet = (v: { ctx: SheetContext; picks: ActionId[]; bulk?: SheetContext[] }): void => { setSheetRaw(v); setSheetOpen(true); };
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const channelSlug = useCallback((id: number) => channels.find((c) => c.id === id)?.slug, [channels]);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const load = useCallback(async () => {
    if (readOnly) return;
    const r = await api.queue({ space: space.id, filter });
    if (!alive.current) return;
    if (r.ok) { setItems(r.data.items); setStatus('ready'); setError(null); } else { setStatus('error'); setError(errorText(r.error)); }
  }, [api, filter, readOnly, space.id]);
  useEffect(() => {
    void load();
    if (readOnly) return;
    // CM-1b CMB10: no poll while the tab is hidden; one read when it comes back.
    return pollWhileVisible(() => void load(), 60000, document, window);
  }, [load, readOnly]);

  const open = async (key: string): Promise<void> => {
    setOpenKey(key);
    setDetail(null);
    setFlash(null);
    const item = items.find((q) => q.key === key);
    if (readOnly || !item) return;
    setRadius(10);
    const r = await api.queueItem(key);
    if (!alive.current) return;
    if (!r.ok) { setError(errorText(r.error)); return; }
    setDetail(r.data);
    if (item.report_ids.length) {
      const c = await api.claim(item.report_ids, space.id);
      if (alive.current && c.ok && c.data.assigned.length) setItems((l) => l.map((q) => (q.key === key ? { ...q, assigned_to: { id: viewer.id, handle: viewer.handle } } : q)));
    }
  };

  const ctxOf = (item: CmQueueItem, d: CmQueueDetail | null): SheetContext => ({ role: viewer.role, target: sheetTargetOf(item, d, space, channelSlug), spaceRules, now: new Date() });
  const closeItem = (): void => { setOpenKey(null); setDetail(null); };
  // "Show 10 earlier" and "Show 10 later": the same read with a radius 10 larger (the route clamps it to 10 to 50).
  const more = async (): Promise<void> => {
    if (!openKey || readOnly) return;
    const next = Math.min(50, radius + 10);
    const r = await api.queueItem(openKey, next);
    if (!alive.current) return;
    if (r.ok) { setRadius(next); setDetail(r.data); } else setError(errorText(r.error));
  };
  const afterAction = (msg: string): void => { setFlash(msg); closeItem(); void load(); };
  const direct = async (body: ReturnType<typeof dismissBody>, ok: string): Promise<void> => {
    if (!body) return;
    setBusy(true);
    const r = await api.act(body);
    setBusy(false);
    if (r.ok) afterAction(ok); else setError(errorText(r.error));
  };

  // A new filter shows its own items at once; the fetch then replaces them (the list never lingers under the wrong filter).
  const visible = filter === 'all' ? items : items.filter((q) => q.source === filter);
  const item = items.find((q) => q.key === openKey) ?? null;
  const sel = selected.map((k) => items.find((q) => q.key === k)).filter((q): q is CmQueueItem => !!q);

  let detailNode: React.ReactNode = null;
  if (item && item.source === 'appeals') {
    detailNode = detail ? <AppealReview detail={detail} viewer={viewer} now={now} spaceLabel={space.label} api={api} onBack={closeItem} onDecided={() => afterAction('Done. The fan got a notice.')} readOnly={readOnly} /> : <Skeleton rows={2} />;
  } else if (item && detail) {
    const c = ctxOf(item, detail);
    detailNode = (
      <QueueItemView
        detail={detail} now={now} viewerId={viewer.id} readOnly={readOnly} busy={busy} channelSlug={channelSlug} {...(timeZone ? { timeZone } : {})}
        onBack={closeItem}
        {...(radius < 50 && !readOnly ? { onMore: () => void more() } : {})}
        onReveal={() => { if (openKey) void api.reveal(openKey); }}
        onApprove={() => void direct(approveBody(c.target), 'Approved.')}
        onHide={() => setSheet({ ctx: c, picks: ['hide'] })}
        onAct={() => setSheet({ ctx: c, picks: [] })}
        onDismiss={() => void direct(dismissBody(c.target), 'Dismissed.')}
        onEscalate={() => void direct(escalateBody(c.target, ''), 'Sent to the owner.')}
      />
    );
  } else if (item) detailNode = <Skeleton rows={2} />;

  return (
    <div className="grid gap-3">
      <Live>{flash ?? ''}</Live>
      <ModQueueView
        status={status} items={visible} filter={filter} now={now} viewerId={viewer.id} spaceLabel={space.label} openKey={openKey} selected={selected} readOnly={readOnly}
        error={error} channelSlug={channelSlug} detail={detailNode}
        onFilter={setFilter} onOpen={(k) => void open(k)} onRetry={() => void load()}
        onToggle={(k) => setSelected((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))}
        onBulkClear={() => setSelected([])}
        onBulkAct={() => { const ctxs = sel.map((q) => ctxOf(q, null)); if (ctxs[0]) setSheet({ ctx: ctxs[0], picks: ['hide'], bulk: ctxs }); }}
      />
      {sheet ? (
        <ModActionHost
          key={`${sheet.ctx.target.type}:${sheet.ctx.target.id}:${sheet.picks.join(',')}`}
          ctx={sheet.ctx} open={sheetOpen} initialPicks={sheet.picks} {...(sheet.bulk ? { bulk: sheet.bulk } : {})} api={api}
          onClose={() => { setSheetOpen(false); void load(); }} onUndone={() => void load()}
        />
      ) : null}
    </div>
  );
}
