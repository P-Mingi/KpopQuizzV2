// The line under the score of the legacy results photocard (the QuizPlayer behind /embed/q/[slug]). KQ1-04: the same rule as the ux-v1
// results (lib/quiz/beat-line.ts): "Perfect score", "First play of this quiz", or "You beat N% of players" from 30 plays, else no line.
import { beatLine } from '@/lib/quiz/beat-line';

export function PhotocardBeat({ score, max, percentile, firstPlay }: { score: number; max: number; percentile: number | null; firstPlay: boolean }): React.ReactElement | null {
  const line = beatLine({ score, max, percentile, firstPlay });
  if (!line) return null;
  if (line.kind === 'perfect') return <div className="photocard-beat"><strong>Perfect score</strong></div>;
  if (line.kind === 'first') return <div className="photocard-beat">First play of this quiz</div>;
  return <div className="photocard-beat">You beat <strong>{line.pct}%</strong> of players</div>;
}
