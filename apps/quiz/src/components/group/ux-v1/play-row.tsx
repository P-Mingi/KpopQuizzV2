import Link from 'next/link';

import { CIcon } from '@/components/ux-v1/c-icon';

import type { CIconName } from '@/components/ux-v1/c-icon';
import type { PlayFormat, PlayFormatKey } from '@/lib/groups/play-formats';

const ICON: Record<PlayFormatKey, CIconName> = {
  quizzes: 'layers',
  blindtest: 'music',
  'name-all': 'grid',
  'which-member': 'help',
  cards: 'cards',
};

/**
 * UX-1 Q9 (prototype C, "Play BTS"): the row of 88 px tiles of a group hub, right after its answer block and before "Start the {Group} quiz".
 * One tile per format the group has (lib/groups/play-formats.ts), scrolling sideways on a phone. Server component under .kq-c
 * (styles/kpop/proto-c.css, imported by the kpop hub route). Each tile's accessible name carries the group ("BTS blind test, 20 songs").
 */
export function PlayRow({ name, formats }: { name: string; formats: PlayFormat[] }): React.ReactElement {
  return (
    <section className="kq-c kqc-play" aria-labelledby="kqc-play-h">
      <p id="kqc-play-h" className="kqc-playlab">{`Play ${name}`}</p>
      <div className="kqc-tiles">
        {formats.map((f) => {
          const inner = (
            <>
              <CIcon name={ICON[f.key]} size={28} />
              <span><b>{f.title}</b><small>{f.sub}</small></span>
            </>
          );
          return f.external ? (
            <a key={f.key} className="kqc-tile" href={f.href} aria-label={f.label} {...(f.nofollow ? { rel: 'nofollow' } : {})}>{inner}</a>
          ) : (
            <Link key={f.key} className="kqc-tile" href={f.href} aria-label={f.label} prefetch={false}>{inner}</Link>
          );
        })}
      </div>
    </section>
  );
}
