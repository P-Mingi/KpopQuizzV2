// The switch of the Korean course and what it closes, import-free: next.config.ts reads this file before the app (no "@/" alias there).

/** NEXT_PUBLIC_KOREAN_COURSE, off by default. It needs UX v1, and only kpopquiz.org has the course. */
export function koreanCourseFrom(flag: string | undefined, uxV1: boolean, siteId: string): boolean {
  return (flag === '1' || flag === 'true') && uxV1 && siteId === 'kpop';
}

export const VOICE_SOURCE = '/learn/voice/:path*';

/**
 * The sound files are in public/, which the three builds share. While a build has no course (switch off, anime, hub), these
 * beforeFiles rules send them to a path that answers 404. anime and hub: after the rules of rewritesFor, which leave file names alone.
 */
export function voiceBlocksFor(siteId: string, courseOn: boolean): { source: string; destination: string }[] {
  if (courseOn) return [];
  return [{ source: VOICE_SOURCE, destination: siteId === 'kpop' ? '/page-not-found' : `/sites/${siteId}/gone` }];
}

/** Never indexed, whatever the switch says. */
export const voiceHeaders = (): { source: string; headers: { key: string; value: string }[] }[] =>
  [{ source: VOICE_SOURCE, headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] }];
