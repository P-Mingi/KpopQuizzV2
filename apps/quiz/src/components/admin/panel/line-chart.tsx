// AD-3: one small line per figure, drawn on the server. Complete days are a full line, today (partial) a dotted one; a day with no
// figure leaves a gap.
import type { Point } from '@/lib/admin/stats';

const W = 340;
const H = 120;
const TOP = 16;
const BOTTOM = 100;

const short = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function LineChart({ points, label }: { points: readonly Point[]; label: string }): React.ReactElement {
  const known = points.map((p) => p.value).filter((v): v is number => v !== null);
  if (known.length === 0) return <p className="bva-m">{label} : non mesuré.</p>;
  const max = Math.max(...known, 1);
  const x = (i: number): number => (points.length < 2 ? W / 2 : 4 + (i * (W - 8)) / (points.length - 1));
  const y = (v: number): number => BOTTOM - (v / max) * (BOTTOM - TOP);
  const last = points.length - 1;
  const segments = points.slice(1).flatMap((p, i) => {
    const a = points[i]!.value;
    return a === null || p.value === null ? [] : [{ i, x1: x(i), y1: y(a), x2: x(i + 1), y2: y(p.value), partial: i + 1 === last }];
  });
  return (
    <svg className="bva-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}, par jour, aujourd'hui en pointillé`}>
      <line x1="0" x2={W} y1={BOTTOM} y2={BOTTOM} stroke="var(--line)" />
      {segments.map((s) => (
        <line key={s.i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="var(--fill)" strokeWidth="3" strokeLinecap="round" strokeDasharray={s.partial ? '2 6' : undefined} />
      ))}
      <text x="4" y="11" fontSize="12" fill="var(--mut)">max {max.toLocaleString('fr-FR')}</text>
      <text x="4" y={H - 4} fontSize="12" fill="var(--mut)">{short.format(new Date(`${points[0]!.day}T00:00:00Z`))}</text>
      <text x={W - 4} y={H - 4} fontSize="12" textAnchor="end" fill="var(--mut)">aujourd&apos;hui, partiel</text>
    </svg>
  );
}
