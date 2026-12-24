'use client';

// CM-5: the cover step of the post editor (prototype "Cover photo (optional)"). The generated cover is the default. A photo of the author's own can be added: it is shrunk on the
// device, checked by the server, and shows on the post only after a moderator approves it. Until then the post uses the generated cover. The same step for everybody.

import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/ux-v1/icon';
import { shrinkToJpeg, uploadCover } from '@/lib/community/cover-client';
import { bareCover, reviewLine } from '@/lib/community/covers';

import type { CmPostFull } from '@/lib/community/contract.types';
import type { Retracted } from '@/lib/community/cover-client';
import type { PostCover } from '@/lib/community/covers';
import type { LibraryPhoto } from './post-editor';

export const COVER_CALLOUT = { strong: 'Photos are checked before they show.', rest: " Until then your post uses a generated cover. No photos of people you don't have the rights to." } as const;

interface Props {
  value: CmPostFull['cover'];
  onChange: (c: CmPostFull['cover']) => void;
  photos: readonly LibraryPhoto[];
  groupName: string;
  /** The review state of the photo the post already has (edit mode), as the author sees it. */
  reviewing?: 'pending' | 'refused' | 'expired' | null;
  /** Edit mode: takes the waiting photo back on the server. Called by the remove actions while a review is waiting. */
  onRetract?: () => Promise<Retracted>;
}

export function CoverStep({ value, onChange, photos, groupName, reviewing = null, onRetract }: Props): React.ReactElement {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'busy'>('idle');
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const [taken, setTaken] = useState(false);
  const [settled, setSettled] = useState<PostCover | undefined>(undefined);
  const shown = settled !== undefined ? (settled?.kind === 'generated' ? (settled.review ?? null) : null) : reviewing;
  const waiting = shown === 'pending' && !taken;
  const hasPhoto = value?.kind === 'upload';

  async function pick(file: File | undefined): Promise<void> {
    if (!file) return;
    setState('busy'); setMsg(null);
    const blob = await shrinkToJpeg(file);
    if (!blob) { setState('idle'); setMsg('This file is not a photo we can read. Use a JPEG, PNG or WebP.'); return; }
    const r = await uploadCover(blob);
    setState('idle');
    if (input.current) input.current.value = '';
    if (!r.ok) { setMsg(r.message); return; }
    setPreview(URL.createObjectURL(blob));
    onChange({ kind: 'upload', upload_id: r.uploadId });
  }
  async function remove(): Promise<void> {
    setPreview(null); setMsg(null);
    // A photo that waits for a review is taken back for real: choosing the generated cover alone would leave it in the queue.
    if (waiting && !hasPhoto && onRetract) {
      setState('busy');
      const r = await onRetract();
      setState('idle');
      if (r.state === 'failed') { setMsg('We could not take the photo back. Try again.'); return; }
      if (r.state === 'settled') {
        // The photo was answered meanwhile: show what the post really has, never say it is gone.
        setSettled(r.cover);
        const real = bareCover(r.cover);
        setMsg(r.cover?.kind === 'upload' ? 'Your photo was already published, so it could not be taken back.' : 'Your photo was not waiting any more.');
        if (real) onChange(real);
        return;
      }
      setTaken(true);
    }
    onChange({ kind: 'generated' });
  }

  const line = hasPhoto ? 'Photo added. It is checked before it shows.' : reviewLine(taken ? null : shown);
  return (
    <section className="cm-stack cm-cover-step" style={{ gap: 8 }} aria-labelledby="cm-cover-h">
      <h2 id="cm-cover-h" className="cm-h3">Cover photo <span className="cm-muted">(optional)</span></h2>
      <div className="cm-cover-pick">
        <button type="button" aria-pressed={value?.kind === 'generated' || value === null || value === undefined} onClick={() => void remove()}>Generated cover</button>
        {photos.map((p) => <button key={p.id} type="button" aria-pressed={value?.kind === 'library' && value.photo_id === p.id} onClick={() => onChange({ kind: 'library', photo_id: p.id })}>Licensed photo of {groupName} {'·'} {p.credit}</button>)}
      </div>
      {preview && hasPhoto ? (
        <div className="cm-phsel">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL of the photo just chosen */}
          <img src={preview} alt="Your cover photo (preview)" />
          <button type="button" className="cm-phsel-rm" aria-label="Remove photo" onClick={() => void remove()}><Icon name="x" /></button>
        </div>
      ) : (
        <button type="button" className="cm-addph" disabled={state === 'busy'} onClick={() => input.current?.click()}><Icon name="img" />{state === 'busy' ? 'Checking your photo' : hasPhoto ? 'Change the cover photo' : 'Add a cover photo'}</button>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="cm-sr" tabIndex={-1} aria-label="Cover photo file" onChange={(e) => void pick(e.target.files?.[0])} />
      {waiting && !hasPhoto && onRetract ? <button type="button" className="cm-addph" disabled={state === 'busy'} onClick={() => void remove()}>Take my photo back</button> : null}
      {line ? <p className="cm-pc-rev" role="status"><Icon name="clock" />{line}</p> : null}
      {msg ? <p className="cm-field-error" role="alert">{msg}</p> : null}
      <div className="cm-callout"><Icon name="shield" /><span><b>{COVER_CALLOUT.strong}</b>{COVER_CALLOUT.rest}</span></div>
    </section>
  );
}
