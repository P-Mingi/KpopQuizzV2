// COMMUNITY-1, lane C (CMC). `/community/{space}/chat/{room}` (plan 3.2): the page of lane B's chat. Server side it reads the space and its rooms (public
// reads, no message text); the island decides, from the viewer, between the wall (guest, not joined, invite beta) and the room. noindex, nofollow.
// NET_COMMUNITY_CHAT off: a 404 (the Chat tab is not drawn either).

import { notFound } from 'next/navigation';

import { UxPage } from '@/components/ux-v1/page';
import { chatOn, gifProvider } from '@/lib/community/flags';
import { readSpace } from '@/lib/community/server/reads';
import { pageSocial } from '@/lib/community/seo/og';
import { fandomWord, isTheLounge, spaceLabel } from '@/lib/community/space-label';

import { ChatIsland } from '../chat/chat-island';
import { copyFor } from '../copy';
import { initialsOf, Crumbs, LoadError } from '../ui';
import { CmViewerProvider } from '../viewer';

import type { Metadata } from 'next';
import type { SiteId } from '@/lib/site/types';
import type { ChatRoomLink } from '../chat/types';

export async function chatMetadata(site: SiteId, slug: string): Promise<Metadata> {
  const found = await readSpace(site, slug);
  const title = found ? `${found.space.name} chat` : 'Chat';
  return { title, robots: { index: false, follow: false }, ...pageSocial({ title, path: `/community/${slug}` }) };
}

export async function ChatPage({ site, slug, channel }: { site: SiteId; slug: string; channel: string }): Promise<React.ReactElement> {
  if (!chatOn()) notFound();
  const found = await readSpace(site, slug);
  if (found === null) notFound();
  if (found === undefined) return <UxPage width="wide" className="cm-page"><LoadError message="We could not load this space. Try again." href={`/community/${slug}/chat/${channel}`} /></UxPage>;
  const { space, channels } = found;
  const base = `/community/${slug}`;
  const rooms: ChatRoomLink[] = channels
    .filter((c) => (c.kind === 'chat' || c.kind === 'event') && c.status !== 'archived')
    .sort((a, b) => a.sort - b.sort)
    .map((c) => ({ id: c.id, slug: c.slug, name: c.name, kind: c.kind as 'chat' | 'event', topic: c.topic, href: `${base}/chat/${c.slug}`, sub: c.kind === 'event' && c.ends_at ? `Event room` : null }));
  const room = rooms.find((r) => r.slug === channel);
  if (!room) notFound();
  const ch = channels.find((c) => c.id === room.id);
  const copy = copyFor(site);
  // CM-7: only the Lounge itself is named "K-pop Lounge"; the other spaces of kind lounge (Dance covers, Today's board) keep their own name.
  const isLounge = isTheLounge(space);
  const chatSpace = {
    id: space.id, name: space.name, displayName: isLounge ? copy.loungeName : spaceLabel(space), word: isLounge ? copy.loungeName : fandomWord(space), fandomName: space.fandom_name, slug, kind: space.kind, siteId: site,
    initials: initialsOf(space.name), color: space.color, textColor: space.text_color, status: space.status === 'resting' ? 'resting' as const : 'open' as const,
    overviewHref: base, postsHref: `${base}/posts`, rulesHref: '/community/rules', rules: space.rules_extra,
    openedLabel: space.opened_at ? `Opened ${new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(space.opened_at))}` : null,
  };
  const mods = space.staff.map((s) => ({ handle: s.author.handle, flair: s.role }));
  return (
    <UxPage width="full" className="cm-page">
      <CmViewerProvider>
        <div className="cm-page-pad" style={{ padding: '0 16px' }}><Crumbs items={[{ label: 'Community', href: '/community' }, { label: spaceLabel(space), href: base }, { label: `#${room.slug}` }]} /></div>
        <ChatIsland
          space={chatSpace as never} room={room} rooms={rooms} mods={mods}
          window={ch && ch.kind === 'event' ? { startsAt: ch.starts_at, endsAt: ch.ends_at } : null}
          gifProvider={gifProvider()} postedToday={space.posted_today} inviteOnly={space.access === 'invite'}
        />
      </CmViewerProvider>
    </UxPage>
  );
}
