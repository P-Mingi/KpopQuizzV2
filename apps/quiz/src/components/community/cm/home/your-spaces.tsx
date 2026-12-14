'use client';

// COMMUNITY-1, lane C (CMC). "Your spaces" (S01, S02, S03): the viewer island of a community home. Guest: a sign-in band (the
// boards stay readable). Signed in, not onboarded: "Join a space to start". Joined: one row per space with a dot for an unread
// mention or reply (a dot, never a count). Loading: skeleton cards, no spinner.

import { REGISTRY } from '@/lib/site/registry';
import Link from 'next/link';

import { UxButton } from '@/components/ux-v1/button';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { appHref } from '@/lib/community/client';
import { crossHref } from '@/lib/community/site';

import { SpaceInitials, Banner } from '../ui';
import { useCmViewer } from '../viewer';

import type { SiteId } from '@/lib/site/types';

/** `labels`: the label fans read for a space id ("STAY space"); the viewer state only carries the group name. */
interface Props { site: SiteId; loungeName: string; loungePath: string; labels?: Readonly<Record<number, string>> }

const GUEST: Record<SiteId, { title: string; text: string }> = {
  kpop: { title: 'Sign in to join a space', text: 'Read every board now. Chat opens once you join.' },
  anime: { title: 'Sign in to join', text: 'Join the Anime Lounge to chat, post and vote for series spaces. Anyone can read the posts.' },
  hub: { title: 'Sign in to join', text: `One passport for every space on ${REGISTRY.kpop.domain}, ${REGISTRY.anime.brand.name} and ${REGISTRY.hub.brand.name}.` },
};
const NOT_ONBOARDED: Record<SiteId, string> = {
  kpop: 'Pick a space below. We ask a few short questions once, the first time.',
  anime: 'Read the rules once, tell us your age, and you are in. It takes a minute.',
  hub: 'Pick a space below. We ask a few short questions once, the first time.',
};

export function YourSpaces({ site, loungeName, loungePath, labels }: Props): React.ReactElement | null {
  const v = useCmViewer();
  const signIn = useSignIn();
  if (v.status === 'loading') return <section className="cm-section cm-your" aria-busy="true"><div className="cm-skel" style={{ height: 168 }} /></section>;
  if (v.status === 'guest') {
    return (
      <section className="cm-section cm-your" aria-labelledby="cm-your">
        <h2 id="cm-your" className="cm-sr">Your spaces</h2>
        <Banner icon="user">
          <p><b>{GUEST[site].title}</b></p>
          <p className="cm-small cm-muted">{GUEST[site].text}</p>
          <div className="cm-row-wrap"><UxButton variant="primary" size="sm" onClick={() => signIn({ title: 'Sign in to join', sub: 'Keep your scores, streak and badges. No password needed.', returnTo: appHref('/community') })}>Sign in</UxButton></div>
        </Banner>
      </section>
    );
  }
  const mine = v.me.spaces.filter((s) => site === 'hub' || s.site_id === site);
  if (!v.me.onboarded || v.me.age_lock !== 'none' || mine.length === 0) {
    if (v.me.age_lock !== 'none') return null;
    return (
      <section className="cm-section cm-your" aria-labelledby="cm-your">
        <h2 id="cm-your" className="cm-h2">Your spaces</h2>
        <Banner icon="users">
          <p><b>Join a space to start</b></p>
          <p className="cm-small cm-muted">{NOT_ONBOARDED[site]}</p>
          <div className="cm-row-wrap"><Link className="ux-btn ux-btn-primary ux-btn-sm" href={site === 'anime' ? loungePath : '#cm-open'}>{site === 'anime' ? `Join the ${loungeName}` : 'See open spaces'}</Link></div>
        </Banner>
      </section>
    );
  }
  return (
    <section className="cm-section cm-your" aria-labelledby="cm-your">
      <h2 id="cm-your" className="cm-h2">Your spaces</h2>
      <ul className="cm-your-chips" data-testid="your-spaces">
        {mine.map((s) => (
          <li key={s.space_id}>
            <Link href={crossHref(site, s.site_id, `/community/${s.slug}`)}>
              <SpaceInitials space={{ name: s.name, kind: s.slug === 'lounge' ? 'lounge' : 'fandom', color: null, text_color: null }} size={32} />
              <span>{labels?.[s.space_id] ?? s.name}</span>
              {s.unread_dot ? <span className="cm-dot" role="img" aria-label="New replies" /> : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
