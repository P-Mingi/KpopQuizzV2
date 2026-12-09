'use client';

import Link from 'next/link';
import { startTransition, useActionState, useState } from 'react';

import { IDLE } from '@/app/(site)/admin/insta/action-types';
import { moveAction } from '@/app/(site)/admin/insta/actions';

import { ActionForm, Hidden, Submit } from './ActionForm';
import { LANE_FR, STATUS_FR, TYPE_FR } from './labels';
import { BTN, CHIP, HINT, INPUT, LABEL, NOTE_ALERT, NOTE_OK, PANEL } from './ui';

import type { CardData, DayColumn, SlotCell } from './week';

interface Props {
  days: DayColumn[];
  tray: CardData[];
  prevWeek: string;
  nextWeek: string;
  thisWeek: string;
  rangeLabel: string;
}

const optionLabel = (day: DayColumn, c: SlotCell): string => `${day.weekday} ${day.dayNumber} ${c.time} UTC, ${LANE_FR[c.lane]}${c.label ? ` (${c.label})` : ''}${c.cards.length > 0 ? ', occupé' : ', libre'}`;

function CardView({ card, days, onDragId }: { card: CardData; days: DayColumn[]; onDragId: (id: number | null) => void }): React.ReactElement {
  const options = days.flatMap((d) => d.cells.filter((c) => c.lane === card.lane).map((c) => ({ value: `${c.slotId}|${c.atIso}`, label: optionLabel(d, c) })));
  return (
    <li
      draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(card.id)); e.dataTransfer.effectAllowed = 'move'; onDragId(card.id); }}
      onDragEnd={() => onDragId(null)}
      className="cursor-grab rounded-lg border border-default bg-elevated p-2"
    >
      <Link href={`/admin/insta/p/${card.id}`} className="block text-sm font-semibold text-primary underline-offset-2 hover:underline">{card.title}</Link>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <span className={CHIP}>{TYPE_FR[card.type]}</span>
        <span className={CHIP}>{STATUS_FR[card.status]}</span>
        {card.manual && <span className={CHIP}>À la main</span>}
      </div>
      {options.length > 0 && card.status !== 'published' && card.status !== 'published_by_hand' && card.status !== 'rejected' && (
        <details className="mt-2">
          <summary className="min-h-[44px] cursor-pointer py-2 text-sm font-semibold text-primary">Déplacer</summary>
          <ActionForm action={moveAction} className="flex flex-col gap-2 pb-1">
            <Hidden name="postId" value={card.id} />
            <label className={LABEL}>
              <span>Vers le créneau</span>
              <select name="target" className={INPUT} defaultValue="" required>
                <option value="" disabled>Choisir un créneau</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <Submit>Valider le déplacement</Submit>
          </ActionForm>
        </details>
      )}
    </li>
  );
}

export function WeekCalendar({ days, tray, prevWeek, nextWeek, thisWeek, rangeLabel }: Props): React.ReactElement {
  const [state, formAction] = useActionState(moveAction, IDLE);
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<string | null>(null);

  function drop(e: React.DragEvent, cell: SlotCell): void {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData('text/plain');
    if (!/^\d+$/.test(id)) return;
    const fd = new FormData();
    fd.set('postId', id);
    fd.set('slotId', String(cell.slotId));
    fd.set('at', cell.atIso);
    startTransition(() => formAction(fd));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-primary">Semaine du {rangeLabel} <span className="text-sm font-normal text-secondary">(heures UTC)</span></h2>
        <nav aria-label="Changer de semaine" className="flex gap-2">
          <Link href={`/admin/insta?week=${prevWeek}`} className={BTN}>Semaine précédente</Link>
          <Link href={`/admin/insta?week=${thisWeek}`} className={BTN}>Cette semaine</Link>
          <Link href={`/admin/insta?week=${nextWeek}`} className={BTN}>Semaine suivante</Link>
        </nav>
      </div>
      <p className={HINT}>Glissez une carte sur un créneau, ou ouvrez « Déplacer » sur la carte (clavier et téléphone).</p>
      <p role="status" aria-live="polite" className={state.message === '' ? 'sr-only' : state.ok ? NOTE_OK : NOTE_ALERT}>{state.message}</p>

      {tray.length > 0 && (
        <section aria-labelledby="tray" className={PANEL}>
          <h3 id="tray" className="mb-2 text-base font-bold text-primary">Sans créneau ({tray.length})</h3>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{tray.map((c) => <CardView key={c.id} card={c} days={days} onDragId={setDragging} />)}</ul>
        </section>
      )}

      <div className="grid gap-3 lg:grid-cols-7">
        {days.map((d) => (
          <section key={d.iso} aria-labelledby={`day-${d.iso}`} className="flex min-w-0 flex-col gap-2 rounded-xl border border-default bg-surface p-2">
            <h3 id={`day-${d.iso}`} className="text-sm font-bold text-primary">{d.weekday} <span className="font-normal text-secondary">{d.dayNumber}</span></h3>
            {d.cells.length === 0 && d.loose.length === 0 && <p className={HINT}>Aucun créneau</p>}
            {d.cells.map((c) => {
              const key = `${c.slotId}|${c.atIso}`;
              return (
                <div
                  key={key}
                  role="group"
                  aria-label={`${d.weekday} ${c.time} UTC, ${LANE_FR[c.lane]}`}
                  onDragOver={(e) => { if (dragging !== null) { e.preventDefault(); setOver(key); } }}
                  onDragLeave={() => setOver((o) => (o === key ? null : o))}
                  onDrop={(e) => drop(e, c)}
                  className={`rounded-lg border p-2 ${over === key ? 'border-2 border-solid border-[var(--text-primary)] bg-elevated' : 'border-dashed border-default'}`}
                >
                  <p className="mb-1 text-xs font-semibold text-secondary">{c.time} UTC, {LANE_FR[c.lane]}{c.label ? `, ${c.label}` : ''}</p>
                  {c.cards.length === 0 ? <p className={HINT}>libre</p> : <ul className="flex flex-col gap-2">{c.cards.map((card) => <CardView key={card.id} card={card} days={days} onDragId={setDragging} />)}</ul>}
                </div>
              );
            })}
            {d.loose.length > 0 && (
              <div className="rounded-lg border border-default p-2">
                <p className="mb-1 text-xs font-semibold text-secondary">Hors créneau</p>
                <ul className="flex flex-col gap-2">{d.loose.map((card) => <CardView key={card.id} card={card} days={days} onDragId={setDragging} />)}</ul>
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
