// CM-4: the pieces of the Spaces screen (prototype V2, variant A). Presentational and server safe: the island and the page feed them rows.
// A number that was not given (`unreadCount`, `online`, `talking`) is not drawn: there is no zero and no placeholder.

import Link from 'next/link';

import { unreadLabel } from '@/lib/community/spaces-hub';
import { initialsOf } from '../ui';

import type { CirclePerson } from '@/lib/community/spaces-pulse.types';
import type { LastLine, SpaceLook } from '@/lib/community/spaces-hub';
import type { HotPost } from '@/lib/community/spaces-hub';

import '@/styles/community/spaces.css';

const PATHS: Record<string, React.ReactNode> = {
  lounge: <><path d="M5 7.5A2.5 2.5 0 0 1 7.5 5h9A2.5 2.5 0 0 1 19 7.5v6a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V16h0a2.5 2.5 0 0 1-2-2.45z" /><path d="M9 10.5h6" /></>,
  board: <><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 3.4M16 6h2.5a2.5 2.5 0 0 1-2.6 3.4M12 13v3.5M8.5 20h7M9.5 20l.5-3.5h4l.5 3.5" /></>,
  news: <><rect x="4" y="5" width="13" height="14" rx="2" /><path d="M17 9h2.5v8.5A1.5 1.5 0 0 1 18 19h-1M7.5 9h6M7.5 12.5h6M7.5 16h4" /></>,
  mega: <><path d="M4 10v4h3l7 4.5v-13L7 10z" /><path d="M17.5 9.5a3.5 3.5 0 0 1 0 5" /></>,
  dance: <><circle cx="13" cy="4.5" r="1.8" /><path d="M9 9.5 12 8l3 2.5 3 .5M12 8l-1 5.5 3.5 2.5-1 4.5M11 13.5 8 15.5l-2.5 4" /></>,
  req: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" /></>,
  bell: <><path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  chev: <path d="m9 6 6 6-6 6" />,
  reply: <path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 17 16h-6l-4.5 3.5V16H7a2.5 2.5 0 0 1-2.5-2.5z" />,
  heart: <path d="M12 19.5s-7-4.3-7-9.5A3.9 3.9 0 0 1 12 7.6 3.9 3.9 0 0 1 19 10c0 5.2-7 9.5-7 9.5z" />,
  pen: <><path d="M5 19l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L9 18z" /><path d="M13.5 7.5l3 3" /></>,
  x: <path d="M6 6l12 12M18 6 6 18" />,
};
export type GlyphName = 'lounge' | 'board' | 'news' | 'mega' | 'dance' | 'req' | 'bell' | 'chev' | 'reply' | 'heart' | 'pen' | 'x';

export function Glyph({ name, size }: { name: GlyphName; size?: 's' | 'xs' | undefined }): React.ReactElement {
  const cls = name === 'chev' ? 'chev' : size ? `i ${size}` : 'i';
  return <svg className={cls} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{PATHS[name]}</svg>;
}

export function Tile({ look, size }: { look: SpaceLook; size?: number }): React.ReactElement {
  const style = size ? { width: size, height: size } : undefined;
  return <span className={`cms-ic ${look.tone}`.trim()} style={style} aria-hidden="true">{look.icon ? <Glyph name={look.icon} size={size && size < 40 ? 's' : undefined} /> : look.initials}</span>;
}

export interface RowData {
  id: number; name: string; href: string; look: SpaceLook; last: LastLine | null; lastState: 'ok' | 'failed'; empty: string;
  time: string | null; unread: boolean;
  /** Optional: no read gives them yet. */ unreadCount?: number | null | undefined; mention?: boolean | null | undefined; online?: number | null | undefined;
}

function Line({ row }: { row: RowData }): React.ReactElement {
  if (row.lastState === 'failed') return <span className="l2 cms-err">We could not load the last message.</span>;
  const l = row.last;
  if (!l) return <span className="l2">{row.empty}</span>;
  if (l.mode === 'team') return <span className="l2"><b>Team:</b> {l.text}</span>;
  if (l.mode === 'did') return <span className="l2"><b>{l.who}</b> {l.text}</span>;
  return <span className="l2"><b>{l.who}:</b> {l.text}</span>;
}

export function UnreadBadge({ count }: { count?: number | null | undefined }): React.ReactElement {
  const text = unreadLabel(count);
  return text
    ? <span className="cms-badge" aria-label={`${text} unread`}>{text}</span>
    : <span className="cms-badge is-dot" role="img" aria-label="New messages" />;
}

export function SpaceRow({ row, on }: { row: RowData; on?: boolean }): React.ReactElement {
  return (
    <Link className={['cms-srow', row.unread ? 'unr' : '', on ? 'on' : ''].filter(Boolean).join(' ')} href={row.href} data-testid="space-row">
      <Tile look={row.look} />
      <span className="tx">
        <span className="l1"><b>{row.name}</b>{row.mention ? <span className="cms-ment" role="img" aria-label="You were mentioned">@</span> : null}</span>
        <Line row={row} />
        {typeof row.online === 'number' && row.online > 0 ? <span className="l3"><span className="cms-live">{row.online} online</span></span> : null}
      </span>
      <span className="rt">
        {row.time ? <span className={`tm2${row.unread ? ' unr' : ''}`}>{row.time}</span> : null}
        {row.unread ? <UnreadBadge count={row.unreadCount} /> : null}
      </span>
    </Link>
  );
}

/** Discover: the link opens the space, the Join button sits at the right (a button never lives inside a link). */
export function DiscoverRow({ row, children }: { row: RowData; children: React.ReactNode }): React.ReactElement {
  return (
    <div className="cms-srow" data-testid="space-row">
      <Link className="cms-dlink" href={row.href}>
        <Tile look={row.look} />
        <span className="tx"><span className="l1"><b>{row.name}</b></span><Line row={row} /></span>
      </Link>
      <span className="rt">{children}</span>
    </div>
  );
}

/** The compact row of the desktop side list: tile, name, mention, online line, unread badge. */
export function SideRow({ row, on }: { row: RowData; on?: boolean }): React.ReactElement {
  return (
    <Link className={['cms-srow', row.unread ? 'unr' : '', on ? 'on' : ''].filter(Boolean).join(' ')} href={row.href} data-testid="side-row">
      <Tile look={row.look} size={32} />
      <span className="tx">
        <span className="l1"><b>{row.name}</b>{row.mention ? <span className="cms-ment" role="img" aria-label="You were mentioned">@</span> : null}</span>
        {typeof row.online === 'number' && row.online > 0 ? <span className="l2"><span className="cms-live">{row.online} online</span></span> : null}
      </span>
      {row.unread ? <UnreadBadge count={row.unreadCount} /> : null}
    </Link>
  );
}

export function LiveCard({ row, talking }: { row: RowData; talking: number }): React.ReactElement {
  const l = row.last;
  return (
    <li>
      <Link className="cms-card cms-livec" href={row.href} data-testid="live-card">
        <span className="h"><Tile look={row.look} size={28} />{row.name}</span>
        <span className="cms-live">{talking} talking</span>
        {l && l.mode !== 'team' ? <span className="q">{l.mode === 'said' ? <b>{l.who}:</b> : <b>{l.who}</b>} {l.text}</span> : null}
      </Link>
    </li>
  );
}

export function HotRow({ post }: { post: HotPost }): React.ReactElement {
  return (
    <Link className="cms-hot" href={`/community/${post.spaceSlug}/p/${post.id}-${post.slug}`} data-testid="hot-row">
      <span className="th2" aria-hidden="true"><Glyph name="pen" /></span>
      <span className="tx">
        <b>{post.title}</b>
        <small>
          <span>{post.spaceName}</span>
          {post.comments >= 1 ? <span><Glyph name="reply" size="xs" />{post.comments}<span className="cm-sr"> comments</span></span> : null}
          {post.hearts >= 1 ? <span><Glyph name="heart" size="xs" />{post.hearts}<span className="cm-sr"> hearts</span></span> : null}
        </small>
      </span>
    </Link>
  );
}

export function RequestRow({ small }: { small?: boolean }): React.ReactElement {
  return (
    <Link className="cms-card cms-row" href="/community/requests">
      <span className="cms-ic" style={small ? { width: 32, height: 32 } : undefined} aria-hidden="true"><Glyph name="req" size={small ? 's' : undefined} /></span>
      <span className="tx"><b>Request a space</b>{small ? null : <small>Tell the team why, with 3 rules</small>}</span>
      {small ? null : <Glyph name="chev" />}
    </Link>
  );
}

const TONES = ['', 'b', 'g', 'y'] as const;
const toneOf = (id: string): string => TONES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length]!;
const safeSrc = (u: string | null): string | null => (u && /^(https:\/\/|\/)/.test(u) ? u : null);

/** The avatar of a person of the circle only: their picture when they have one, else initials. The Team gets a plain ink disc. */
export function PersonAva({ p, size }: { p: CirclePerson; size?: 'sm' | 'lg' }): React.ReactElement {
  const src = safeSrc(p.avatar_url);
  const cls = ['cms-avs', size ?? '', p.team ? 't' : toneOf(p.user_id)].filter(Boolean).join(' ');
  return <span className={cls} aria-hidden="true">{src ? <img src={src} alt="" width={34} height={34} loading="lazy" decoding="async" /> : p.team ? 'T' : initialsOf(p.name)}</span>;
}

/** "N fans online now": the count comes from the pulse, the faces only from the circle. No circle, no faces. */
export function FansBand({ fans, circle }: { fans: number; circle: CirclePerson[] }): React.ReactElement {
  const faces = circle.slice(0, 5);
  const friends = circle.filter((c) => !c.team).length;
  const team = circle.filter((c) => c.team).length;
  const parts = [friends > 0 ? `${friends} of your ${friends === 1 ? 'friend' : 'friends'}` : null, team > 0 ? `${team} from the Team` : null].filter(Boolean);
  return (
    <div className="cms-card cms-onl" data-testid="fans-band">
      {faces.length > 0 ? <span className="cms-stack">{faces.map((p) => <PersonAva key={p.user_id} p={p} />)}{circle.length > faces.length ? <span className="more">+{circle.length - faces.length}</span> : null}</span> : null}
      <span className="tx"><b>{fans} fans online now</b>{parts.length > 0 ? parts.join(' · ') : 'Say hi in the Lounge'}</span>
    </div>
  );
}

/** The right column of the desktop screen: friends and the Team who are online. Never a fan outside the circle. */
export function OnlinePanel({ circle, state }: { circle: CirclePerson[]; state: 'loading' | 'guest' | 'in' }): React.ReactElement {
  return (
    <aside className="cms-right" aria-label="Online now" data-testid="online-panel">
      <h2 className="cms-rh">{circle.length > 0 ? `Online now · ${circle.length}` : 'Online now'}</h2>
      {circle.length > 0
        ? circle.map((p) => <div className="cms-memb" key={p.user_id} data-testid="circle-person"><PersonAva p={p} /><span>{p.name}<small>{p.team ? 'Team' : 'Friend'}</small></span></div>)
        : state === 'loading' ? null : <p className="cms-rule" style={{ marginTop: 0 }}>{state === 'in' ? 'None of your friends or the Team are online right now.' : 'Sign in to see your friends and the Team here.'}</p>}
    </aside>
  );
}
