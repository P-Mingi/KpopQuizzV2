// COMMUNITY-1, lane C (CMC). About a space (plan 3.2 `/about`): the ten rules in short, the space's own rules (at most 3, owner approved),
// the moderators, the opened date and the real counts above their floors. The full rules page is lane D's /community/rules.

import Link from 'next/link';

import { memberLabel } from '@/lib/community/floors';
import { spaceLabel } from '@/lib/community/space-label';

import { RULES_SHORT } from '../copy';

import type { CmSpaceView } from '@/lib/community/contract.types';

export function SpaceAbout({ space }: { space: CmSpaceView }): React.ReactElement {
  const opened = space.opened_at ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(space.opened_at)) : null;
  return (
    <div className="cm-stack" data-testid="space-about">
      <section>
        <h2 className="cm-h2">About {spaceLabel(space)}</h2>
        <p className="cm-lead" style={{ marginTop: 0 }}>{space.welcome ?? space.tagline ?? ''}</p>
        <p className="cm-meta"><span>{memberLabel(space.member_count)}</span>{opened ? <span>Opened {opened}</span> : null}</p>
      </section>
      <section>
        <h2 className="cm-h3">Rules of the network</h2>
        <ol className="cm-rules">{RULES_SHORT.map((r) => <li key={r.code}><b>{r.code}</b><span>{r.text}</span></li>)}</ol>
        <Link href="/community/rules" className="cm-link-btn">Read the full rules</Link>
      </section>
      {space.rules_extra.length > 0 ? (
        <section>
          <h2 className="cm-h3">Rules of this space</h2>
          <ol className="cm-rules">{space.rules_extra.map((t, i) => <li key={t}><b>S{i + 1}</b><span>{t}</span></li>)}</ol>
        </section>
      ) : null}
      <section>
        <h2 className="cm-h3">Moderators</h2>
        {space.staff.length === 0 ? <p className="cm-muted">No moderators are listed yet.</p> : (
          <ul className="cm-list">{space.staff.map((m) => <li key={m.author.id} style={{ padding: '8px 0' }}><Link href={`/u/${encodeURIComponent(m.author.handle)}`}>@{m.author.handle}</Link> <span className="cm-flair cm-flair-staff">{m.role}</span></li>)}</ul>
        )}
      </section>
    </div>
  );
}
