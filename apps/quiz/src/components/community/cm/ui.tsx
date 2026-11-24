// COMMUNITY-1, lane C (CMC). Small server-safe pieces shared by the community screens: SpaceInitials (initials in the group colours,
// never a logo), Banner, EmptyState, Crumbs. Colours come from the space row (its group colours) or the --ux-* tokens.

import Link from 'next/link';

import { Icon } from '@/components/ux-v1/icon';

import type { UxIconName } from '@/components/ux-v1/icon';
import type { CmSpaceRow } from '@/lib/community/contract.types';

/** "Stray Kids" to SK, "BTS" to BTS, "Frieren" to Fr, "One Piece" to OP. Never more than 3 characters. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) {
    const w = words[0]!;
    return (w === w.toUpperCase() ? w.slice(0, 3) : w.slice(0, 2).replace(/^./, (c) => c.toUpperCase()));
  }
  return words.slice(0, 3).map((w) => w[0]!.toUpperCase()).join('');
}

interface InitialsProps { space: Pick<CmSpaceRow, 'name' | 'kind' | 'color' | 'text_color'>; size?: number }

/** The tile of a space: the Lounge shows a glyph, a fandom space its initials in the group colours. */
export function SpaceInitials({ space, size = 48 }: InitialsProps): React.ReactElement {
  const style: React.CSSProperties = { width: size, height: size, fontSize: size > 44 ? 15 : 13 };
  if (space.color) style.background = space.color;
  if (space.text_color) style.color = space.text_color;
  return (
    <span className="cm-initials" style={style} aria-hidden="true">
      {space.kind === 'lounge' ? <Icon name="msg" /> : initialsOf(space.name)}
    </span>
  );
}

export function Banner({ icon, tone, children, role = 'status' }: { icon?: UxIconName; tone?: 'warn' | 'no' | 'ok'; children: React.ReactNode; role?: 'status' | 'alert' }): React.ReactElement {
  return (
    <div className={['cm-banner', tone ? `cm-banner-${tone}` : ''].filter(Boolean).join(' ')} role={role}>
      {icon ? <Icon name={icon} /> : null}
      <div>{children}</div>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }): React.ReactElement {
  return <div className="cm-empty"><b>{title}</b>{children}</div>;
}

/** A failed read: never "No posts" (S05 state 5, S34 state 5). The page is static, so Try again is a link to itself. */
export function LoadError({ message, href }: { message: string; href: string }): React.ReactElement {
  return (
    <div className="cm-empty" role="alert">
      <b>{message}</b>
      <Link className="ux-btn ux-btn-ghost" href={href}>Try again</Link>
    </div>
  );
}

export function Crumbs({ items }: { items: ReadonlyArray<{ label: string; href?: string }> }): React.ReactElement {
  return (
    <nav className="cm-crumbs" aria-label="Breadcrumb">
      {items.map((it, i) => (
        <span key={`${it.label}-${i}`} style={{ display: 'contents' }}>
          {i > 0 ? <span aria-hidden="true">{'›'}</span> : null}
          {it.href ? <Link href={it.href}>{it.label}</Link> : <span aria-current={i === items.length - 1 ? 'page' : undefined}>{it.label}</span>}
        </span>
      ))}
    </nav>
  );
}
