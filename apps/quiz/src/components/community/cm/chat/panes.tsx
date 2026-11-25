'use client';

// COMMUNITY-1 lane B (boards S06 and S03b): the side panes of the room. ChannelList (rooms, a dot for unread, never a count), the
// details pane (about, pins, moderators, rules, notifications; no online list), and the phone's room switcher sheet.

import Link from 'next/link';

import { Sheet } from '@/components/ux-v1/sheet';
import { pinText } from '@/lib/community/gifs/excerpt';
import { CHAT } from './copy';
import { IcMsg, IcPin } from './icons';

import type { CmMessageView } from '@/lib/community/contract.types';
import type { ChatMod, ChatRoomLink, ChatSpace } from './types';

/** Initials in the group colours (never a logo). */
export function SpaceBadge({ space, size = 40 }: { space: Pick<ChatSpace, 'initials' | 'color' | 'textColor'>; size?: number }): React.ReactElement {
  return <span className="cmc-badge-sp" aria-hidden="true" style={{ width: size, height: size, ...(space.color ? { background: space.color } : {}), ...(space.textColor ? { color: space.textColor } : {}) }}>{space.initials}</span>;
}

export function ChannelList({ space, rooms, currentId }: { space: ChatSpace; rooms: ChatRoomLink[]; currentId: number }): React.ReactElement {
  return (
    <nav className="cmc-rooms" aria-label={CHAT.rooms}>
      <Link href={space.overviewHref} className="cmc-sp-h">
        <SpaceBadge space={space} />
        <span><b>{space.displayName}</b><small>{space.fandomName ?? space.name} · Overview</small></span>
      </Link>
      <ul className="cmc-nav-tabs"><li><Link href={space.postsHref}>Posts</Link></li><li><span aria-current="page">Chat</span></li></ul>
      <h2 className="cmc-rooms-h">{CHAT.rooms}</h2>
      <ul>
        {rooms.map((r) => (
          <li key={r.id}>
            <Link href={r.href} className="cmc-room" {...(r.id === currentId ? { 'aria-current': 'page' as const } : {})}>
              <span className="cmc-room-n"><span aria-hidden="true">#</span>{r.name}{r.dot ? <i className="cmc-dot" role="img" aria-label="Unread messages" /> : null}</span>
              {r.sub ? <small>{r.sub}</small> : null}
            </Link>
          </li>
        ))}
      </ul>
      <p className="cmc-rooms-note">{CHAT.roomsNote}</p>
    </nav>
  );
}

export function DetailsPane({ room, space, slow, pins, messages, mods, notifLabel }: { room: ChatRoomLink; space: ChatSpace; slow: number; pins: number[]; messages: ReadonlyMap<number, CmMessageView>; mods: ChatMod[]; notifLabel: string }): React.ReactElement {
  return (
    <aside className="cmc-details" aria-label={CHAT.aboutRoom(room.name)}>
      <section>
        <h2>{CHAT.aboutRoom(room.name)}</h2>
        {room.topic ? <p>{room.topic}</p> : null}
        <p className="cmc-muted-t">{slow > 0 ? `Slow mode ${slow} s` : 'Slow mode off'}{space.openedLabel ? ` · ${space.openedLabel}` : ''}</p>
      </section>
      <section>
        <h2>{CHAT.pinnedHeading}</h2>
        {pins.length === 0 ? <p className="cmc-muted-t">Nothing pinned yet.</p> : (
          <ul className="cmc-pins">
            {pins.map((id) => {
              const m = messages.get(id);
              return <li key={id}><IcPin size={14} /><span>{m ? pinText({ text: m.body, gif: m.gif, alt: m.gif && !('removed' in m.gif) ? m.gif.alt ?? null : null, max: 120 }) : '...'}</span>{m?.author ? <small>@{m.author.handle} · {new Date(m.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small> : null}</li>;
            })}
          </ul>
        )}
      </section>
      <section>
        <h2>{CHAT.moderators}</h2>
        <ul className="cmc-mods">{mods.map((m) => <li key={m.handle}><span>@{m.handle}</span><span className={`cmc-flair cmc-flair-${m.flair.toLowerCase()}`}>{m.flair}</span></li>)}</ul>
      </section>
      <section>
        <p><Link href={space.rulesHref} id="cm-rules">{CHAT.roomRules}</Link></p>
        <p className="cmc-muted-t">{CHAT.notifications}: {notifLabel}</p>
      </section>
    </aside>
  );
}

/** The phone's room switcher: tap the room name in the header. */
export function RoomSwitcher({ open, onClose, space, rooms, currentId }: { open: boolean; onClose: () => void; space: ChatSpace; rooms: ChatRoomLink[]; currentId: number }): React.ReactElement | null {
  return (
    <Sheet open={open} onClose={onClose} title={space.displayName} width={420}>
      <ul className="cmc-sw">
        <li><Link href={space.postsHref} onClick={onClose}>Posts</Link></li>
        <li><Link href={space.overviewHref} onClick={onClose}>Space overview</Link></li>
      </ul>
      <h3 className="cmc-rooms-h">{CHAT.rooms}</h3>
      <ul className="cmc-sw">
        {rooms.map((r) => (
          <li key={r.id}>
            <Link href={r.href} onClick={onClose} {...(r.id === currentId ? { 'aria-current': 'page' as const } : {})}><IcMsg size={18} /><span># {r.name}{r.sub ? <small>{r.sub}</small> : null}</span>{r.dot ? <i className="cmc-dot" role="img" aria-label="Unread messages" /> : null}</Link>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
