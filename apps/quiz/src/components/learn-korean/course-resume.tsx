'use client';

import { useEffect, useState } from 'react';

import { loadDone } from '@/lib/learn/korean/progress';
import { resumeLine } from '@/lib/learn/korean/resume';
import { readContinueRuns } from '@/lib/ux-v1/p4/continue';

import css from './placements.module.css';

export function ResumeRow({ line, heading }: { line: { text: string; href: string }; heading: boolean }): React.ReactElement {
  return (
    <div>
      {heading ? <h2>Continue playing</h2> : null}
      <a className={css.row} href={line.href}>
        <span className={css.text}><b>Learn Hangul</b><small>{line.text}</small></span>
        <span className={css.go} aria-hidden="true">Resume</span>
      </a>
    </div>
  );
}

/** The course line of Continue playing, read in the browser. Nothing until a lesson is finished. */
export function CourseResume(): React.ReactElement | null {
  const [state, setState] = useState<{ line: { text: string; href: string }; heading: boolean } | null>(null);
  useEffect(() => {
    const line = resumeLine(loadDone());
    if (!line) {
      document.documentElement.removeAttribute('data-kq-course');
      return;
    }
    // A saved quiz run already draws the "Continue playing" title.
    setState({ line, heading: readContinueRuns().length === 0 });
  }, []);
  return state ? <ResumeRow {...state} /> : null;
}
