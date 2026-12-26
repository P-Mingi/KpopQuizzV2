// ADSENSE-2: a published Team quiz of the anime site with no release row is held pending by the database function
// anime_release_hold (docs/pending-migrations/adsense-2; never a member's quiz). Called right after the daily quiz is published
// and by every run of the release cron, which catches up a missed row. Never throws: before the SQL there is nothing to hold.

/** The number of quizzes held by this call, 0 on any failure. */
export async function holdTeamQuizzes(db: { rpc(name: string, args: Record<string, unknown>): any }): Promise<number> { // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped client
  try {
    const { data, error } = await db.rpc('anime_release_hold', {});
    if (!error) return Number(data) || 0;
    console.warn('[anime release] hold failed:', error.message);
  } catch (err) {
    console.warn('[anime release] hold failed:', err instanceof Error ? err.message : err);
  }
  return 0;
}
