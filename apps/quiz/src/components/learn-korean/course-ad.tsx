'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { AFFILIATE_REL } from '@/lib/affiliate/affiliate';
import { sideAdKnownMinor } from '@/lib/ads/quiz-side-ad';
import { minorStore } from '@/lib/ads/quiz-side-minor';
import { COURSE_AD_BUTTON, COURSE_AD_COPY, COURSE_AD_NOTE, COURSE_AD_POINTS, COURSE_AD_URL, hideCourseAd, isCourseAdHidden, isCourseAdUrl, type CourseAdPlace } from '@/lib/learn/korean/course-ad';

import css from './course.module.css';

/** The card itself. Their name in text: no logo before their written agreement. */
export function CourseAdCard({ place, url, onClose, onOpen }: { place: CourseAdPlace; url: string; onClose?: () => void; onOpen?: () => void }): React.ReactElement {
  const [title, line] = COURSE_AD_COPY[place];
  return (
    <aside className={css.ad} aria-label="Ad">
      <div className={css.adTop}>
        <div className={css.adRow}>
          <span className={css.adTag}>Ad</span>
          <span className={css.adName}>90 Day Korean</span>
          <button type="button" className={css.adClose} aria-label="Close this ad" onClick={onClose}>Close</button>
        </div>
        <div className={css.adBlocks} lang="ko" aria-hidden="true"><i>한</i><i>국</i><i>어</i></div>
        <h3>{title}</h3>
        <p>{line}</p>
      </div>
      <div className={css.adBody}>
        <ul>{COURSE_AD_POINTS.map((p) => <li key={p}>{p}</li>)}</ul>
        {/* A wrapper, so that the link itself stays a plain link: the click is read as it goes up. */}
        <div onClick={onOpen}>
          <UxButton size="lg" block variant="ghost" href={url} rel={AFFILIATE_REL} target="_blank">{COURSE_AD_BUTTON}</UxButton>
        </div>
        <p className={css.adNote}>{COURSE_AD_NOTE}</p>
      </div>
    </aside>
  );
}

/** Asks the age the way the ad requests do; nothing for a minor account, nor while the answer is not in, nor for 30 days after a click or a close. */
function AgeGated({ place, url }: { place: CourseAdPlace; url: string }): React.ReactElement | null {
  const store = useMemo(() => minorStore(), []);
  // The server, and the first browser render, know nothing: no card.
  const age = useSyncExternalStore(store.subscribe, store.get, () => 'loading' as const);
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    setHidden(isCourseAdHidden());
  }, []);
  useEffect(() => {
    if (age === 'loading') void store.resolve();
  }, [store, age]);
  if (hidden || sideAdKnownMinor(age)) return null;
  const close = (): void => {
    hideCourseAd();
    setHidden(true);
  };
  // The card leaves after the browser has followed the link, never under the click.
  const opened = (): void => {
    hideCourseAd();
    setTimeout(() => setHidden(true), 0);
  };
  return <CourseAdCard place={place} url={url} onClose={close} onOpen={opened} />;
}

export function CourseAd({ place, url = COURSE_AD_URL }: { place: CourseAdPlace; url?: string }): React.ReactElement | null {
  return isCourseAdUrl(url) ? <AgeGated place={place} url={url} /> : null;
}
