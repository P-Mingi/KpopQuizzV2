import Link from 'next/link';

import { CourseResume } from './course-resume';
import css from './placements.module.css';

/** One line under today's games, the same height as the idol row. */
export function CourseHomeRow(): React.ReactElement {
  return (
    <Link className={css.row} href="/learn-hangul" prefetch={false}>
      <span className={css.tile} lang="ko" aria-hidden="true">지수</span>
      <span className={css.text}><b>Can you read this name?</b><small>Learn Hangul with K-pop</small></span>
      <span className={css.go} aria-hidden="true">Start</span>
    </Link>
  );
}

// Before the first paint: keep the line's room when a lesson was finished on this device.
const RESERVE = `try{if(/"[lwn]\\d/.test(localStorage.getItem('kq_korean_done')||''))document.documentElement.setAttribute('data-kq-course','1')}catch(e){}`;

export function CourseContinueSlot(): React.ReactElement {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: RESERVE }} />
      <div className={css.slot}><CourseResume /></div>
    </>
  );
}
