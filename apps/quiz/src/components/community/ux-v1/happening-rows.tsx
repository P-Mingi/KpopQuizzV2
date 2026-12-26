import { IntentLink } from '@/components/ux-v1/intent-link';

import { UxAvatar } from '@/components/ux-v1/avatar';
import { PersonName } from '@/components/ux-v1/person-name';

import { CheerButton } from './actions';

import type { HappeningRow } from '@/lib/ux-v1/p8/types';

/** The rows of "Happening now", drawn on the server with the page and again in the browser with the activity of now (live.tsx). */
export function HappeningRows({ rows }: { rows: HappeningRow[] }): React.ReactElement {
  return (
    <div className="p8-rows">
      {rows.map((r) => {
        const phrase = r.parts.map((p, i) => <span key={i}>{' '}{p.b ? <b>{p.t}</b> : p.t}</span>);
        return (
          <div key={r.id} className="p8-hn">
            <UxAvatar name={r.name} src={r.person?.avatarUrl ?? null} size={28} team={r.person?.isTeam} />
            <span className="p8-hn-t">
              {r.person
                ? <PersonName name={r.person.name} accent={r.person.accent} font={r.person.font} bias={r.person.bias} href={r.person.href ?? undefined} isTeam={r.person.isTeam} />
                : <b>{r.name}</b>}
              {r.href ? <IntentLink href={r.href} className="p8-hn-go">{phrase}</IntentLink> : phrase}
              <span className="p8-tm">{r.ago}</span>
            </span>
            <CheerButton eventId={r.id} count={r.cheers} who={r.person?.name ?? r.name} />
          </div>
        );
      })}
    </div>
  );
}
