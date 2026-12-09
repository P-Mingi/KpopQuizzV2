// SEO-2B, A6-05 (audit A6 sections 2 and 2b; rulebook 3.3, 3.8, 5.1, 5.2): the calendar of the K-pop year-end shows of winter 2026 to 2027 on
// /kpop-awards-quiz (no new URL: the theme page of TARGETS.md's "kpop awards quiz" row). An HTML table, one row per show with its date, its
// place and a source link per row. Checked on 2026-11-28 with the lane's User-Agent: Wikipedia through its API, the organiser's page where a
// script can read it (SBS News, NHK), and bylined outlets (Sports Kyunghyang, Korea JoongAng Daily). Soompi, allkpop and TopStarNews were
// leads only (rulebook 5.2). The 2026 MBC Gayo Daejejeon is not listed: no allowed source gave its date by the check day.
// The page names who performs nowhere here; the group hubs carry those lines (lib/seo/hub-events.ts). Pure data.

export interface ShowSource { label: string; url: string }

export interface AwardShow {
  name: string;
  /** "Awards" for a ceremony that gives prizes, else what the show is. */
  kind: 'Awards' | 'Year-end festival' | 'Year-end song contest';
  /** ISO days of the first and last day. */
  start: string;
  end: string;
  place: string;
  sources: readonly ShowSource[];
}

/** The theme page that shows the calendar (TARGETS.md: "kpop awards quiz"). */
export const CALENDAR_THEME = 'kpop-awards-quiz';
export const AWARD_SHOWS_CHECKED = '2026-11-28';
export const AWARD_SHOWS_SEASON = 'winter 2026 to 2027';

export const AWARD_SHOWS: readonly AwardShow[] = [
  {
    name: '2026 Melon Music Awards', kind: 'Awards', start: '2026-11-14', end: '2026-11-15', place: 'Gocheok Sky Dome, Seoul',
    sources: [{ label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/2026_Melon_Music_Awards' }],
  },
  {
    name: '2026 MAMA Awards', kind: 'Awards', start: '2026-11-20', end: '2026-11-21', place: 'Kyocera Dome Osaka, Japan',
    sources: [{ label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/2026_MAMA_Awards' }],
  },
  {
    name: '2026 KBS Song Festival', kind: 'Year-end festival', start: '2026-12-18', end: '2026-12-18', place: 'KBS Arena, Seoul',
    sources: [{ label: 'Sports Kyunghyang', url: 'https://sports.khan.co.kr/en/article/202611171411007' }],
  },
  {
    // The place as both sources write it, "KINTEX in Ilsan" (read again 2026-12-07; check S2B-ADV-08).
    name: '2026 SBS Gayo Daejeon', kind: 'Year-end festival', start: '2026-12-24', end: '2026-12-25', place: 'KINTEX, Ilsan',
    sources: [
      { label: 'SBS News', url: 'https://news.sbs.co.kr/english/article.do?news_id=N1008837523' },
      { label: 'Sports Kyunghyang', url: 'https://sports.khan.co.kr/en/article/202610231611007' },
    ],
  },
  {
    name: '77th NHK Kohaku Uta Gassen', kind: 'Year-end song contest', start: '2026-12-31', end: '2026-12-31', place: 'NHK Hall, Tokyo',
    sources: [
      { label: 'NHK', url: 'https://www.nhk.or.jp/kouhaku/' },
      { label: 'Wikipedia', url: 'https://ja.wikipedia.org/wiki/%E7%AC%AC77%E5%9B%9ENHK%E7%B4%85%E7%99%BD%E6%AD%8C%E5%90%88%E6%88%A6' },
    ],
  },
  {
    name: '41st Golden Disc Awards', kind: 'Awards', start: '2027-01-09', end: '2027-01-10', place: 'Vietnam Exposition Center, Hanoi',
    sources: [
      { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/41st_Golden_Disc_Awards' },
      { label: 'Korea JoongAng Daily', url: 'https://www.koreajoongangdaily.com/entertainment/rescene-a2o-lite-and-cortis-to-perform-at-41st-golden-disc-awards-in-hanoi-in-january/12993171' },
    ],
  },
];

const day = (iso: string, withYear: boolean): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });

/** "November 14 and 15, 2026", "December 18, 2026", "January 9 and 10, 2027". */
export function showDates(s: Pick<AwardShow, 'start' | 'end'>): string {
  if (s.start === s.end) return day(s.start, true);
  const [ys, ms] = s.start.split('-');
  const [ye, me, de] = s.end.split('-');
  if (ys === ye && ms === me) return `${day(s.start, false)} and ${Number(de)}, ${ye}`;
  return `${day(s.start, true)} to ${day(s.end, true)}`;
}

/** The first sentence under the calendar's question heading: the season from its first to its last show. */
export function calendarAnswer(shows: readonly AwardShow[] = AWARD_SHOWS): string {
  const first = shows[0]!;
  const last = shows[shows.length - 1]!;
  return `The K-pop year-end season of ${AWARD_SHOWS_SEASON} runs from the ${first.name} on ${showDates(first)} to the ${last.name} on ${showDates(last)}. `
    + `The table lists each show with its date, its place and its source.`;
}

/**
 * The season and its first and last shows, for running text: "winter 2026 to 2027, from the 2026 Melon Music Awards to the 41st Golden Disc
 * Awards". The intro of /kpop-awards-quiz (lib/hubs/general-themes.ts, also its JSON-LD description) reads it, so it names the same first show
 * as the table and calendarAnswer, and a new season's rows update it with them (check S2B-ADV-09).
 */
export function calendarSpan(shows: readonly AwardShow[] = AWARD_SHOWS): string {
  return `${AWARD_SHOWS_SEASON}, from the ${shows[0]!.name} to the ${shows[shows.length - 1]!.name}`;
}
