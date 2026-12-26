'use client';

// AD-2: the items of the queue: choose some, keep or remove them, undo. Every batch and every removal asks first. The actions
// re-check the lock on the server.
import { useEffect, useState, useTransition } from 'react';

import type { QueueResult } from '@/app/sites/[site]/(hub)/door-panel/traiter/actions';
import type { QueueItem } from '@/lib/admin/queue';

interface Props {
  readonly items: readonly QueueItem[];
  readonly keepAction: (keys: string[]) => Promise<QueueResult>;
  readonly removeAction: (keys: string[]) => Promise<QueueResult>;
  readonly undoAction: (token: string) => Promise<QueueResult>;
}

export function QueueList({ items, keepAction, removeAction, undoAction }: Props): React.ReactElement {
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [result, setResult] = useState<QueueResult | null>(null);
  const [busy, start] = useTransition();
  // The server refuses an undo after 15 minutes: the button goes then too.
  useEffect(() => {
    if (!result?.undo) return undefined;
    const timer = window.setTimeout(() => setResult({ ...result, undo: null }), result.undoForMs);
    return () => window.clearTimeout(timer);
  }, [result]);
  const present = chosen.filter((k) => items.some((i) => i.key === k));
  const selectable = items.filter((i) => i.keep || i.remove);
  const keepKeys = present.filter((k) => items.find((i) => i.key === k)?.keep);
  const removeKeys = present.filter((k) => items.find((i) => i.key === k)?.remove);

  const run = (action: () => Promise<QueueResult>): void => start(async () => {
    try {
      setResult(await action());
      setChosen([]);
    } catch {
      setResult({ text: 'L\'action a échoué, rechargez la page.', undo: null, undoForMs: 0 });
    }
  });

  const keep = (keys: string[]): void => {
    if (keys.length > 1 && !window.confirm(`Garder ${keys.length} éléments ?`)) return;
    run(() => keepAction(keys));
  };
  const remove = (keys: string[]): void => {
    const notes = [...new Set(keys.map((k) => items.find((i) => i.key === k)?.removeNote).filter(Boolean))];
    if (!window.confirm(`Retirer ${keys.length > 1 ? `${keys.length} éléments` : 'cet élément'} ?\n${notes.join('\n')}\nRien n'est effacé.`)) return;
    run(() => removeAction(keys));
  };

  return (
    <>
      <p role="status">
        {result?.text}
        {result?.undo ? <> <button type="button" disabled={busy} onClick={() => run(() => undoAction(result.undo!))}>Annuler</button></> : null}
      </p>
      <p className="bva-act">
        <button type="button" disabled={busy || selectable.length === 0} onClick={() => setChosen(present.length > 0 ? [] : selectable.map((i) => i.key))}>
          {present.length > 0 ? 'Tout décocher' : 'Tout cocher'}
        </button>
        <button type="button" disabled={busy || keepKeys.length === 0} onClick={() => keep(keepKeys)}>Garder ({keepKeys.length})</button>
        <button type="button" disabled={busy || removeKeys.length === 0} onClick={() => remove(removeKeys)}>Retirer ({removeKeys.length})</button>
      </p>
      <ul>
        {items.map((i) => (
          <li key={i.key} className="bva-item">
            <label>
              {i.keep || i.remove ? (
                <input type="checkbox" checked={present.includes(i.key)} onChange={(e) => setChosen(e.target.checked ? [...present, i.key] : present.filter((k) => k !== i.key))} />
              ) : null}
              <b>{i.title}</b>
            </label>
            <span className="bva-m">{[i.sub, i.at].filter(Boolean).join(', ')}</span>
            {i.detail ? <span className="bva-quote">{i.detail}</span> : null}
            {i.images.length > 0 ? (
              <span className="bva-thumbs">
                {i.images.map((src) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={src} src={src} alt="Image envoyée par un joueur" width={96} height={96} loading="lazy" referrerPolicy="no-referrer" />
                ))}
              </span>
            ) : null}
            <span className="bva-act">
              {i.keep ? <button type="button" disabled={busy} onClick={() => keep([i.key])}>{i.keep}</button> : null}
              {i.remove ? <button type="button" disabled={busy} onClick={() => remove([i.key])}>{i.remove}</button> : null}
              {i.links.map((l) => <a key={l.href + l.label} href={l.href} target="_blank" rel="noreferrer">{l.label}</a>)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
