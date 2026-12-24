import { DATA_LICENCE } from '@/lib/seo/org';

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
}

/** creator, license and description of the Dataset of one monthly report. */
export function pulseDatasetBase(payload: PulseDatasetSource): { description: string; creator: { '@type': 'Organization'; name: string; url: string }; license: string } {
  return {
    description: pulseSummary(payload.monthLabel, payload.fandom?.name ?? null, payload.community.plays),
    creator: { '@type': 'Organization', name: 'KpopQuiz', url: PULSE_SITE_URL },
    license: DATA_LICENCE.url,
  };
}
