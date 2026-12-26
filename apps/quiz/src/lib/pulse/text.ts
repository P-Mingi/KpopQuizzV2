// PU-1: every sentence of the Pulse that carries a number is built here, from the payload. Safe in a client file.

export const PULSE_HOST = 'kpopquiz.org';

export const count = (n: number): string => n.toLocaleString('en-US');
export const pct = (rate: number, digits = 0): string => `${(rate * 100).toFixed(digits)}%`;
export const seconds = (ms: number, digits = 2): string => (ms / 1000).toFixed(digits);

/** "from 1 to 24 December 2026" (both days are of the report's month). */
export function dayRange(from: string, to: string): string {
  const a = new Date(`${from}T00:00:00Z`);
  const b = new Date(`${to}T00:00:00Z`);
  const month = b.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return from === to ? `on ${b.getUTCDate()} ${month}` : `from ${a.getUTCDate()} to ${b.getUTCDate()} ${month}`;
}

export interface MethodData {
  answers: number;
  from: string | null;
  to: string | null;
  minListens: number;
  minVotes: number;
  minDuels: number;
}

export function methodCount(m: MethodData): string | null {
  return m.answers > 0 && m.from && m.to ? `${count(m.answers)} title answers in our blind test on ${PULSE_HOST}, ${dayRange(m.from, m.to)}.` : null;
}

export function methodSentences(m: MethodData): string[] {
  const first = methodCount(m);
  return [
    ...(first ? [first, `Median time to pick the right title out of four, songs with ${count(m.minListens)} listens or more.`] : []),
    `Duel shares are the duels a song won out of the duels it played: the song most picked in our duels, in groups with ${count(m.minVotes)} valid votes or more in the month, for songs with ${count(m.minDuels)} duels or more.`,
    'Players choose to play, so this shows our players, not every K-pop fan.',
    'Free to reuse with credit (CC BY 4.0).',
  ];
}

export function citationText(monthLabel: string, m: MethodData): string {
  const base = `Source: K-pop Pulse, ${monthLabel}, ${PULSE_HOST}.`;
  return m.answers > 0 ? `${base} Based on ${count(m.answers)} blind test answers.` : base;
}
