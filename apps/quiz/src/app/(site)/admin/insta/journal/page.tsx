import { CHIP, H2, HINT, NOTE_ALERT, NOTE_OK, NOTE_WARN, PANEL } from '@/components/admin/insta/ui';
import { redact } from '@/lib/insta/redact';
import { instaDb, instaLive, recentLog } from '@/lib/insta/store';

import { loadShell } from '../data';
import { notFound } from 'next/navigation';

import { Shell } from '@/components/admin/insta/Shell';
import { requireAdmin } from '@/lib/admin/guard';
import { instaEnabled } from '@/lib/insta/flags';

export const dynamic = 'force-dynamic';

const LEVEL = { ok: NOTE_OK, warn: NOTE_WARN, alert: NOTE_ALERT, unknown: NOTE_OK } as const;

/** One log line, short: the detail is already redacted when stored and again here; a long one is cut. */
const brief = (detail: unknown): string => {
  const s = JSON.stringify(redact(detail));
  return s.length > 220 ? `${s.slice(0, 220)} (coupé)` : s;
};

async function JournalPageBody(): Promise<React.ReactElement> {
  const db = instaDb();
  const shell = await loadShell(db);
  const lines = shell.live && (await instaLive(db)) ? await recentLog(db, 60) : [];
  const t = shell.token;
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="token-h" className={PANEL}>
        <h2 id="token-h" className={H2}>Jeton</h2>
        <p className={LEVEL[t.level]}>{t.text}{t.level === 'warn' ? ' : alerte à partir de J+45, rouge à partir de J+52.' : ''}</p>
        <p className={`${HINT} mt-2`}>
          L&apos;âge vient de la date de création du jeton enregistrée en base (insta_settings.token_set_on). Le jeton lui-même n&apos;est jamais affiché ni écrit ici.
          {shell.settings?.token_checked_at ? ` Dernier contrôle : ${shell.settings.token_checked_at.slice(0, 16).replace('T', ' ')} UTC (${shell.settings.token_ok === false ? 'échec' : shell.settings.token_ok ? 'valide' : 'inconnu'}).` : ' Aucun contrôle enregistré pour l\'instant.'}
        </p>
      </section>
      <section aria-labelledby="log-h" className="flex flex-col gap-2">
        <h2 id="log-h" className={H2}>Journal</h2>
        {lines.length === 0 ? (
          <p className={HINT}>Aucune ligne dans le journal.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {lines.map((l) => (
              <li key={l.id} className="rounded-lg border border-default bg-surface p-2 text-sm text-primary">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={CHIP}>{l.kind}</span>
                  <span className={CHIP}>{l.outcome}</span>
                  <span className={HINT}>{l.at.slice(0, 16).replace('T', ' ')} UTC</span>
                  {l.post_id !== null && <span className={HINT}>post {l.post_id}</span>}
                  {l.cost_usd !== null && <span className={HINT}>{Number(l.cost_usd).toFixed(4)} USD</span>}
                </div>
                <p className="mt-1 break-words font-mono text-xs text-secondary">{brief(l.detail)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// The guard of the admin lock first, with nothing read before it (admin-lock.static.test.ts); then the flag; the shell wraps the page.
export default async function JournalPage(): Promise<React.ReactElement> {
  await requireAdmin();
  if (!instaEnabled()) notFound();
  return (
    <Shell>
      <JournalPageBody />
    </Shell>
  );
}
