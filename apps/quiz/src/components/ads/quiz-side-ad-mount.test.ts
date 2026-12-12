// ADS-READY-1 part B: the flag off at build gives nothing, and a mount with no rail renders nothing.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@vercel/analytics', () => ({ track: () => undefined }));

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

describe('the build flag NEXT_PUBLIC_NET_QUIZ_SIDE_AD', () => {
  it('unset: the hook is a no-op and never loads the controller', async () => {
    const hook = await import('@/lib/ads/quiz-side-ad-hook');
    expect(hook.SIDE_AD_BUILT).toBe(false);
    const spy = vi.fn();
    vi.doMock('@/lib/ads/quiz-side-ad-client', () => { spy(); return { sideAdController: () => ({ start: spy, complete: spy }) }; });
    hook.sideAdStart('q1', 'classic');
    hook.sideAdComplete('q1', 'classic');
    await new Promise((r) => setTimeout(r, 150));
    expect(spy).not.toHaveBeenCalled();
  });
  it('unset: the mount renders nothing, whatever the store holds', async () => {
    const { setRail } = await import('@/lib/ads/quiz-side-ad-store');
    setRail({ quizId: 'q1', arm: 'ad', region: 'other' });
    const { QuizSideAdMount } = await import('./quiz-side-ad-mount');
    expect(renderToStaticMarkup(createElement(QuizSideAdMount, { quizId: 'q1', phase: 'play' }))).toBe('');
  });
  it('set: no rail in the store, nothing rendered; a rail of another quiz, nothing rendered', async () => {
    vi.stubEnv('NEXT_PUBLIC_NET_QUIZ_SIDE_AD', '1');
    const { setRail } = await import('@/lib/ads/quiz-side-ad-store');
    const { QuizSideAdMount } = await import('./quiz-side-ad-mount');
    setRail(null);
    expect(renderToStaticMarkup(createElement(QuizSideAdMount, { quizId: 'q1', phase: 'play' }))).toBe('');
    setRail({ quizId: 'q2', arm: 'ad', region: 'other' });
    expect(renderToStaticMarkup(createElement(QuizSideAdMount, { quizId: 'q1', phase: 'play' }))).toBe('');
    setRail(null);
  });
  it('set: only the controller\'s answer and the right quiz page lets the hook run, and only for classic and relaxed', async () => {
    vi.stubEnv('NEXT_PUBLIC_NET_QUIZ_SIDE_AD', '1');
    const start = vi.fn(async () => undefined);
    const complete = vi.fn();
    vi.doMock('@/lib/ads/quiz-side-ad-client', () => ({ sideAdController: () => ({ start, complete }) }));
    const hook = await import('@/lib/ads/quiz-side-ad-hook');
    expect(hook.SIDE_AD_BUILT).toBe(true);
    hook.sideAdStart('q1', 'classic');
    hook.sideAdComplete('q1', 'daily');
    await new Promise((r) => setTimeout(r, 150));
    hook.sideAdComplete('q1', 'relaxed');
    await new Promise((r) => setTimeout(r, 150));
    expect(start).toHaveBeenCalledWith({ quizId: 'q1', mode: 'classic' });
    expect(complete).toHaveBeenCalledTimes(1);
  });
});
