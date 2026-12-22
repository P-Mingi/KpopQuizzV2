// Quiet and rest (plan 5.3). A fandom space is quiet for a 28-day window when it has under 40 visible messages + posts + comments, or under 6
// distinct posters. One quiet window: the space admins get a notice with 3 suggestions. Two in a row: the owner gets "Rest this space?" in
// the console, one click. Lounges never rest. `cm_daily` computes the windows in SQL (`DailyResult.quiet_spaces`); this file holds the
// numbers and the texts, and a test compares them with the fake store. Lane D (CMD).

export const QUIET = {
  windowDays: 28,
  minActivity: 40,
  minPosters: 6,
  /** Extra rooms under this many messages a day for 28 days are archived by the space admin (suggested by the cron). */
  extraRoomMinPerDay: 20,
  /** Events archive this many days after they end. */
  eventArchiveDays: 7,
} as const;

export const isQuietWindow = (activity: number, posters: number): boolean => activity < QUIET.minActivity || posters < QUIET.minPosters;

export type QuietState = 'active' | 'quiet' | 'rest_proposal';

/** `windows` is the count of consecutive quiet windows ending now (0, 1 or 2). */
export function quietState(windows: 0 | 1 | 2): QuietState {
  return windows === 0 ? 'active' : windows === 1 ? 'quiet' : 'rest_proposal';
}

/** The three suggestions the space admins get after one quiet window. */
export const QUIET_SUGGESTIONS: readonly [string, string, string] = [
  'Schedule an event, such as a quiz night.',
  'Pin a question that is easy to answer.',
  "Invite players from the group's quiz results.",
];

export const REST_PROMPT = 'Rest this space?';
export const REST_BANNER = (group: string): string => `This space is resting. Talk about ${group} in the K-pop Lounge.`;
