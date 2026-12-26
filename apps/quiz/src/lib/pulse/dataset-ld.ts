import { DATA_LICENCE } from '@/lib/seo/org';

import { approved } from './headline';

import type { PulseHeadline } from './headline';

// One source for the three fields Google asks of a Dataset (creator, license, description): the month page
// and the Pulse index (its hasPart entries) both read them here, so the two can never drift apart.

export const PULSE_SITE_URL = 'https://kpopquiz.org';

export function pulseSummary(monthLabel: string, fandom: string | null, plays: number): string {
  const lead = fandom ? `${fandom} was ${monthLabel}'s most-played fandom on kpopquiz.org` : `${monthLabel} on kpopquiz.org`;
  // Within 160 characters (Bing): the lead, the count with its window, what the report holds.
  return `${lead}, from ${plays.toLocaleString('en-US')} real quiz plays: fandom of the month, top quizzes and community growth.`;
}

interface PulseDatasetSource {
  monthLabel: string;
  fandom?: { name: string } | null;
  community: { plays: number };
  version?: 2 | undefined;
  headline?: PulseHeadline | undefined;
}

/** PU-1: one name for the page title, the H1, the OG tags and the Dataset: the approved headline, else the month. */
export function pulseTitle(payload: { monthLabel: string; headline?: PulseHeadline | undefined }): string {
  return approved(payload.headline)?.text ?? `K-pop Pulse: ${payload.monthLabel}`;
}

/** Version 2 description, always 120 to 160 characters: the first wording that fits. No word is ever cut. */
function rankingSummary(monthLabel: string, headline: string | null): string {
  const plain = `K-pop Pulse, ${monthLabel}: the songs players name fastest in our blind test and the songs most picked in our duels, on kpopquiz.org.`;
  if (!headline) return plain;
  const start = `${headline}. K-pop Pulse, ${monthLabel}`;
  const wordings = [
    `${headline}. ${plain}`,
    `${start}: the blind test speed ranking and the songs most picked in our duels, on kpopquiz.org.`,
    `${start}: blind test and duel rankings from our players on kpopquiz.org.`,
    `${start}: blind test and duel rankings.`,
    `${start}.`,
  ];
  return wordings.find((w) => w.length >= 120 && w.length <= 160) ?? wordings[wordings.length - 1]!;
}

/** creator, license and description of the Dataset of one monthly report. */
export function pulseDatasetBase(payload: PulseDatasetSource): { description: string; creator: { '@type': 'Organization'; name: string; url: string }; license: string } {
  return {
    description: payload.version === 2
      ? rankingSummary(payload.monthLabel, approved(payload.headline)?.text ?? null)
      : pulseSummary(payload.monthLabel, payload.fandom?.name ?? null, payload.community.plays),
    creator: { '@type': 'Organization', name: 'KpopQuiz', url: PULSE_SITE_URL },
    license: DATA_LICENCE.url,
  };
}
