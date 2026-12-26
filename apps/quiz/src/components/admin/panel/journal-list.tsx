// AD-1: journal lines, newest first: what, on what, where, when. The same list on the Journal page and on the home.
import { actionLabel, targetLabel } from '@/lib/admin/journal-labels';
import { SITE_LABELS } from '@/lib/admin/site';

import type { Journal, JournalRow } from '@/lib/admin/journal';

const when = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

function line(r: JournalRow): string {
  const target = r.target_type ? `${targetLabel(r.target_type)}${r.target_id ? ` ${r.target_id.slice(0, 8)}` : ''}` : null;
  return [when.format(new Date(r.at)), r.site_id ? SITE_LABELS[r.site_id as keyof typeof SITE_LABELS] : null, target].filter(Boolean).join(' · ');
}

export function JournalList({ journal }: { journal: Journal }): React.ReactElement {
  if (journal.state === 'missing') return <p className="bva-m" role="status">Le journal n&apos;est pas encore disponible : sa table n&apos;a pas été créée (SQL AD1 à appliquer).</p>;
  if (journal.state === 'error') return <p className="bva-m" role="status">Le journal n&apos;a pas pu être lu. Rechargez la page.</p>;
  if (journal.rows.length === 0) return <p className="bva-m">Rien d&apos;enregistré pour le moment.</p>;
  return (
    <ul>
      {journal.rows.map((r) => (
        <li key={r.id}>
          <b>{actionLabel(r.action)}</b>
          <span className="bva-m">{line(r)}</span>
        </li>
      ))}
    </ul>
  );
}
