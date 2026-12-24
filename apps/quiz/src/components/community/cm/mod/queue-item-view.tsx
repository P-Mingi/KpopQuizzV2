'use client';

// The context view of a queue item (S25 state 1, flow screen 2 "item"): the item, its message blurred when it must be, 10 messages
// before and after, the author panel, the reporters with their reliability, and the five actions. Lane D (CMD), U2.

import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { MORE_AFTER, MORE_BEFORE, authorPanelRows, blurByDefault, contextRows, dmItemFacts, itemMeta, itemTitle, reporterLine, slaCountdown, claimLine, isSpacelessNotice } from '@/lib/community/mod-view';

import { ModGifChip } from './mod-gif-chip';
import { CARD, cx, FOCUS, MUTED, PersonDot, PriorityChip, slaClass, TOUCH } from './mod-ui';

import type { CmQueueDetail } from '@/lib/community/contract.types';

export interface QueueItemViewProps {
  detail: CmQueueDetail;
  now: Date;
  viewerId: string;
  /** Approve is offered to the roles that may approve a held item (every staff role does). */
  readOnly?: boolean;
  channelSlug?: (id: number) => string | null | undefined;
  timeZone?: string;
  busy?: boolean;
  /** Shown by the queue after an action ("Actioned just now"). */
  status?: string | null;
  onBack?: () => void;
  onApprove?: () => void;
  onHide?: () => void;
  onAct?: () => void;
  onDismiss?: () => void;
  onEscalate?: () => void;
  /** Pages the context by 10. A host with no route for it passes nothing and the buttons are not drawn. */
  onMore?: (side: 'before' | 'after') => void;
  /** Called when the moderator reveals blurred text (for a log of reveals, when the host has one). */
  onReveal?: () => void;
  /** Board state: text already revealed. */
  revealed?: boolean;
}

const MIN_CONTEXT = 10;

export function QueueItemView(p: QueueItemViewProps): React.ReactElement {
  const { detail, now } = p;
  const item = detail.item;
  const [shown, setShown] = useState(p.revealed ?? false);
  const blur = blurByDefault(item) && !shown;
  const sla = slaCountdown(item, now);
  const before = contextRows(detail.context.before, p.timeZone);
  const after = contextRows(detail.context.after, p.timeZone);
  const target = detail.context.target ? contextRows([detail.context.target], p.timeZone)[0]! : null;
  const claim = claimLine(item.assigned_to, p.viewerId);
  const off = p.readOnly || p.busy;
  const held = item.source === 'held';
  const spaceless = isSpacelessNotice(item);
  const disabledWhy = p.readOnly ? 'Turn on two-step sign-in first' : undefined;
  // CM-6: a direct message is read from the report's snapshot (the conversation is private: no room context), with "not delivered" when the recipient never got it.
  const dm = dmItemFacts(item, detail.snapshot as Record<string, unknown>);

  const Row = ({ r, strong }: { r: ReturnType<typeof contextRows>[number]; strong?: boolean }): React.ReactElement => (
    <li className={cx('grid grid-cols-[auto_1fr] gap-2 rounded-xl px-3 py-2', strong ? 'border border-[var(--ux-no)] bg-[var(--ux-no-soft)]' : 'bg-transparent')}>
      <PersonDot handle={r.handle} />
      <div className="min-w-0">
        <p className="text-[13px]"><span className="font-semibold">{r.handle}</span> <span className={MUTED}>· {r.time}{r.reported ? ' · Reported' : ''}</span></p>
        {r.gif ? <ModGifChip gif={r.gif} compact /> : r.hidden && !r.text ? <p className={cx('text-[14px]', MUTED)}>Removed by a moderator</p> : (
          <p className={cx('break-words text-[15px]', strong && blur && 'select-none blur-sm')} aria-hidden={strong && blur ? true : undefined}>{r.text}</p>
        )}
      </div>
    </li>
  );

  return (
    <article className={cx(CARD, 'grid gap-4 p-4 md:p-5')} aria-labelledby="mod-item-h" data-testid="queue-item-view">
      {p.onBack ? <button type="button" onClick={p.onBack} className={cx('justify-self-start font-semibold underline md:hidden', TOUCH, FOCUS)}>Back to the queue</button> : null}
      <header className="grid gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <PriorityChip priority={item.priority} />
          <span className={cx('text-[14px]', slaClass(sla.tone))}>{sla.label}</span>
        </div>
        <h2 id="mod-item-h" className="text-[18px] font-semibold">{itemTitle(item, p.channelSlug ? { channelSlug: p.channelSlug } : {})}</h2>
        <p className={cx('text-[14px]', MUTED)}>{itemMeta(item, now, p.channelSlug)}</p>
        {claim ? <p className="flex items-center gap-2 text-[14px]"><PersonDot handle={item.assigned_to?.handle ?? '?'} size={22} />{claim}</p> : null}
        {p.status ? <p role="status" className="text-[14px] font-semibold text-[var(--ux-ok)]">{p.status}</p> : null}
      </header>

      {dm ? (
        <section aria-label="The reported direct message" className="grid gap-2" data-testid="dm-item">
          <p className="text-[14px]"><span className="font-semibold">{dm.label}</span>{item.author ? <span className={MUTED}> · @{item.author.handle}</span> : null}</p>
          {!dm.delivered ? <p className={cx('text-[13px]', MUTED)}>Not delivered: the other person never received it.</p> : null}
          {dm.context.length ? (
            <ul className="grid gap-1" aria-label="The conversation before it">
              {dm.context.map((c) => <li key={c.key} className="rounded-xl px-3 py-2 text-[14px]"><span className={MUTED}>{c.by === 'reporter' ? 'Reporter' : 'Reported'} · </span>{c.text}</li>)}
            </ul>
          ) : null}
          <p className={cx('break-words rounded-xl border border-[var(--ux-no)] bg-[var(--ux-no-soft)] px-3 py-2 text-[15px]', blur && 'select-none blur-sm')} aria-hidden={blur ? true : undefined}>
            {dm.body ?? (dm.sticker ? `Sticker: ${dm.sticker}` : 'A game or share card')}
          </p>
          {blurByDefault(item) ? (
            <button type="button" aria-pressed={shown} onClick={() => { if (!shown) p.onReveal?.(); setShown((s) => !s); }} className={cx('justify-self-start rounded-full border border-[var(--ux-edge)] px-3 font-medium', TOUCH, FOCUS)}>
              {shown ? 'Hide again' : 'Tap to reveal'}
            </button>
          ) : null}
        </section>
      ) : target ? (
        <section aria-label="The reported message" className="grid gap-2">
          <p className="text-[14px]"><span className="font-semibold">@{item.author?.handle}</span>{held ? <span className={MUTED}> · held, only the author and staff see it</span> : null}</p>
          <ul className="grid gap-1">{<Row r={target} strong />}</ul>
          {blurByDefault(item) ? (
            <button type="button" aria-pressed={shown} onClick={() => { if (!shown) p.onReveal?.(); setShown((s) => !s); }} className={cx('justify-self-start rounded-full border border-[var(--ux-edge)] px-3 font-medium', TOUCH, FOCUS)}>
              {shown ? 'Hide again' : 'Tap to reveal'}
            </button>
          ) : null}
        </section>
      ) : item.excerpt ? <p className="text-[15px]">{item.excerpt}</p> : null}

      {before.length || after.length ? (
        <section aria-labelledby="mod-ctx-h" className="grid gap-1">
          <h3 id="mod-ctx-h" className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">Context: 10 messages before and after</h3>
          {p.onMore && before.length >= MIN_CONTEXT ? <button type="button" onClick={() => p.onMore?.('before')} className={cx('justify-self-start font-semibold underline', TOUCH, FOCUS)}>{MORE_BEFORE}</button> : null}
          <ul className="grid gap-1">
            {before.map((r) => <Row key={r.key} r={r} />)}
            {target ? <Row r={target} strong /> : null}
            {after.map((r) => <Row key={r.key} r={r} />)}
          </ul>
          {p.onMore && after.length >= MIN_CONTEXT ? <button type="button" onClick={() => p.onMore?.('after')} className={cx('justify-self-start font-semibold underline', TOUCH, FOCUS)}>{MORE_AFTER}</button> : null}
        </section>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="mod-author-h">
          <h3 id="mod-author-h" className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">Author</h3>
          {detail.author ? (
            <dl className="mt-1 grid gap-1 text-[14px]">
              {authorPanelRows(detail.author).map((r) => (
                <div key={r.k} className="flex justify-between gap-3"><dt className={MUTED}>{r.k}</dt><dd className="font-medium">{r.v}</dd></div>
              ))}
            </dl>
          ) : <p className={cx('mt-1 text-[14px]', MUTED)}>No author.</p>}
        </section>
        <section aria-labelledby="mod-rep-h">
          <h3 id="mod-rep-h" className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">Reporters</h3>
          {detail.reporters.length ? (
            <>
              <ul className="mt-1 grid gap-1 text-[14px]">{detail.reporters.map((r, i) => <li key={`${r.id ?? 'x'}-${i}`}>{reporterLine(r)}</li>)}</ul>
              <p className={cx('mt-1 text-[13px]', MUTED)}>Staff see who reported. The reported fan never does.</p>
            </>
          ) : <p className={cx('mt-1 text-[14px]', MUTED)}>None. The filter held it before anyone saw it.</p>}
        </section>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Actions">
        {held ? <UxButton variant="primary" onClick={p.onApprove} disabled={off} title={disabledWhy}>Approve</UxButton> : null}
        {spaceless ? null : <UxButton variant="ghost" onClick={p.onHide} disabled={off} title={disabledWhy}>Hide</UxButton>}
        {spaceless ? null : <UxButton variant="primary" onClick={p.onAct} disabled={off} title={disabledWhy}>Act</UxButton>}
        <UxButton variant="ghost" onClick={p.onDismiss} disabled={off || item.report_ids.length === 0} title={disabledWhy}>Dismiss</UxButton>
        <UxButton variant="ghost" onClick={p.onEscalate} disabled={off} title={disabledWhy}>Escalate</UxButton>
      </div>
      {spaceless ? <p className={cx('text-[13px]', MUTED)}>This notice names no space. Global staff close it: dismiss it, or send it to the owner.</p> : held ? <p className={cx('text-[13px]', MUTED)}>Approve publishes it. Act opens the action sheet.</p> : <p className={cx('text-[13px]', MUTED)}>Act opens the action sheet.</p>}
    </article>
  );
}
