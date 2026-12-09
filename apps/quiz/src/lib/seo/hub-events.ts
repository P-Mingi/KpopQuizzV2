// SEO-2B, A6-06 (audit A6 sections 2 and 2b; rulebook 3.8, 5.1, 5.2): one dated, sourced line in the "About {Group}" section of the hubs that
// earn the clicks, for the year-end shows each group is announced for. Body only: no head changes. Each line shows only until its last day
// (UTC), then leaves the page by itself (the audit: "remove each line once the date passes"); it never turns into a past-tense claim nobody
// checked. Never health, private life or anything a member did off stage (rulebook 0).
//
// Every line was checked on 2026-11-28 with the lane's User-Agent, against the organiser's own announcement where it could be read and a
// bylined outlet (Soompi, allkpop and TopStarNews were leads only, rulebook 5.2):
//   ILLIT, Kohaku: Sports Kyunghyang, Ha Kyung-heon, 13 Nov 2026 ("named to the lineup ... for the third consecutive year", Belift Lab
//     confirming); the Japanese Wikipedia article of the 77th Kohaku (red team, third appearance); NHK's Kohaku site (31 December 2026).
//   SBS Gayo Daejeon (CORTIS, Stray Kids, BABYMONSTER): SBS News, 9 Nov 2026, the final lineup by day (all three on DAY 2, 25 December, KINTEX);
//     Sports Kyunghyang, Kim Won-Hee, 23 Oct 2026, the first lineup (Stray Kids and CORTIS, 24 and 25 December at KINTEX).
//   CORTIS, Golden Disc Awards: Korea JoongAng Daily, Cho Yong-jun, 26 Nov 2026 (Hanoi, 9 and 10 January 2027); Wikipedia, 41st Golden Disc Awards.

export interface EventSource { label: string; url: string }

export interface HubEvent {
  /** The last day the line shows (ISO day, UTC): the day of the show. */
  until: string;
  /** The line, from the hub's display name. */
  line: (name: string) => string;
  sources: readonly EventSource[];
}

const SBS_FINAL: EventSource = { label: 'SBS News', url: 'https://news.sbs.co.kr/english/article.do?news_id=N1008837523' };
const SBS_FIRST: EventSource = { label: 'Sports Kyunghyang', url: 'https://sports.khan.co.kr/en/article/202610231611007' };
// The place as both linked sources write it, "KINTEX in Ilsan" (read again 2026-12-07; check S2B-ADV-08, rulebook 3.8 and 5.5): Ilsan is a district
// of Goyang, but neither source says Goyang, and a fact matches the source linked next to it.
const SBS_GAYO = (name: string): string => `${name} is in the announced lineup of the 2026 SBS Gayo Daejeon at KINTEX in Ilsan, on December 25, 2026.`;

export const HUB_EVENTS: Readonly<Record<string, readonly HubEvent[]>> = {
  illit: [
    {
      until: '2026-12-31',
      line: (name) => `${name} is in the lineup of the 77th NHK Kohaku Uta Gassen on December 31, 2026, its third Kohaku in a row.`,
      sources: [
        { label: 'Sports Kyunghyang', url: 'https://sports.khan.co.kr/en/article/202611131417007' },
        { label: 'Wikipedia', url: 'https://ja.wikipedia.org/wiki/%E7%AC%AC77%E5%9B%9ENHK%E7%B4%85%E7%99%BD%E6%AD%8C%E5%90%88%E6%88%A6' },
        { label: 'NHK', url: 'https://www.nhk.or.jp/kouhaku/' },
      ],
    },
  ],
  cortis: [
    { until: '2026-12-25', line: SBS_GAYO, sources: [SBS_FINAL, SBS_FIRST] },
    {
      until: '2027-01-10',
      line: (name) => `${name} is in the lineup of the 41st Golden Disc Awards, held in Hanoi, Vietnam, on January 9 and 10, 2027.`,
      sources: [
        { label: 'Korea JoongAng Daily', url: 'https://www.koreajoongangdaily.com/entertainment/rescene-a2o-lite-and-cortis-to-perform-at-41st-golden-disc-awards-in-hanoi-in-january/12993171' },
        { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/41st_Golden_Disc_Awards' },
      ],
    },
  ],
  'stray-kids': [{ until: '2026-12-25', line: SBS_GAYO, sources: [SBS_FINAL, SBS_FIRST] }],
  babymonster: [{ until: '2026-12-25', line: SBS_GAYO, sources: [SBS_FINAL] }],
};

/** The lines of a hub that still show at `now`: up to and including the show's day (UTC). */
export function activeHubEvents(slug: string, now: Date): HubEvent[] {
  const today = now.toISOString().slice(0, 10);
  return (HUB_EVENTS[slug] ?? []).filter((e) => today <= e.until);
}
