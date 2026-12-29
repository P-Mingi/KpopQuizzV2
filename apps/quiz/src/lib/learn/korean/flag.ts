import { SITE_ID } from '@/lib/site/registry';
import { UX_V1 } from '@/lib/ux-v1';

import { koreanCourseFrom } from './gate';

export { koreanCourseFrom };

export function isKoreanCourseOn(): boolean {
  return koreanCourseFrom(process.env.NEXT_PUBLIC_KOREAN_COURSE, UX_V1, SITE_ID);
}
