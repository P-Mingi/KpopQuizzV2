// ADS-READY-1 part B: the tiny shared state between the controller (lib/ads/quiz-side-ad-client.ts) and the rail (components/ads). No React, no dependency.
import type { SideAdArm, SideAdRegion } from '@/lib/analytics';

export interface RailState {
  /** The quiz page that owns the rail (never sent anywhere). */
  quizId: string;
  arm: SideAdArm;
  region: SideAdRegion;
}

let rail: RailState | null = null;
const listeners = new Set<() => void>();

export const getRail = (): RailState | null => rail;
export const subscribeRail = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};
/** The owner leaves (its page unmounts): clears the rail only if it is still this quiz's, so the next page never inherits it. */
export function clearRail(quizId: string): void {
  if (rail !== null && rail.quizId === quizId) setRail(null);
}
export function setRail(next: RailState | null): void {
  rail = next;
  for (const fn of [...listeners]) fn();
}
