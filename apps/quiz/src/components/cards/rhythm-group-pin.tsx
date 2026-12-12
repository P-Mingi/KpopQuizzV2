// KpopCards CARDS-UPGRADE-1, review fix R1-2 (NET_CARDS_RHYTHM, decision 5): the binder of "My group" is pinned at the top of the full collection page.
// A compact block: the group, how many of its cards the player holds (the count of the group's row in the section list) and the link to its binder page.
// Nothing for a guest, a player without a group, or a group the catalog has no section for. The mount (binder-view.tsx) reads the flag.
import Link from 'next/link';

import { kcPath } from '@/lib/cards/kc-paths';

import { Ico } from './card-art';

import type { MyGroupMini } from '@/lib/kpopcards/upgrade-contract';

import '@/styles/cards/cards-rhythm.css';

export function RhythmGroupPin({ group, own, total }: { group: MyGroupMini | null | undefined; own: number; total: number }): React.ReactElement | null {
  if (!group || total <= 0) return null;
  const name = group.group.name;
  const pct = Math.round((own / total) * 100);
  return (
    <section className="kcu-pin" aria-labelledby="kcu-pin-h" data-testid="kcu-group-pin">
      <span className="mx-ico"><Ico name="goals" /></span>
      <div className="kcu-pin-tx">
        <h2 className="h2" id="kcu-pin-h">My group: {name}</h2>
        <p><b className="num">{own}</b> of <b className="num">{total}</b> cards</p>
        <span className="bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
      </div>
      <Link className="btn-quiet" href={kcPath.group(group.group.slug)}>Open the {name} binder</Link>
    </section>
  );
}
