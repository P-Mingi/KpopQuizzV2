// COMMUNITY-1, lane C (CMC). The words of the community screens, by site (copy keys copy/kpop, copy/anime, copy/hub of plan 11.14).
// The slots are the same on every site; the vocabulary is the site's. Boards: S01 to S05, S23, S34. No em dash, no emoji.

import type { SiteId } from '@/lib/site/types';

export interface CommunityCopy {
  siteName: string;
  lead: string;
  loungeName: string;
  loungeTagline: string;
  requestsTitle: string;
  requestsSub: string;
  askForSpace: string;
  seeRequests: string;
  fandomWord: string;
  joinedNoun: string;
  /** "K-pop fan", "anime fan": the site's fan, for "The room for every K-pop fan" (S15). */
  fanNoun: string;
}

export const COPY: Readonly<Record<SiteId, CommunityCopy>> = {
  kpop: {
    siteName: 'KpopQuiz',
    lead: 'Fan spaces, live chat and posts for every K-pop fandom.',
    loungeName: 'K-pop Lounge',
    loungeTagline: 'Every K-pop fan, one room',
    requestsTitle: 'Ask for a fan space',
    requestsSub: 'A space opens when fans ask, play and help, and when there is room for one more.',
    askForSpace: 'Ask for a space',
    seeRequests: 'See all requests',
    fandomWord: 'group',
    joinedNoun: 'space',
    fanNoun: 'K-pop fan',
  },
  anime: {
    siteName: 'OtakuQuiz',
    lead: 'Fan spaces, live chat and posts for anime fans.',
    loungeName: 'Anime Lounge',
    loungeTagline: 'Every series, one room',
    requestsTitle: 'Ask for a series space',
    requestsSub: 'A space opens when fans ask, play and help, and when there is room for one more.',
    askForSpace: 'Ask for a series space',
    seeRequests: 'See all requests',
    fandomWord: 'series',
    joinedNoun: 'space',
    fanNoun: 'anime fan',
  },
  hub: {
    siteName: 'Bunnyverse',
    lead: 'Fan spaces from both worlds. Each space lives on its own site.',
    loungeName: 'Bunnyverse Lounge',
    loungeTagline: 'One room for every fandom. Opens when fans ask for it.',
    requestsTitle: 'Ask for the Bunnyverse Lounge',
    requestsSub: 'The Lounge opens when fans ask for it and there are moderators ready.',
    askForSpace: 'Request a space',
    seeRequests: 'See all requests',
    fandomWord: 'fandom',
    joinedNoun: 'space',
    fanNoun: 'fan',
  },
};

export const copyFor = (site: SiteId): CommunityCopy => COPY[site];

export const LOAD_ERROR = 'We could not load this. Try again.';
export const SPACES_ERROR = 'We could not load the spaces. Try again.';
export const SPACE_ERROR = 'We could not load this space. Try again.';

/** The ten rules (plan 9.1, board S13). Short on purpose; the full text is /community/rules (lane D). */
export const RULES_SHORT: ReadonlyArray<{ code: string; text: string }> = [
  { code: 'R1', text: 'Be kind.' },
  { code: 'R2', text: 'Talk about the work, not the private life.' },
  { code: 'R3', text: 'Nothing sasaeng.' },
  { code: 'R4', text: 'Nothing sexual about real people, nothing sexual involving minors, ever.' },
  { code: 'R5', text: 'No fan wars.' },
  { code: 'R6', text: 'Keep it here.' },
  { code: 'R7', text: 'Only share what is yours to share.' },
  { code: 'R8', text: 'Tag spoilers.' },
  { code: 'R9', text: 'No spam.' },
  { code: 'R10', text: "Respect the moderators' calls." },
];
