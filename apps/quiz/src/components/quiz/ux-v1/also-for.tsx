import Link from 'next/link';
import { Fragment } from 'react';

import type { AlsoForLink } from '@/lib/groups/play-formats';

/**
 * UX-1 Q9 (prototype C): "Also for ENHYPEN: ENHYPEN blind test · Name them all · Which member are you? · Cards", under "More {Group}
 * quizzes" on a quiz page, outside the game. The links come from lib/groups/play-formats-server.ts (only the formats the group has); the
 * blind test says its group (rulebook 8.2). Server HTML under .kq-c (styles/kpop/proto-c.css, imported by the kpop quiz route).
 */
export function AlsoFor({ groupName, links }: { groupName: string; links: AlsoForLink[] }): React.ReactElement {
  return (
    <p className="kq-c kqc-also">
      <b>{`Also for ${groupName}:`}</b>{' '}
      {links.map((l, i) => (
        <Fragment key={l.href}>
          {i > 0 ? <span className="kqc-dot" aria-hidden="true">·</span> : null}
          {l.external
            ? <a href={l.href} {...(l.nofollow ? { rel: 'nofollow' } : {})}>{l.text}</a>
            : <Link href={l.href} prefetch={false}>{l.text}</Link>}
        </Fragment>
      ))}
    </p>
  );
}
