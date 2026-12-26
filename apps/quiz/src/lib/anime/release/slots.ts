// ADSENSE-2 A2: the hours of the releases. 5 slots a day between 08:00 and 22:00 Europe/Paris, on quarter hours (the cron runs
// every 15 minutes), at least 105 minutes apart (so two runs are never under 90 minutes apart, even with a late one),
// different each day and the same on every rerun: they are computed from the date, never drawn.

import { createHash } from 'node:crypto';

export const SLOTS_PER_DAY = 5;
const FIRST = 8 * 60;
const LAST = 21 * 60 + 45;
export const WINDOW_END = 22 * 60;
const STEP = 15;
const GAP_STEPS = 7;
const SLACK_STEPS = (LAST - FIRST) / STEP - (SLOTS_PER_DAY - 1) * GAP_STEPS;

/** The slots of a Paris day (YYYY-MM-DD), in minutes after midnight, in order. */
export function slotMinutes(day: string): number[] {
  const hash = createHash('sha256').update(`anime-release:${day}`).digest();
  const picks = Array.from({ length: SLOTS_PER_DAY }, (_, i) => hash.readUInt32BE(i * 4) % (SLACK_STEPS + 1)).sort((a, b) => a - b);
  return picks.map((pick, i) => FIRST + STEP * (pick + GAP_STEPS * i));
}

const PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** The Paris day and minute of an instant. */
export function parisTime(at: number): { day: string; minutes: number } {
  const part = Object.fromEntries(PARIS.formatToParts(at).map((p) => [p.type, p.value]));
  return { day: `${part.year}-${part.month}-${part.day}`, minutes: Number(part.hour) * 60 + Number(part.minute) };
}

/** The instant of the latest slot passed today, or null outside 08:00 to 22:00 Paris or before the first slot. */
export function dueSlot(now: number): number | null {
  const { day, minutes } = parisTime(now);
  if (minutes >= WINDOW_END) return null;
  const due = slotMinutes(day).filter((m) => m <= minutes).pop();
  if (due === undefined) return null;
  return Math.floor(now / 60_000) * 60_000 - (minutes - due) * 60_000;
}
