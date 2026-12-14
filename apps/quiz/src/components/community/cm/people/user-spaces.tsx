// COMMUNITY-1, lane C (CMC). The "Spaces" row of /u/{username} (plan 3.3): the spaces of the member on this site, with the staff flair (Owner, Admin,
// Mod). A server component of the cookie-free passport page, so it reads with the anon key: `cm_user_spaces` returns the public staff rows
// only, never the member's own join list (a viewer's own list is theirs in Settings). Renders nothing when the read fails or there is no row.
import Link from 'next/link';

import { cmAnon } from '@/lib/community/server/rpc';

import type { SiteId } from '@/lib/site/types';

export async function UserSpacesRow({ userId, site }: { userId: string; site: SiteId }): Promise<React.ReactElement | null> {
  let spaces: Array<{ slug: string; name: string; role: string | null }> = [];
  try {
    spaces = (await cmAnon().call('cm_user_spaces', { p_user: userId, p_site: site })).spaces;
  } catch {
    return null;
  }
  if (spaces.length === 0) return null;
  return (
    <section className="ux-sec" aria-labelledby="cm-u-spaces" data-testid="user-spaces" style={{ marginTop: 16 }}>
      <h2 className="ux-h2" id="cm-u-spaces">Spaces</h2>
      <ul className="cm-row-wrap" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {spaces.map((s) => (
          <li key={s.slug}><Link className="ux-chip" href={`/community/${s.slug}`}>{s.name}{s.role ? <> <span className="cm-flair cm-flair-staff">{s.role}</span></> : null}</Link></li>
        ))}
      </ul>
    </section>
  );
}
