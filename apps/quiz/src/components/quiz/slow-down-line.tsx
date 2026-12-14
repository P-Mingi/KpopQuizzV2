import { SLOW_DOWN_LINE } from '@/lib/quiz/play-feedback';

/** The one line of a refused play (429), shown where the saved-score line would be. */
export function SlowDownLine(): React.ReactElement {
  return <span className="ux-muted" role="status" data-testid="p4-slowdown">{SLOW_DOWN_LINE}</span>;
}
