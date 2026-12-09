import { PanelNav } from '@/components/admin/insta/PanelNav';
import { Banner } from '@/components/admin/insta/Banner';
import { NOTE_WARN } from '@/components/admin/insta/ui';
import { instaDb } from '@/lib/insta/store';

import { loadShell } from './data';
import { pageGate } from './gate';

import type { Metadata } from 'next';

// /admin/insta (INSTA-1 lane C): the Instagram panel, in French, for the owner on his phone or his desktop.
// INSTA_ENABLED off answers 404 like every flag-gated admin page; then the admin lock (ADMIN-1). Every page and every action re-checks both:
// a layout is not re-run on a client navigation. Never indexed.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Instagram | Admin | KpopQuiz',
  robots: { index: false, follow: false },
};

export default async function InstaLayout({ children }: { children: React.ReactNode }): Promise<React.ReactElement> {
  await pageGate();
  const shell = await loadShell(instaDb());
  return (
    <div className="flex flex-col gap-4 pb-12" data-insta-panel>
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold text-primary">Instagram kpopVerse</h1>
        <Banner shell={shell} />
        <PanelNav />
      </header>
      {shell.problem && <p className={NOTE_WARN}>{shell.problem}</p>}
      <main className="flex flex-col gap-4">{children}</main>
    </div>
  );
}
