'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { BTN_PRIMARY, HINT, INPUT, LABEL, NOTE_ALERT, NOTE_OK } from './ui';

const MAX_BYTES = 3_500_000;

/** Shrinks a big phone photo in the browser (the route takes 4 MB at most). Returns the file untouched when it is small or the browser cannot decode it. */
async function shrink(file: File): Promise<File> {
  if (file.size <= MAX_BYTES) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

/** The upload of an image for the image slots: the owner's own photo, or a Wikimedia Commons photo he downloaded. The row starts "non vérifiée". */
export function UploadForm(): React.ReactElement {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<'owner_upload' | 'commons'>('owner_upload');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get('file');
    if (!(file instanceof File) || file.size === 0) { setMsg({ ok: false, text: 'Choisissez un fichier.' }); return; }
    setBusy(true);
    setMsg(null);
    try {
      fd.set('file', await shrink(file));
      const res = await fetch('/api/admin/insta/upload', { method: 'POST', body: fd });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      setMsg({ ok: res.ok && data.ok === true, text: data.message ?? (res.ok ? 'Image enregistrée.' : 'Envoi refusé.') });
      if (res.ok && data.ok) { form.current?.reset(); router.refresh(); }
    } catch {
      setMsg({ ok: false, text: 'Envoi impossible : vérifiez la connexion.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={form} onSubmit={(e) => void submit(e)} className="flex flex-col gap-3" encType="multipart/form-data">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-primary">Origine de l&apos;image</legend>
        <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="radio" name="kind" value="owner_upload" checked={kind === 'owner_upload'} onChange={() => setKind('owner_upload')} /> Ma photo</label>
        <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="radio" name="kind" value="commons" checked={kind === 'commons'} onChange={() => setKind('commons')} /> Photo Wikimedia Commons</label>
      </fieldset>
      <label className={LABEL}><span>Fichier (JPEG, PNG ou WebP)</span><input type="file" name="file" accept="image/jpeg,image/png,image/webp" className={INPUT} required /></label>
      <label className={LABEL}><span>Auteur</span><input type="text" name="author" maxLength={120} className={INPUT} required /></label>
      {kind === 'commons' ? (
        <>
          <label className={LABEL}>
            <span>Licence</span>
            <select name="licence" className={INPUT} required defaultValue="">
              <option value="" disabled>Choisir</option>
              <option value="cc0">CC0</option>
              <option value="public_domain">Domaine public</option>
              <option value="cc_by">CC BY</option>
              <option value="cc_by_sa">CC BY-SA (jamais de texte dessus)</option>
            </select>
          </label>
          <label className={LABEL}><span>Titre du fichier Commons</span><input type="text" name="commonsTitle" maxLength={200} placeholder="File:Exemple.jpg" className={INPUT} required /></label>
          <label className={LABEL}><span>Lien de la page Commons</span><input type="url" name="sourceUrl" maxLength={300} placeholder="https://commons.wikimedia.org/wiki/File:Exemple.jpg" className={INPUT} required /></label>
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="subjectAdult" required /> La personne photographiée est adulte, aucun enfant identifiable</label>
        </>
      ) : (
        <>
          <input type="hidden" name="licence" value="owner" />
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="ownPhoto" required /> J&apos;ai pris cette photo moi-même</label>
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-primary"><input type="checkbox" name="subjectAdult" required /> Aucun enfant identifiable, aucun inconnu en gros plan</label>
        </>
      )}
      <p className={HINT}>La case « vérifié » reste décochée : cochez-la après avoir contrôlé l&apos;auteur et la licence. Aucune image d&apos;idol sans licence vérifiée.</p>
      <button type="submit" disabled={busy} className={BTN_PRIMARY}>{busy ? 'Envoi en cours' : 'Téléverser l\'image'}</button>
      <p role="status" aria-live="polite" className={msg === null ? 'sr-only' : msg.ok ? NOTE_OK : NOTE_ALERT}>{msg?.text ?? ''}</p>
    </form>
  );
}
