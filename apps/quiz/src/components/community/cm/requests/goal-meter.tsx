// COMMUNITY-1, lane C (CMC). GoalMeter: a real number against its goal ("Votes 21 of 30"). Never drawn under the floor of 5
// (the caller shows the plan's sentence instead); never a zero bar with a number.

export function GoalMeter({ label, n, of, done }: { label: string; n: number; of: number; done?: boolean }): React.ReactElement {
  const pct = of > 0 ? Math.min(100, Math.round((n / of) * 100)) : 0;
  return (
    <div className={['cm-meter', done ? 'cm-meter-done' : ''].filter(Boolean).join(' ')}>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={of} aria-valuenow={Math.min(n, of)} aria-label={label}><i style={{ width: `${pct}%` }} /></div>
      <small>{label}</small>
    </div>
  );
}
