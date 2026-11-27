// COMMUNITY-1, lane C (CMC). SpaceHeader, SpaceTabs and the banners of a space (board S04, S12, S17): the header with the members line
// (floor of 10), the tabs Overview, Posts, Chat, About as real links, and the banners: resting, invite-only beta, guest, muted,
// space-banned. The sanction banners are a client island (they read the viewer); the others are server HTML.

import Link from 'next/link';

import { memberLabel } from '@/lib/community/floors';
import { spaceLabel } from '@/lib/community/space-label';

import { JoinButton } from '../home/join-button';
import { Banner, SpaceInitials } from '../ui';

import { BanNote } from '../home/ban-note';
import { copyFor } from '../copy';
import { SITE } from '@/lib/site/registry';

import { SanctionBanner } from './sanction-banner';

import type { CmSpaceView } from '@/lib/community/contract.types';

export function SpaceHeader({ space, chatLanding }: { space: CmSpaceView; chatLanding: string | undefined }): React.ReactElement {
  const opened = space.opened_at ? new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(space.opened_at)) : null;
  const sub = space.kind === 'lounge' ? space.tagline : [space.fandom_name, space.tagline].filter(Boolean).join(' · ');
  return (
    <header className="cm-space-head">
      <SpaceInitials space={space} size={56} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <h1>{space.name}</h1>
        <div className="cm-meta">
          {sub ? <span>{sub}</span> : null}
          <span>{memberLabel(space.member_count)}</span>
          {opened ? <span>opened {opened}</span> : null}
        </div>
      </div>
      {space.status === 'open' ? <JoinButton spaceId={space.id} slug={space.slug} name={spaceLabel(space)} {...(chatLanding ? { landing: chatLanding } : {})} inviteOnly={space.access === 'invite'} /> : null}
    </header>
  );
}

export type SpaceTab = 'overview' | 'posts' | 'chat' | 'about';

export function SpaceTabs({ slug, current, chat, chatPath }: { slug: string; current: SpaceTab; chat: boolean; chatPath: string }): React.ReactElement {
  const items: Array<{ id: SpaceTab; label: string; href: string }> = [
    { id: 'overview', label: 'Overview', href: `/community/${slug}` },
    { id: 'posts', label: 'Posts', href: `/community/${slug}/posts` },
    ...(chat ? [{ id: 'chat' as const, label: 'Chat', href: chatPath }] : []),
    { id: 'about', label: 'About', href: `/community/${slug}/about` },
  ];
  return (
    <nav className="cm-tabs" aria-label="Space sections">
      {items.map((t) => <Link key={t.id} className="cm-tab" href={t.href} aria-current={current === t.id ? 'page' : undefined}>{t.label}</Link>)}
    </nav>
  );
}

export function SpaceBanners({ space, loungePath }: { space: CmSpaceView; loungePath: string | null }): React.ReactElement {
  return (
    <>
      {space.status === 'resting' ? (
        <Banner icon="moon">
          <p><b>This space is resting.</b></p>
          <p>It was quiet for two months. Everything stays readable and nothing was deleted. It reopens when fans ask again.</p>
          <div className="cm-row-wrap">
            {loungePath ? <Link className="ux-btn ux-btn-ghost ux-btn-sm" href={loungePath}>Go to the {copyFor(SITE.id).loungeName}</Link> : null}
            <Link className="ux-btn ux-btn-ghost ux-btn-sm" href="/community/requests">Ask to reopen it</Link>
          </div>
        </Banner>
      ) : null}
      {space.status === 'open' && space.access === 'invite' ? <Banner icon="shield"><p>This space is in beta. Have an invite code?</p></Banner> : null}
      <BanNote spaceId={space.id} spaceLabel={spaceLabel(space)} />
      <SanctionBanner spaceId={space.id} spaceName={spaceLabel(space)} />
    </>
  );
}
