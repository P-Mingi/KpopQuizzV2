// KpopCards CARDS-UPGRADE-1, lane D (NET_CARDS_COLLECTOR, C2#6, decision D-17): the three layers of one group, shown above its binder pages. Display only: it
// attaches no reward and changes none. Base set (the Standard of each member plus the Standard group photo), member sets (every issued edition of one idol),
// edition rows ("ATEEZ Holo row: 4 of 8") and the group set, which the panorama crowns. Server-safe.
import { groupSets, setRowLine } from '@/lib/cards/ui-model-collector';

import { Ico } from './card-art';

import type { SetRow } from '@/lib/cards/ui-model-collector';
import type { SlimCard } from '@/lib/cards/ui-types';

const Row = ({ r, strong = false }: { r: SetRow; strong?: boolean }): React.ReactElement => (
  <li className={`set-row${r.done ? ' done' : ''}${strong ? ' strong' : ''}`}>
    <span className="set-t">{r.done ? <Ico name="check" className="ico ok" /> : null}{setRowLine(r)}</span>
    <span className="bar" aria-hidden="true"><i style={{ width: `${r.total ? Math.round((r.own / r.total) * 100) : 0}%` }} /></span>
  </li>
);

export function CollectorSets({ name, cards, owned }: { name: string; cards: readonly SlimCard[]; owned: ReadonlyMap<number, unknown> }): React.ReactElement | null {
  const s = groupSets(cards, name, owned);
  if (!s) return null;
  return (
    <section className="kcu-col kcu-sets" aria-label={`${name} sets`} id="group-sets">
      <h2 className="sets-h">Sets of {name}</h2>
      <ul className="sets-top">
        <Row r={s.base} strong />
        <Row r={s.group} strong />
      </ul>
      <h3 className="sets-h3">Members</h3>
      <ul className="sets-grid">{s.members.map((m) => <Row key={m.id} r={{ ...m, title: m.title }} />)}</ul>
      <h3 className="sets-h3">Edition rows</h3>
      <ul className="sets-grid">{s.editions.map((e) => <Row key={e.id} r={e} />)}</ul>
    </section>
  );
}
