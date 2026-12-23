// The console shell (server component, no hooks): heading, the tab row as real links (the tab is the `?tab=` query), and the tab body.
// The admin nav row of the board is the one the admin layout already draws; Community joins it through a request (docs/o1/requests/CMD-ui.md).

import Link from 'next/link';

import { ConsoleDuty } from './duty';
import { tabHref, visibleTabs } from '@/lib/community/console-view';

import type { TabId } from '@/lib/community/console-view';

export function ConsoleShell({ tab, gifsOn, children }: { tab: TabId; gifsOn: boolean; children: React.ReactNode }): React.ReactElement {
  return (
    <section className="pb-16" aria-labelledby="cm-console-h">
      <p className="mb-1 text-sm text-secondary">
        <Link href="/admin" className="hover:text-primary">Admin</Link> / Community
      </p>
      <h1 id="cm-console-h" className="text-2xl font-extrabold text-primary">Community</h1>
      <div className="mt-3"><ConsoleDuty /></div>
      <nav aria-label="Community console" className="mt-4 mb-6 flex flex-wrap gap-1 border-b border-default">
        {visibleTabs(gifsOn).map((t) => {
          const on = t.id === tab;
          return (
            <Link
              key={t.id}
              href={tabHref(t.id)}
              aria-current={on ? 'page' : undefined}
              className={`-mb-px border-b-2 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${on ? 'border-accent font-extrabold text-primary' : 'border-transparent font-semibold text-secondary hover:text-primary'}`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      <div role="region" aria-label={visibleTabs(gifsOn).find((t) => t.id === tab)?.label ?? 'Community'}>{children}</div>
    </section>
  );
}
