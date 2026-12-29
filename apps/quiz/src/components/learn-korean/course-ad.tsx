'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { AFFILIATE_REL } from '@/lib/affiliate/affiliate';
import { sideAdKnownMinor } from '@/lib/ads/quiz-side-ad';
import { minorStore } from '@/lib/ads/quiz-side-minor';
import { COURSE_AD_BUTTON, COURSE_AD_COPY, COURSE_AD_NOTE, COURSE_AD_POINTS, COURSE_AD_URL, isCourseAdUrl, type CourseAdPlace } from '@/lib/learn/korean/course-ad';

import css from './course.module.css';

/** The card itself. Their name in text: no logo before their written agreement. */
export function CourseAdCard({ place, url }: { place: CourseAdPlace; url: string }): React.ReactElement {
  const [title, line] = COURSE_AD_COPY[place];
  return (
    <aside className={css.ad} aria-label="Ad">
      <div className={css.adTop}>
        <div className={css.adRow}><span className={css.adTag}>Ad</span><span className={css.adName}>90 Day Korean</span></div>
        <div className={css.adBlocks} lang="ko" aria-hidden="true"><i>한</i><i>국</i><i>어</i></div>
        <h3>{title}</h3>
        <p>{line}</p>
      </div>
      <div className={css.adBody}>
        <ul>{COURSE_AD_POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
        <UxButton size="lg" block variant="ghost" href={url} rel={AFFILIATE_REL} target="_blank">{COURSE_AD_BUTTON}</UxButton>
        <p className={css.adNote}>{COURSE_AD_NOTE}</p>
      </div>
    </aside>
  );
}

/** Asks the age the way the ad requests do; nothing for a minor account, nor while the answer is not in. */
function AgeGated({ place, url }: { place: CourseAdPlace; url: string }): React.ReactElement | null {
  const store = useMemo(() => minorStore(), []);
  // The server, and the first browser render, know nothing: no card.
  const age = useSyncExternalStore(store.subscribe, store.get, () => 'loading' as const);
  useEffect(() => {
    if (age === 'loading') void store.resolve();
  }, [store, age]);
  return sideAdKnownMinor(age) ? null : <CourseAdCard place={place} url={url} />;
}

export function CourseAd({ place, url = COURSE_AD_URL }: { place: CourseAdPlace; url?: string }): React.ReactElement | null {
  return isCourseAdUrl(url) ? <AgeGated place={place} url={url} /> : null;
}
