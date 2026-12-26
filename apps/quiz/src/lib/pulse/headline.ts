// PU-1: headline candidates, written from the computed figures only. No free text: the owner picks one in /admin/pulse,
// and the public page shows a headline only once it is approved.
// A candidate never says "fastest", "best" or "hardest" unless the figure it quotes is that: songs under the rate floor
// are held out, so "hardest" would be false.

import { count, pct, seconds } from './text';

import type { PulseSong } from './speed';

export interface HeadlineCandidate {
  id: string;
  kind: 'speed' | 'rate' | 'hard';
  text: string;
  lead: string;
}

export interface PulseHeadline {
  candidates: HeadlineCandidate[];
  approvedId: string | null;
  approvedText: string | null;
  approvedAt: string | null;
  /** An approved text that a regeneration no longer produces: shown in the admin. */
  droppedText: string | null;
}

const listens = (s: PulseSong): string => `over ${count(s.listens)} listens in our blind test`;
const id = (kind: string, s: PulseSong): string => `${kind}:${s.artist}:${s.title}`;

export function headlineCandidates(songs: readonly PulseSong[], hard: PulseSong | null): HeadlineCandidate[] {
  const out: HeadlineCandidate[] = [];
  const first = songs[0];
  if (first) {
    out.push({ id: id('speed', first), kind: 'speed', text: `Players name ${first.title} in ${seconds(first.ms, 1)} seconds`, lead: `Median time ${seconds(first.ms)} s to pick the title out of four, ${listens(first)}.` });
  }
  const best = [...songs].sort((a, b) => b.rate - a.rate || b.listens - a.listens)[0];
  if (best) {
    out.push({ id: id('rate', best), kind: 'rate', text: `${best.title} gets named right ${pct(best.rate, 1)} of the time`, lead: `${pct(best.rate, 1)} of answers get the title right, ${listens(best)}.` });
  }
  if (hard && (!best || id('rate', hard) !== id('rate', best))) {
    out.push({ id: id('hard', hard), kind: 'hard', text: `Only ${pct(hard.rate, 1)} of answers name ${hard.title}`, lead: `${pct(hard.rate, 1)} of answers get the title right, ${listens(hard)}.` });
  }
  return out;
}

/** The page title carries this suffix; search results cut past TITLE_MAX characters. */
export const TITLE_SUFFIX = ' | KpopQuiz';
export const TITLE_MAX = 60;
export const titleLength = (text: string): number => text.length + TITLE_SUFFIX.length;

export function emptyHeadline(candidates: HeadlineCandidate[]): PulseHeadline {
  return { candidates, approvedId: null, approvedText: null, approvedAt: null, droppedText: null };
}

/** A regeneration keeps the approval only when the approved text comes out identical. */
export function carryApproval(previous: PulseHeadline | undefined, candidates: HeadlineCandidate[]): PulseHeadline {
  const next = emptyHeadline(candidates);
  if (!previous) return next;
  if (!previous.approvedText) return { ...next, droppedText: previous.droppedText };
  const same = candidates.find((c) => c.text === previous.approvedText);
  return same ? { ...next, approvedId: same.id, approvedText: same.text, approvedAt: previous.approvedAt } : { ...next, droppedText: previous.approvedText };
}

/** The candidate the public may see, or null. */
export function approved(headline: PulseHeadline | undefined): HeadlineCandidate | null {
  return headline?.candidates.find((c) => c.id === headline.approvedId && c.text === headline.approvedText) ?? null;
}
