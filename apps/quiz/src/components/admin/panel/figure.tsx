// AD-3: the words of a figure and of its change. A missing figure is "non mesuré", never 0.
import { SITE_LABELS } from '@/lib/admin/site';

import type { Drop } from '@/lib/admin/stats';

export const number = (v: number | null): string => (v === null ? 'non mesuré' : v.toLocaleString('fr-FR'));

export function Change({ change }: { change: number | null }): React.ReactElement {
  if (change === null) return <span className="bva-m">comparaison non mesurée</span>;
  return <span className={change < 0 ? 'bva-down' : 'bva-up'}>{change > 0 ? '+' : ''}{change} %</span>;
}

export const dropWords = (d: Drop): string =>
  `${d.label}${d.site === 'all' ? '' : ` (${SITE_LABELS[d.site]})`} : ${number(d.now)} hier contre ${number(d.before)} le même jour la semaine d'avant`;
