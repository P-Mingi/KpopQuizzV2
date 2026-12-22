'use client';

// SOCIAL-1 S1c: "Importer" on /admin/social. The owner picks the .zip of the kq-social conversation (or its JSON files and pictures) on the
// phone; the browser reads it, runs the same checks as the server and shows the dry run; "Confirmer l'import" then sends the drafts, the
// pictures one by one (4 MB each at most), and asks the server to check them again on the stored bytes and insert the PASS drafts.
// No key in the browser: every write goes through /api/admin/social/import, behind the admin lock.
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { BTN, BTN_PRIMARY, H2, HINT, NOTE_ALERT, NOTE_OK, PANEL } from '@/components/admin/insta/ui';
import { checkImport, IMPORT_MAX_BYTES } from '@/lib/social/draft';
import { imageInfo } from '@/lib/social/image-size';
import { unzip, ZipRefused } from '@/lib/social/zip';

import type { CheckedDraft, MediaFact } from '@/lib/social/draft';
import type { ImageInfo } from '@/lib/social/image-size';

const API = '/api/admin/social/import';

interface Row { readonly source: string; readonly key: string | null; readonly status: 'ok' | 'refused' | 'already' | 'imported'; readonly reasons: readonly string[] }
interface Loaded { readonly drafts: Array<{ source: string; json: unknown }>; readonly pictures: Map<string, { bytes: Uint8Array; info: ImageInfo | null }>; readonly checked: CheckedDraft[] }

const STATUS: Record<Row['status'], string> = { ok: 'PASS, prêt', refused: 'Refusé', already: 'Déjà importé', imported: 'Importé' };

async function post(body: unknown): Promise<{ ok: boolean; message: string; rows?: Row[]; uploads?: Array<{ key: string; index: number; file: string }> }> {
  const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return res.json().catch(() => ({ ok: false, message: `Réponse illisible (${res.status}).` }));
}

export function ImportPanel(): React.ReactElement {
  const router = useRouter();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function read(list: FileList | null): Promise<void> {
    setRows(null);
    setNote(null);
    setLoaded(null);
    if (!list || list.length === 0) return;
    const size = [...list].reduce((s, f) => s + f.size, 0);
    if (size > IMPORT_MAX_BYTES) { setNote({ ok: false, text: 'Import trop gros (25 Mo au plus).' }); return; }
    setBusy(true);
    try {
      const entries: Array<{ name: string; bytes: Uint8Array }> = [];
      for (const f of [...list]) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (/\.zip$/i.test(f.name)) entries.push(...(await unzip(bytes)));
        else entries.push({ name: f.name, bytes });
      }
      const drafts: Loaded['drafts'] = [];
      const pictures: Loaded['pictures'] = new Map();
      for (const e of entries) {
        if (/\.json$/i.test(e.name)) {
          let json: unknown = null;
          try { json = JSON.parse(new TextDecoder().decode(e.bytes)); } catch { json = null; }
          drafts.push({ source: e.name, json });
        } else if (/\.(jpe?g|png)$/i.test(e.name)) {
          pictures.set(e.name, { bytes: e.bytes, info: imageInfo(e.bytes) });
        }
      }
      const facts = (name: string): MediaFact | undefined => {
        const p = pictures.get(name);
        return p ? { bytes: p.bytes.length, info: p.info } : undefined;
      };
      const total = [...pictures.values()].reduce((s, p) => s + p.bytes.length, 0);
      const { checked, problem } = checkImport(drafts, facts, total, new Date());
      if (problem) { setNote({ ok: false, text: problem }); return; }
      setLoaded({ drafts, pictures, checked });
      setRows(checked.map((c) => ({ source: c.source, key: c.key, status: c.post ? 'ok' : 'refused', reasons: c.reasons })));
    } catch (e) {
      setNote({ ok: false, text: e instanceof ZipRefused ? e.message : 'Lecture impossible de ces fichiers.' });
    } finally {
      setBusy(false);
    }
  }

  async function confirm(): Promise<void> {
    if (!loaded) return;
    setBusy(true);
    setNote({ ok: true, text: 'Vérification par le serveur.' });
    try {
      const files = [...loaded.pictures.entries()].map(([name, p]) => ({ name, bytes: p.bytes.length, mime: p.info?.mime ?? null, width: p.info?.width ?? null, height: p.info?.height ?? null }));
      const plan = await post({ step: 'plan', drafts: loaded.drafts, files });
      if (!plan.ok || !plan.rows) { setNote({ ok: false, text: plan.message }); return; }
      setRows(plan.rows);
      const uploads = plan.uploads ?? [];
      const failed: string[] = [];
      for (const [i, u] of uploads.entries()) {
        setNote({ ok: true, text: `Envoi des images : ${i + 1} sur ${uploads.length}.` });
        const p = loaded.pictures.get(u.file);
        if (!p) { failed.push(`${u.file} : introuvable.`); continue; }
        const fd = new FormData();
        fd.set('key', u.key);
        fd.set('index', String(u.index));
        fd.set('name', u.file);
        fd.set('file', new Blob([p.bytes as BlobPart], { type: p.info?.mime ?? 'application/octet-stream' }), u.file);
        const res = await fetch(API, { method: 'POST', body: fd });
        const answer = (await res.json().catch(() => ({ ok: false, message: `${u.file} : réponse illisible.` }))) as { ok: boolean; message: string };
        if (!answer.ok) failed.push(answer.message);
      }
      const done = await post({ step: 'commit', drafts: loaded.drafts });
      if (!done.ok || !done.rows) { setNote({ ok: false, text: done.message }); return; }
      setRows(done.rows);
      setNote({ ok: failed.length === 0, text: [done.message, ...failed].join('\n') });
      setLoaded(null);
      router.refresh();
    } catch {
      setNote({ ok: false, text: 'Le réseau a coupé : relancez l\'import (il ne crée jamais deux fois le même post).' });
    } finally {
      setBusy(false);
    }
  }

  const ready = rows?.filter((r) => r.status === 'ok').length ?? 0;
  return (
    <section aria-labelledby="social-import" className={`${PANEL} flex flex-col gap-3`}>
      <h2 id="social-import" className={H2}>Importer des brouillons</h2>
      <p className={HINT}>Le .zip de la conversation kq-social, ou ses fichiers JSON et images. 25 Mo au plus, 4 Mo par image. Seuls les PASS du gardien entrent, en statut à approuver.</p>
      <label className={`${BTN} cursor-pointer`}>
        Choisir les fichiers
        <input type="file" multiple accept=".zip,.json,.jpg,.jpeg,.png,application/zip,application/json,image/jpeg,image/png" className="sr-only"
          disabled={busy} onChange={(e) => void read(e.currentTarget.files)} />
      </label>
      {rows && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-primary">
            <caption className="sr-only">Aperçu de l&apos;import</caption>
            <thead><tr><th scope="col" className="py-1 pr-2">Fichier</th><th scope="col" className="py-1 pr-2">Résultat</th><th scope="col" className="py-1">Raisons</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.source} className="border-t border-default align-top">
                  <td className="py-1 pr-2 break-all">{r.source}</td>
                  <td className="py-1 pr-2 whitespace-nowrap font-semibold">{STATUS[r.status]}</td>
                  <td className="py-1"><ul className="list-disc pl-4">{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {loaded && (
        <button type="button" className={BTN_PRIMARY} disabled={busy || ready === 0} onClick={() => void confirm()}>
          {busy ? 'En cours' : `Confirmer l'import (${ready} post${ready > 1 ? 's' : ''})`}
        </button>
      )}
      <p role="status" aria-live="polite" className={note ? `${note.ok ? NOTE_OK : NOTE_ALERT} whitespace-pre-line` : 'sr-only'}>{note?.text ?? ''}</p>
    </section>
  );
}
