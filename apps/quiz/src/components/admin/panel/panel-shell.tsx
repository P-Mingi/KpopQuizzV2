// AD-1: the frame of every page of the one admin panel (docs/chantier/admin-proto): side menu on a computer, a bar of four sections
// and "Plus" on a phone, the site choice and the search on top. Server components only: the secret address (`prefix`) arrives as a
// prop from the page, which got it from requireAdminDoor(), and reaches only the admin's browser. French, phone first.
import { adminHref, PHONE_BAR, SECTIONS } from '@/lib/admin/menu';
import { PANEL_SITES, SITE_LABELS } from '@/lib/admin/site';

import { PANEL_CSS } from './panel-css';

import type { SectionKey } from '@/lib/admin/menu';
import type { SiteId } from '@/lib/site/types';

interface PanelShellProps {
  readonly prefix: string;
  readonly site: SiteId | null;
  readonly section: SectionKey;
  readonly title: string;
  /** The path of this page below the panel's address, so the site choice stays on it. */
  readonly path: string;
  /** The text of the search box, on the search page. */
  readonly query?: string;
  readonly children: React.ReactNode;
}

const MENU = [...SECTIONS, { key: 'journal', path: '/journal', label: 'Journal' }] as const;

export function PanelShell({ prefix, site, section, title, path, query, children }: PanelShellProps): React.ReactElement {
  const link = (s: (typeof MENU)[number], cls?: string): React.ReactElement => (
    <a key={s.key} href={adminHref(prefix, s.path, site)} className={cls} aria-current={s.key === section ? 'page' : undefined}>{s.label}</a>
  );
  const bar = MENU.filter((s) => (PHONE_BAR as readonly string[]).includes(s.key));
  const more = MENU.filter((s) => !(PHONE_BAR as readonly string[]).includes(s.key));
  return (
    <div className="bva" data-admin-panel="" lang="fr">
      <style>{PANEL_CSS}</style>
      <aside>
        <p className="bva-brand">Bunnyverse Admin</p>
        <nav aria-label="Sections">{MENU.map((s) => link(s))}</nav>
      </aside>
      <div className="bva-col">
        <header>
          <form action={`${prefix}/recherche`} method="get" role="search">
            {site ? <input type="hidden" name="site" value={site} /> : null}
            <input type="search" name="q" defaultValue={query} placeholder="Chercher un joueur ou un quiz" aria-label="Chercher un joueur ou un quiz" maxLength={50} autoComplete="off" />
            <button type="submit">Chercher</button>
          </form>
          <nav aria-label="Site" className="bva-sites">
            <a href={adminHref(prefix, path, null)} aria-current={site === null ? 'true' : undefined}>Tous les sites</a>
            {PANEL_SITES.map((id) => (
              <a key={id} href={adminHref(prefix, path, id)} aria-current={site === id ? 'true' : undefined}>{SITE_LABELS[id]}</a>
            ))}
          </nav>
        </header>
        <main>
          <h1>{title}</h1>
          {children}
        </main>
      </div>
      <nav aria-label="Menu" className="bva-bar">
        {bar.map((s) => link(s))}
        <details>
          <summary data-current={more.some((s) => s.key === section) ? '' : undefined}>Plus</summary>
          <div>{more.map((s) => link(s))}</div>
        </details>
      </nav>
    </div>
  );
}

export function Box({ children }: { children: React.ReactNode }): React.ReactElement {
  return <div className="bva-box">{children}</div>;
}
