// The Korean course switch (NEXT_PUBLIC_KOREAN_COURSE=1), off by default. Off: no page, no link, no block anywhere. On only for the kpop
// build with the ux-v1 interface: nothing shows on otakuquiz or the hub. NEXT_PUBLIC_* is inlined at build time (server = client).
import { SITE_ID } from '@/lib/site/registry';
import { UX_V1 } from '@/lib/ux-v1';

export function koreanCourseFrom(flag: string | undefined, uxV1: boolean, siteId: string): boolean {
  return (flag === '1' || flag === 'true') && uxV1 && siteId === 'kpop';
}

export function isKoreanCourseOn(): boolean {
  return koreanCourseFrom(process.env.NEXT_PUBLIC_KOREAN_COURSE, UX_V1, SITE_ID);
}
