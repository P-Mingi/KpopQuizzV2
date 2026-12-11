import { loadShell } from '@/app/(site)/admin/insta/data';
import { instaDb } from '@/lib/insta/store';

import { Banner } from './Banner';
import { PanelNav } from './PanelNav';
import { NOTE_WARN } from './ui';

// INSTA-1 lane C: the frame of every /admin/insta page. Not a layout: the admin lock allows only two layouts in the admin trees, and a layout is not re-run
// on a client navigation anyway. Each page calls requireAdmin() and the flag check itself, then wraps its body in this.
// The parent admin layout already marks every admin page noindex.
export async function Shell({ children }: { children: React.ReactNode }): Promise<React.ReactElement> {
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
