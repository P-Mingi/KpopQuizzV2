// CM-1b CMB10: a poll that sleeps while the tab is hidden. Every tick of the interval is skipped when the document is not visible, and the poll
// runs once more as soon as the tab comes back (so the list is fresh when the moderator returns). Pure, with the document and the timers passed in, so a test can drive it.

export interface PollDoc {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', fn: () => void): void;
  removeEventListener(type: 'visibilitychange', fn: () => void): void;
}
export interface PollTimers {
  setInterval(fn: () => void, ms: number): number;
  clearInterval(id: number): void;
}

/** Calls `run` every `ms` while `doc` is visible, and once when it turns visible again. Returns the function that stops it. */
export function pollWhileVisible(run: () => void, ms: number, doc: PollDoc, timers: PollTimers): () => void {
  const tick = (): void => { if (doc.visibilityState === 'visible') run(); };
  const id = timers.setInterval(tick, ms);
  doc.addEventListener('visibilitychange', tick);
  return () => { timers.clearInterval(id); doc.removeEventListener('visibilitychange', tick); };
}
