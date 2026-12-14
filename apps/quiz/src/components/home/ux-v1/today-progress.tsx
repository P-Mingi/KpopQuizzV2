'use client';

import { useEffect } from 'react';
import Link from 'next/link';

import { Icon } from '@/components/ux-v1/icon';
import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { dailyScoreToday } from '@/lib/daily-played';

import { countdownClock } from './home-clock';
import { markIdolOpened } from './today-state';
import { useTodayPlayed } from './use-today-played';

import type { TodayGame } from './today-state';

/** Phone and tablet: "0 of 3 played" beside the Today title. Starts at 0 (what the server wrote), then the real count. */
export function TodayCount({ total, games }: { total: number; games: TodayGame[] }): React.ReactElement {
  const played = useTodayPlayed(games).length;
  return <span className="kqh-count ux-num"><b>{played} of {total}</b> played</span>;
}

/**
 * Everything of Today that needs the browser and is not layout (the layout is CSS on html[data-kq-played], set before the first paint):
 * the clocks (every [data-kq-cd] slot is a template with {t}, refreshed each second), the score of today's quiz, the click on Kpopdle (it counts
 * as played from the click: kq_daily_idol_open) and the Share buttons (the share sheet, else the link copied). Renders nothing.
 */
export function TodayEffects({ games }: { games: TodayGame[] }): null {
  const played = useTodayPlayed(games);
  const quizPlayed = played.includes('quiz');
  useEffect(() => {
    const tick = (): void => {
      const t = countdownClock(Date.now());
      document.querySelectorAll<HTMLElement>('[data-kq-cd]').forEach((el) => { el.textContent = (el.dataset.kqCd ?? '{t}').replace('{t}', t); });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    const s = quizPlayed ? dailyScoreToday() : null;
    document.querySelectorAll<HTMLElement>('[data-kq-score]').forEach((el) => { el.textContent = s ? `${s.score}/${s.max}` : 'done'; });
  }, [quizPlayed]);
  // UX-2 4.9: the holographic cover of the Kpopdle game moves only while it is on screen (and never under prefers-reduced-motion, in CSS): off screen the
  // animation is paused (class kqh-paused), so it costs nothing while the fan reads the rest of the home.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) en.target.classList.toggle('kqh-paused', !en.isIntersecting);
    });
    document.querySelectorAll<HTMLElement>('.kqh-g-idol .kqh-cv').forEach((el) => { el.classList.add('kqh-paused'); io.observe(el); });
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const onClick = (e: MouseEvent): void => {
      const target = e.target as Element | null;
      if (target?.closest('[data-kq-idol]')) { markIdolOpened(); return; }
      const share = target?.closest<HTMLElement>('[data-kq-share]');
      if (!share) return;
      e.preventDefault();
      const url = new URL(share.dataset.kqShare ?? '/', window.location.origin).toString();
      const title = share.dataset.kqShareTitle ?? 'KpopQuiz';
      const nav = navigator as Navigator & { share?: (d: { title: string; url: string }) => Promise<void> };
      if (nav.share) { nav.share({ title, url }).catch(() => {}); return; }
      navigator.clipboard?.writeText(url).then(() => { share.textContent = 'Link copied'; window.setTimeout(() => { share.textContent = 'Share'; }, 2000); }).catch(() => {});
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
  return null;
}

/** The guest line under Today (desktop): a guest reads it, an account does not (it keeps its room, so nothing below moves). */
export function GuestLine(): React.ReactElement {
  const me = useUxMe();
  return (
    <p className={`kqh-guest${me?.profile ? ' is-in' : ''}`}>
      <Icon name="user" size={16} />
      <span>Playing as a guest: your scores stay on this device. <Link href="/login">Sign in</Link><span className="kqh-guest-m"> to keep them.</span></span>
    </p>
  );
}
