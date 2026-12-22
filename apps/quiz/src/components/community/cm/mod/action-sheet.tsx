'use client';

// S26 "Mod action sheet": ActionSheet (desktop side panel, phone sheet), NoticePreview, UndoToast and ModActionHost (sheet + toast, the
// piece the inline staff menu and the queue open). All logic is in lib/community/action-sheet.ts; this renders its view model.
// Lane D (CMD), U2.

import { useEffect, useId, useRef, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import {
  EMAIL_AFTER_UNDO, NO_NOTICE_LINE, PROBATION_BODY, PROBATION_TITLE, SANCTION_NOTE, UNDO_SECONDS, buildBulkBodies, buildModActBody, buildPreview, chipsOf,
  clearGroup, decisionActions, doneMessage, effectiveReason, emailLine, escalateBody, initialDraft, isUndoable, notifyEmail, pickedDefs, ruleChips, ruleHeading, sheetErrorText,
  templateLine, togglePick, undoLabel, validateDecision, MSG,
} from '@/lib/community/action-sheet';
import { errorText } from '@/lib/community/mod-errors';
import { REPORT_REASON_TEXT, ROLE_RANK, SIZES, SLOW_MODE_VALUES } from '@/lib/community/types';

import { cx, CARD, defaultApi, FIELD, FOCUS, Live, MUTED, TOUCH, ToggleChip, usePhone } from './mod-ui';

import type { ActionGroup, ActionId, ActResult, DecisionDraft, SheetContext } from '@/lib/community/action-sheet';
import type { ModApi } from './mod-ui';
import type { ReportReason } from '@/lib/community/types';

export interface DoneInfo { message: string; bundles: number[]; undoSeconds: number; heavyEmail: boolean }

export interface ActionSheetProps {
  ctx: SheetContext;
  variant?: 'panel' | 'sheet';
  /** Picks the sheet opens with (a staff menu item, the Hide button of the queue). */
  initialPicks?: ActionId[];
  /** A full draft (tests, board states). */
  draft?: DecisionDraft;
  /** An error code the server answered, shown on open (board state 5). */
  error?: string | null;
  /** More items of the same author: "Act on both". The first is `ctx`. */
  bulk?: readonly SheetContext[];
  moveTargets?: ReadonlyArray<{ id: number; name: string }>;
  api?: Pick<ModApi, 'act' | 'undo'>;
  onClose: () => void;
  onDone?: (d: DoneInfo) => void;
}

const reasonsLine = (rs: readonly ReportReason[]): string => rs.map((r) => REPORT_REASON_TEXT[r]).join(', ');

function heading(ctx: SheetContext): { title: string; sub: string } {
  const t = ctx.target;
  const place = t.channel ? ` in #${t.channel.name ?? t.channel.slug}` : '';
  const who = t.authorHandle ? `@${t.authorHandle}${place}` : `${t.spaceName}${place}`;
  const reports = t.reportCount > 0 ? ` · ${t.reportCount} ${t.reportCount === 1 ? 'report' : 'reports'}${t.reasons.length ? `: ${reasonsLine(t.reasons)}` : ''}` : '';
  return { title: `Act on this ${t.noun}`, sub: `${who}${reports}` };
}

/** "Notice preview, as the fan will see it": the statement of reasons, parts in the order of S21. */
export function NoticePreview({ draft, ctx }: { draft: DecisionDraft; ctx: SheetContext }): React.ReactElement {
  const s = buildPreview(draft, ctx);
  return (
    <section aria-labelledby="mod-preview-h" className={cx(CARD, 'p-4')}>
      <h3 id="mod-preview-h" className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">Notice preview, as the fan will see it</h3>
      {s ? (
        <div className="mt-2 grid gap-2">
          <p className="text-[15px] font-semibold">{s.title}</p>
          <dl className="grid gap-2">
            {s.parts.map((p) => (
              <div key={p.key}>
                <dt className="text-[13px] font-semibold">{p.label}</dt>
                {p.lines.map((l, i) => <dd key={i} className="text-[14px]">{l}</dd>)}
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p className={cx('mt-2 text-[14px]', MUTED)}>{NO_NOTICE_LINE}</p>
      )}
    </section>
  );
}

/** The toast after Confirm. While `secondsLeft` runs, "Undo · 8 s" is a button; then it is "Close". */
export function UndoToast({ message, secondsLeft, heavyEmail, busy, onUndo, onClose }: { message: string; secondsLeft: number | null; heavyEmail?: boolean; busy?: boolean; onUndo?: () => void; onClose: () => void }): React.ReactElement {
  const canUndo = secondsLeft !== null && secondsLeft > 0;
  return (
    <div role="status" aria-live="polite" className="fixed inset-x-4 bottom-4 z-[100] mx-auto grid max-w-md gap-1 rounded-2xl border border-[var(--ux-edge)] bg-[var(--ux-ink)] p-3 text-[var(--ux-page)] shadow-[var(--ux-shadow-ov)]" data-testid="mod-toast">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[15px] font-medium">{message}</span>
        {canUndo ? (
          <button type="button" onClick={onUndo} disabled={busy} className={cx('rounded-full border border-current px-3 font-semibold', TOUCH, FOCUS)}>
            {undoLabel(secondsLeft)}
          </button>
        ) : (
          <button type="button" onClick={onClose} className={cx('rounded-full border border-current px-3 font-semibold', TOUCH, FOCUS)}>Close</button>
        )}
      </div>
      {heavyEmail && canUndo ? <span className="text-[13px] opacity-80">{EMAIL_AFTER_UNDO}</span> : null}
    </div>
  );
}

function Group({ label, children, note }: { label: string; children: React.ReactNode; note?: React.ReactNode }): React.ReactElement {
  return (
    <fieldset className="grid gap-2 border-0 p-0">
      <legend className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
      {note ? <p className={cx('text-[13px]', MUTED)}>{note}</p> : null}
    </fieldset>
  );
}

export function ActionSheet({ ctx, variant = 'panel', initialPicks, draft: draftProp, error: errorProp = null, bulk, moveTargets, api = defaultApi, onClose, onDone }: ActionSheetProps): React.ReactElement {
  const [draft, setDraft] = useState<DecisionDraft>(() => draftProp ?? initialDraft(ctx, initialPicks ?? (ctx.target.status === 'visible' ? ['hide'] : [])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(errorProp);
  const [revealed, setRevealed] = useState(false);
  const headId = useId();
  const root = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  useEffect(() => {
    // Focus returns to what opened the sheet (the Act button) on close and on Esc, when that element is still on the page.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root.current?.querySelector<HTMLElement>('button, textarea')?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('keydown', k);
      if (opener && opener !== document.body && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const h = heading(ctx);
  const issues = validateDecision(draft, ctx);
  const reason = effectiveReason(draft, ctx);
  const restricting = pickedDefs(draft).some((a) => a.restricting);
  const reasonMissing = restricting && !reason.trim();
  const actions = decisionActions(draft);
  const heavy = notifyEmail(actions, ctx.target.type);
  const probation = ctx.role === 'probation';
  const isGlobal = ROLE_RANK[ctx.role] >= ROLE_RANK.global_admin;
  const errInfo = err ? sheetErrorText(err, errorText({ error: err })) : null;
  const confirmOff = busy || issues.length > 0;
  const noun = ctx.target.noun;
  const picked = (id: ActionId): boolean => draft.picks.includes(id);
  const set = (p: Partial<DecisionDraft>): void => setDraft((d) => ({ ...d, ...p }));
  const toggle = (id: ActionId): void => { setErr(null); setDraft((d) => ({ ...d, picks: togglePick(d.picks, id) })); };
  const chipRow = (g: ActionGroup, none?: boolean): React.ReactNode => {
    const chips = chipsOf(g, ctx, draft);
    return (
      <>
        {none ? <ToggleChip on={!chips.some((c) => c.on)} onClick={() => setDraft((d) => ({ ...d, picks: clearGroup(d.picks, g) }))}>None</ToggleChip> : null}
        {chips.map((c) => <ToggleChip key={c.id} on={c.on} disabled={c.disabled} why={c.why} onClick={() => toggle(c.id)}>{c.label}</ToggleChip>)}
      </>
    );
  };

  const finish = (message: string, bundles: number[], undoSeconds: number, heavyEmail: boolean): void => onDone?.({ message, bundles, undoSeconds, heavyEmail });

  const confirm = async (): Promise<void> => {
    if (confirmOff) return;
    setBusy(true);
    setErr(null);
    const bodies = bulk && bulk.length > 1 ? buildBulkBodies(draft, bulk) : [buildModActBody(draft, ctx)];
    const bundles: number[] = [];
    let last: ActResult = { notice_id: null, actions: [], undo_seconds: 0 };
    let undo = 0;
    for (const b of bodies) {
      const r = await api.act(b);
      if (!r.ok) { setErr(r.error.error); setBusy(false); return; }
      bundles.push(r.data.bundle_id);
      undo = Math.max(undo, r.data.undo_seconds);
      last = { notice_id: r.data.notice_id ?? last.notice_id, actions: [...last.actions, ...r.data.actions], undo_seconds: undo };
    }
    setBusy(false);
    finish(doneMessage(last, noun), bundles, isUndoable(actions) ? Math.max(undo, 0) : 0, heavy);
  };

  const escalate = async (): Promise<void> => {
    setBusy(true);
    setErr(null);
    const r = await api.act(escalateBody(ctx.target, draft.reason ?? ''));
    setBusy(false);
    if (!r.ok) { setErr(r.error.error); return; }
    finish('Sent to the owner.', [], 0, false);
  };

  const frame = variant === 'sheet'
    ? 'fixed inset-x-0 bottom-0 z-[90] max-h-[92dvh] overflow-y-auto rounded-t-3xl border border-[var(--ux-edge)] bg-[var(--ux-page)] p-4 shadow-[var(--ux-shadow-ov)]'
    : 'max-h-[calc(100dvh-24px)] w-full overflow-y-auto rounded-2xl border border-[var(--ux-line)] bg-[var(--ux-page)] p-5 shadow-[var(--ux-shadow-ov)]';

  return (
    <section ref={root} role="dialog" aria-modal={variant === 'sheet' ? true : undefined} aria-labelledby={headId} className={cx('grid gap-4', frame)} data-variant={variant}>
      <header className="grid gap-1">
        <div className="flex items-start justify-between gap-3">
          <h2 id={headId} className="text-[18px] font-semibold">{h.title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className={cx('rounded-full border border-[var(--ux-edge)] px-3', TOUCH, FOCUS)}>Close</button>
        </div>
        <p className={cx('text-[14px]', MUTED)}>{h.sub}</p>
        {ctx.target.excerpt ? (
          ctx.target.sensitive && !revealed ? (
            <p className="rounded-xl bg-[var(--ux-surface)] p-3 text-[14px]">
              <span aria-hidden="true" className="select-none blur-sm">{ctx.target.excerpt}</span>{' '}
              <button type="button" onClick={() => setRevealed(true)} className={cx('font-semibold underline', FOCUS)}>Tap to reveal</button>
            </p>
          ) : (
            <p className="rounded-xl bg-[var(--ux-surface)] p-3 text-[14px]">{ctx.target.excerpt}</p>
          )
        ) : null}
      </header>

      {probation ? (
        <div className={cx(CARD, 'p-3')} role="note">
          <p className="text-[14px] font-semibold">{PROBATION_TITLE}</p>
          <p className={cx('text-[13px]', MUTED)}>{PROBATION_BODY}</p>
        </div>
      ) : null}

      {chipsOf('content', ctx, draft).length ? <Group label="Content">{chipRow('content', true)}</Group> : null}
      {chipsOf('sanction', ctx, draft).length ? <Group label="Sanction" note={probation ? PROBATION_BODY : SANCTION_NOTE}>{chipRow('sanction', true)}</Group> : null}
      {isGlobal && chipsOf('community', ctx, draft).length ? <Group label="Community-wide">{chipRow('community', true)}</Group> : null}
      {chipsOf('extra', ctx, draft).length ? <Group label="Also">{chipRow('extra')}</Group> : null}

      {picked('move') ? (
        <label className="grid gap-1 text-[14px]">
          <span className="font-semibold">Move to</span>
          <select className={FIELD} value={draft.toSpace ?? ''} onChange={(e) => set({ toSpace: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Pick a space</option>
            {(moveTargets ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
      ) : null}
      {picked('mark_spoiler') && ctx.target.type === 'post' && ctx.target.site === 'anime' ? (
        <label className="grid gap-1 text-[14px]">
          <span className="font-semibold">Spoiler from arc number</span>
          <input type="number" min={1} className={FIELD} value={draft.arcOrd ?? ''} onChange={(e) => set({ arcOrd: e.target.value ? Number(e.target.value) : null })} />
        </label>
      ) : null}
      {picked('slow_mode') ? (
        <div className="grid grid-cols-2 gap-2 text-[14px]">
          <label className="grid gap-1"><span className="font-semibold">One message every</span>
            <select className={FIELD} value={draft.slowSeconds ?? ''} onChange={(e) => set({ slowSeconds: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Pick</option>
              {SLOW_MODE_VALUES.filter((v) => v > 0).map((v) => <option key={v} value={v}>{v >= 60 ? `${v / 60} min` : `${v} s`}</option>)}
            </select></label>
          <label className="grid gap-1"><span className="font-semibold">For</span>
            <select className={FIELD} value={draft.forSeconds ?? ''} onChange={(e) => set({ forSeconds: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Pick</option>
              <option value={900}>15 min</option><option value={1800}>30 min</option><option value={3600}>1 h</option>
            </select></label>
        </div>
      ) : null}
      {picked('lockdown') ? (
        <label className="grid gap-1 text-[14px]"><span className="font-semibold">Lock for</span>
          <select className={FIELD} value={draft.forSeconds ?? ''} onChange={(e) => set({ forSeconds: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Pick</option>
            <option value={900}>15 min</option>
            {ROLE_RANK[ctx.role] >= ROLE_RANK.space_admin ? <option value={86400}>24 h</option> : null}
            {ROLE_RANK[ctx.role] >= ROLE_RANK.global_admin ? <option value={604800}>7 days</option> : null}
          </select></label>
      ) : null}

      {restricting ? (
        <>
          <Group label="Rule">
            {ruleChips(draft, ctx.spaceRules).map((c) => (
              <ToggleChip key={c.code} on={c.on} disabled={c.disabled} why={c.title} onClick={() => set({ rule: c.code, reason: null })}>{c.code}</ToggleChip>
            ))}
          </Group>
          {draft.rule ? <p className={cx('-mt-2 text-[13px]', MUTED)}>{ruleHeading(draft.rule)}</p> : null}
          <div className="grid gap-1">
            <label htmlFor={`${headId}-reason`} className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">Reason, shown to the fan</label>
            <textarea
              id={`${headId}-reason`}
              rows={4}
              maxLength={SIZES.reason}
              className={cx(FIELD, reasonMissing && 'border-[var(--ux-no)]')}
              value={reason}
              aria-invalid={reasonMissing || undefined}
              aria-describedby={`${headId}-rh`}
              onChange={(e) => set({ reason: e.target.value })}
            />
            <div id={`${headId}-rh`} className="flex flex-wrap justify-between gap-2 text-[13px]">
              <span className={reasonMissing ? 'text-[var(--ux-no)]' : MUTED}>{reasonMissing ? MSG.reason : templateLine(draft, ctx)}</span>
              <span className={MUTED}>{reason.length} / {SIZES.reason}</span>
            </div>
          </div>
          <p className="text-[14px]">
            <span className="font-semibold">Notify by email: </span>{emailLine(heavy)}
            {heavy ? <span className={MUTED}> {EMAIL_AFTER_UNDO}</span> : null}
          </p>
        </>
      ) : null}

      <NoticePreview draft={draft} ctx={ctx} />

      {errInfo ? (
        <div role="alert" className="grid gap-2 rounded-xl border border-[var(--ux-no)] bg-[var(--ux-no-soft)] p-3 text-[14px]">
          <span>{errInfo.text}</span>
          {errInfo.offerEscalate ? <UxButton variant="ghost" size="sm" onClick={escalate} disabled={busy}>Escalate to the owner</UxButton> : null}
        </div>
      ) : null}
      {issues.length > 0 && !reasonMissing && draft.picks.length > 0 ? <Live className="text-[var(--ux-no)]">{issues[0]!.message}</Live> : null}

      <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 bg-[var(--ux-page)] pt-2">
        <UxButton variant="ghost" onClick={escalate} disabled={busy}>Escalate</UxButton>
        <UxButton variant="ghost" onClick={onClose}>Cancel</UxButton>
        <UxButton variant="primary" onClick={confirm} disabled={confirmOff} aria-disabled={confirmOff}>
          {bulk && bulk.length > 1 ? `Confirm for ${bulk.length}` : 'Confirm'}
        </UxButton>
      </div>
    </section>
  );
}

/** The sheet and its toast, for a host that only has a target (the queue, the inline staff menu of the chat and the board). */
export function ModActionHost({ ctx, open, variant, initialPicks, bulk, moveTargets, api = defaultApi, onClose, onUndone }: {
  ctx: SheetContext; open: boolean; variant?: 'panel' | 'sheet'; initialPicks?: ActionId[]; bulk?: readonly SheetContext[];
  moveTargets?: ReadonlyArray<{ id: number; name: string }>; api?: Pick<ModApi, 'act' | 'undo'>; onClose: () => void; onUndone?: () => void;
}): React.ReactElement {
  const [done, setDone] = useState<DoneInfo | null>(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const phone = usePhone();
  const kind = variant ?? (phone ? 'sheet' : 'panel');

  useEffect(() => {
    if (!done || done.undoSeconds <= 0) return;
    setLeft(Math.min(done.undoSeconds, UNDO_SECONDS));
    const id = window.setInterval(() => setLeft((l) => (l <= 1 ? 0 : l - 1)), 1000);
    return () => window.clearInterval(id);
  }, [done]);
  // Without Undo the toast closes by itself after a while.
  useEffect(() => {
    if (!done || done.undoSeconds > 0) return;
    const id = window.setTimeout(() => setDone(null), 4000);
    return () => window.clearTimeout(id);
  }, [done]);

  const undo = async (): Promise<void> => {
    if (!done) return;
    setBusy(true);
    let ok = true;
    for (const b of done.bundles) { const r = await api.undo(b); ok = ok && r.ok; }
    setBusy(false);
    setDone({ message: ok ? 'Undone.' : errorText({ error: 'undo_expired' }), bundles: [], undoSeconds: 0, heavyEmail: false });
    if (ok) onUndone?.();
  };

  return (
    <>
      {open ? (
        <>
          {kind === 'sheet' ? <div className="fixed inset-0 z-[80] bg-[var(--ux-scrim)]" aria-hidden="true" onClick={onClose} /> : null}
          <div className={kind === 'panel' ? 'fixed inset-y-0 right-0 z-[90] w-full max-w-[460px] p-3' : undefined}>
          <ActionSheet
            ctx={ctx}
            variant={kind}
            {...(initialPicks ? { initialPicks } : {})}
            {...(bulk ? { bulk } : {})}
            {...(moveTargets ? { moveTargets } : {})}
            api={api}
            onClose={onClose}
            onDone={(d) => { setDone(d); onClose(); }}
          />
          </div>
        </>
      ) : null}
      {done ? <UndoToast message={done.message} secondsLeft={done.undoSeconds > 0 ? left : null} heavyEmail={done.heavyEmail} busy={busy} onUndo={undo} onClose={() => setDone(null)} /> : null}
    </>
  );
}
