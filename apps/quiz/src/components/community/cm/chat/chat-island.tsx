'use client';

// COMMUNITY-1, lane C (CMC). The chat page island (request R6 of lane B): gives `ChatRoom` its props from the space (server) and the viewer
// (`/api/community/me`), and `GuestChatWall` to a guest, a fan who has not joined and an invite-only space. The page holds no message text:
// history is fetched by the room, for members only.

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { appHref, call, errorText } from '@/lib/community/client';

import { useCmRefresh, useCmViewer } from '../viewer';
import { Banner } from '../ui';

import { ChatRoom } from './chat-room';
import { GuestChatWall } from './guest-chat-wall';

import type { GifProvider } from '@/lib/community/types';
import type { ChatMod, ChatRoomLink, ChatSpace } from './types';

interface Props {
  space: ChatSpace;
  room: ChatRoomLink;
  rooms: ChatRoomLink[];
  mods: ChatMod[];
  window: { startsAt: string | null; endsAt: string | null } | null;
  gifProvider: GifProvider | null;
  postedToday: number | null;
  inviteOnly: boolean;
}

export function ChatIsland({ space, room, rooms, mods, window: win, gifProvider, postedToday, inviteOnly }: Props): React.ReactElement {
  const v = useCmViewer();
  const me = useUxMe();
  const signIn = useSignIn();
  const router = useRouter();
  const refresh = useCmRefresh();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const here = `/community/${space.slug}/chat/${room.slug}`;

  if (v.status === 'loading') return <div className="cm-skel" aria-busy="true" />;
  const wall = (mode: 'guest' | 'not_joined' | 'invite'): React.ReactElement => (
    <GuestChatWall
      mode={mode} roomName={room.name} topic={room.topic ?? null} spaceName={space.displayName} postedToday={postedToday} error={err} busy={busy}
      onSignIn={() => signIn({ title: `Sign in to join ${space.displayName}`, sub: 'Keep your scores, streak and badges. No password needed.', returnTo: appHref(here) })}
      onJoin={(code) => {
        if (v.status !== 'in') return;
        const welcome = `/community/welcome?next=${encodeURIComponent(here)}&join=${space.id}`;
        if (!v.me.onboarded || v.me.age_lock !== 'none' || !v.me.rules.current) { router.push(welcome); return; }
        setBusy(true); setErr(null);
        void call('POST', `/api/community/spaces/${space.id}/join`, code ? { invite_code: code } : undefined).then((r) => {
          setBusy(false);
          if (r.ok) { refresh(); router.refresh(); } else if (r.error.error === 'not_onboarded' || r.error.error === 'rules_stale') router.push(welcome); else setErr(errorText(r.error));
        });
      }}
    />
  );
  if (v.status === 'guest') return wall('guest');
  const mine = v.me.spaces.find((s) => s.space_id === space.id);
  if (v.me.age_lock !== 'none') return <Banner icon="shield"><p>The community is for fans 15 and over.</p></Banner>;
  if (!mine) return wall(inviteOnly ? 'invite' : 'not_joined');
  if (!v.chatOn) return <Banner icon="msg"><p>Chat is not open yet.</p></Banner>;
  const sanction = v.me.sanctions.find((s) => s.scope === 'community' || s.space_id === space.id);
  const staff = mine.role === 'moderator' || mine.role === 'space_admin';
  return (
    <ChatRoom
      room={room} rooms={rooms} space={space} mods={mods} window={win}
      viewer={{
        id: me?.id ?? '', handle: me?.profile?.username ?? '', name: me?.profile?.display_name ?? me?.profile?.username ?? '', avatar: me?.profile?.avatar_url ?? null,
        tier: mine.tier, isStaff: staff, canBlockGif: false, canPin: false, gifAutoplay: v.me.prefs.gif_autoplay,
        gifs: v.gifsOn && gifProvider ? { provider: gifProvider } : null, muted: [],
      }}
      sanction={sanction ? { kind: sanction.kind, until: sanction.ends_at, noticeId: sanction.notice_id } : null}
      notifLabel={mine.notif === 'none' ? 'Nothing' : 'Mentions and replies'}
      onReport={({ messageId }) => router.push(`/community/report?type=message&id=${messageId}`)}
    />
  );
}
