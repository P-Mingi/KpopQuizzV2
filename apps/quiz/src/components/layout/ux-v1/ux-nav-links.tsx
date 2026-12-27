'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';

import { CIcon } from '@/components/ux-v1/c-icon';
import { Icon } from '@/components/ux-v1/icon';
import { IntentLink } from '@/components/ux-v1/intent-link';
import { COMMUNITY_DOT, activeNav, navTreeFor } from '@/lib/ux-v1/a0/nav';
import { SITE_ID } from '@/lib/site/registry';

import type { CIconName } from '@/components/ux-v1/c-icon';
import type { UxIconName } from '@/components/ux-v1/icon';
import type { NavNode } from '@/lib/ux-v1/a0/nav';

// UX-1 T5 (prototype C): kpopquiz.org draws its top bar with the prototype's line icons (2 px stroke); the other sites keep the kit's.
const KPOP_C = SITE_ID === 'kpop';
const C_NAV: Readonly<Partial<Record<UxIconName, CIconName>>> = { home: 'home', layers: 'layers', users: 'users', music: 'music', msg: 'msg', trophy: 'trophy', grid: 'grid', chev: 'down' };

function NavIcon({ name }: { name: UxIconName }): React.ReactElement {
  const c = KPOP_C ? C_NAV[name] : undefined;
  return c ? <CIcon name={c} size={14} className="ux-ico" /> : <Icon name={name} />;
}

/**
 * Top-nav links (17.1): icon + label, Home first, the active item a filled pink
 * pill (38px, white 600) with aria-current="page". Client only for the active
 * state; usePathname resolves during the static render, so the HTML already
 * carries the right pill and every <a href>.
 *
 * Owner request (2026-09-27): room between the pills. An empty aria-hidden spacer
 * sits between two links (a0.css `.ux-lsp`: 8px, shrinking evenly when the right
 * cluster needs the room), so the gap is the largest that fits.
 */
// The Daily games badge (hub only): its own chunk, never loaded by a site without that tab.
const UxDailyBadge = dynamic(() => import('./ux-daily-badge'), { ssr: false });
// COMMUNITY-1: the unread dot of Community (its own chunk, never loaded with NEXT_PUBLIC_NET_COMMUNITY off).
// The condition is the inlined env itself, so the build drops the import() with the flag off.
const CommunityDot = (process.env.NEXT_PUBLIC_NET_COMMUNITY === '1' || process.env.NEXT_PUBLIC_NET_COMMUNITY === 'true') ? dynamic(() => import('@/components/community/cm/nav-dot'), { ssr: false }) : null;


/**
 * An item with sub-items (kpopquiz.org: Community holds Leaderboard; owner request 2026-11-25, Groups top level again since UX-1 T5). The parent stays a real link to its own page;
 * a button beside it (aria-expanded, aria-controls) opens the list, which is always in the server HTML so crawlers and screen readers meet every sub-link. A mouse
 * opens it on hover, a keyboard or a touch on the button; Escape and a click outside close it, Escape returning the focus to the button. The parent wears the pill
 * when its own page is the path (aria-current="page"), or aria-current="true" when one of its sub-items is, the sub-item itself taking aria-current="page".
 */
function NavGroup({ node, active, pathname }: { node: NavNode; active: string | null; pathname: string }): React.ReactElement {
  const [open, setOpen] = useState(false);
  const id = `ux-nd-${node.key}`;
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const childActive = node.children.some((c) => c.key === active);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: PointerEvent): void => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const current = active === node.key ? 'page' : childActive ? 'true' : undefined;
  return (
    <div
      ref={box}
      className="ux-nd"
      data-open={open ? 'true' : undefined}
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { setOpen(false); btn.current?.focus(); } }}
      onBlur={(e) => { if (open && !e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false); }}
    >
      <IntentLink href={node.href} data-nav={node.key} aria-current={current}>
        <NavIcon name={node.icon} />{node.label}
        {CommunityDot && COMMUNITY_DOT && node.key === 'community' ? <CommunityDot /> : null}
      </IntentLink>
      <button ref={btn} type="button" className="ux-nd-t" aria-expanded={open} aria-controls={id} aria-label={`${node.label} menu`} onClick={() => setOpen((v) => !v)}>
        <NavIcon name="chev" />
      </button>
      <ul id={id} className="ux-nd-m">
        {node.children.map((c) => (
          <li key={c.key}>
            <IntentLink href={c.href} data-nav={c.key} aria-current={active === c.key ? 'page' : undefined}><NavIcon name={c.icon} />{c.label}</IntentLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function UxNavLinks(): React.ReactElement {
  const pathname = usePathname() || '/';
  const active = activeNav(pathname);
  return (
    // UX-1 T5 (prototype C): kpopquiz.org draws its links as the prototype does (a0.css .kq-links-c).
    <nav className={KPOP_C ? 'ux-links kq-links-c' : 'ux-links'} aria-label="Main">
      {navTreeFor().map((it, i) => (
        <Fragment key={it.key}>
          {i > 0 && <span className="ux-lsp" aria-hidden="true" />}
          {it.children.length > 0 ? <NavGroup node={it} active={active} pathname={pathname} /> : (
            <IntentLink href={it.href} data-nav={it.key} aria-current={active === it.key ? 'page' : undefined}>
              <NavIcon name={it.icon} />{it.label}
              {it.key === 'daily' ? <UxDailyBadge /> : null}
              {CommunityDot && COMMUNITY_DOT && it.key === 'community' ? <CommunityDot /> : null}
            </IntentLink>
          )}
        </Fragment>
      ))}
    </nav>
  );
}
