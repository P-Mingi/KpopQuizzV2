'use client';

import { useState } from 'react';

import { TITLE_MAX, titleLength } from '@/lib/pulse/headline';
import { count, pct } from '@/lib/pulse/text';

import type { ReportRow } from './page';

/** PU-1: the headline candidates of the month chosen above, and what the generator held out or merged. */
export function HeadlinePanel({ report, onSaved }: { report: ReportRow | null; onSaved: () => void }): React.ReactElement | null {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!report?.headline) return report ? <p className="aiv-notes-text">{report.month} is an older report: regenerate it to get headline candidates.</p> : null;
  const { headline, review, month } = report;

  async function approve(candidateId: string | null): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/pulse-report/${month}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ candidateId }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) setError(data.error ?? 'Save failed');
      else onSaved();
    } finally {
      setBusy(false);
    }
  }

  const lists: Array<[string, string[]]> = review ? [
    ['Excluded until the clips are heard', review.excluded.map((s) => `${s.title}, ${s.artist} (${count(s.listens)} listens)`)],
    ['Under 35% correct, held until you listen to the clip', review.lowRate.map((s) => `${s.title}, ${s.artist}: ${pct(s.rate, 1)} of ${count(s.listens)} listens`)],
    ['Entries merged', review.merged.map((s) => `${s.title}, ${s.artist}: ${s.entries} entries, ${count(s.listens)} listens`)],
    ['Same title, not merged', review.notMerged.map((s) => `${s.title}: ${s.artists.join(' / ')}`)],
  ] : [];

  return (
    <div className="aiv-form" style={{ marginBottom: 24 }}>
      <p className="aiv-snippet-text" style={{ margin: 0 }}><strong>Headline of {month}.</strong> The public page shows a title only once you approve it.</p>
      {headline.droppedText && <p className="aiv-snippet-text" style={{ margin: 0 }}>The approval of &quot;{headline.droppedText}&quot; was dropped: the last regeneration no longer produces that text.</p>}
      {headline.candidates.length === 0 && <p className="aiv-notes-text" style={{ margin: 0 }}>No candidate: no song reached the threshold.</p>}
      {headline.candidates.map((c) => (
        <div key={c.id} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button type="button" className={`aiv-cited ${c.id === headline.approvedId ? 'yes' : 'no'}`} disabled={busy || (c.id !== headline.approvedId && titleLength(c.text) > TITLE_MAX)} onClick={() => approve(c.id === headline.approvedId ? null : c.id)} style={{ cursor: 'pointer', border: 'none', flex: 'none' }}>
            {c.id === headline.approvedId ? 'approved (undo)' : 'approve'}
          </button>
          <p className="aiv-snippet-text" style={{ margin: 0 }}>{c.text}<br /><span className="aiv-notes-text">{c.lead}</span><br /><span className="aiv-notes-text">Page title: {titleLength(c.text)} of {TITLE_MAX} characters{titleLength(c.text) > TITLE_MAX ? ', too long to approve' : ''}</span></p>
        </div>
      ))}
      {error && <p className="aiv-snippet-text" style={{ margin: 0 }}>{error}</p>}
      {review?.picksSkipped && <p className="aiv-snippet-text" style={{ margin: 0 }}>Duel picks were not computed: no signing key, so team votes could not be excluded.</p>}
      {lists.map(([label, items]) => items.length > 0 && (
        <details key={label}>
          <summary className="aiv-snippet-text">{label} ({items.length})</summary>
          <ul>{items.map((i) => <li key={i} className="aiv-notes-text">{i}</li>)}</ul>
        </details>
      ))}
    </div>
  );
}
