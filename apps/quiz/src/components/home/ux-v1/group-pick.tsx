'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { Icon } from '@/components/ux-v1/icon';
import { forgetGroupMemory, GROUP_CHANGE_EVENT, GROUP_EVENT, GROUP_KEY, parseGroupMemory, syncGroupMemory, writeGroupMemory } from '@/lib/home/group-memory';

interface PickGroup { slug: string; name: string }

function subscribe(cb: () => void): () => void {
  window.addEventListener('storage', cb);
  window.addEventListener(GROUP_EVENT, cb);
  return () => { window.removeEventListener('storage', cb); window.removeEventListener(GROUP_EVENT, cb); };
}
/** The raw key is the snapshot (a string compares by value); the server and the hydration read "no group". */
const snapshot = (): string => { try { return window.localStorage.getItem(GROUP_KEY) ?? ''; } catch { return ''; } };

/**
 * UX-2 E, the client half of "Pick your group": it remembers the first tap on a group of the list (the navigation to the hub goes on), shows the line
 * "{Group}: saved on this device. Change" under the list, and opens the sheet "Change your group" (search, the groups, "Forget {Group}").
 * The saved ring itself is CSS on html[data-kq-group], set by the head script before the first paint, so nothing here moves the page.
 */
export function GroupPick({ groups }: { groups: PickGroup[] }): React.ReactElement {
  const raw = useSyncExternalStore(subscribe, snapshot, () => '');
  const saved = useMemo(() => parseGroupMemory(raw || null), [raw]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onClick = (e: MouseEvent): void => {
      const a = (e.target as Element | null)?.closest<HTMLElement>('a[data-kq-gslug]');
      if (a?.dataset.kqGslug) writeGroupMemory(a.dataset.kqGslug, a.dataset.kqGname ?? a.dataset.kqGslug);
    };
    document.addEventListener('click', onClick);
    const open = (): void => { if (!dialog.current?.open) dialog.current?.showModal(); };
    window.addEventListener(GROUP_CHANGE_EVENT, open);
    // Keep the attribute right when another tab changed the key.
    syncGroupMemory();
    window.addEventListener('storage', syncGroupMemory);
    return () => { window.removeEventListener(GROUP_CHANGE_EVENT, open); document.removeEventListener('click', onClick); window.removeEventListener('storage', syncGroupMemory); };
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? groups.filter((g) => g.name.toLowerCase().includes(q) || g.slug.includes(q.replace(/\s+/g, '-'))) : groups;
  }, [groups, query]);
  const close = (): void => { dialog.current?.close(); setQuery(''); };

  return (
    <>
      <p className="kqh-saved">
        {saved ? (
          <>
            <Icon name="check" size={16} />
            <span>{saved.name}: saved on this device.</span>
            <button type="button" className="kqh-change" onClick={() => dialog.current?.showModal()}>Change</button>
          </>
        ) : null}
      </p>
      <dialog ref={dialog} className="kqh-sheet" aria-labelledby="kqh-sheet-h" onClick={(e) => { if (e.target === dialog.current) close(); }} onClose={() => setQuery('')}>
        <div className="kqh-sheet-in">
          <div className="kqh-sheet-top">
            <h3 id="kqh-sheet-h">Change your group</h3>
            <button type="button" className="kqh-sheet-x" aria-label="Close" onClick={close}><Icon name="x" /></button>
          </div>
          <label className="kqh-sheet-f">
            <Icon name="search" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a group" aria-label="Find a group" autoComplete="off" spellCheck={false} />
          </label>
          <ul className="kqh-sheet-l">
            {shown.map((g) => (
              <li key={g.slug}>
                <button type="button" className={g.slug === saved?.slug ? 'is-on' : undefined} onClick={() => { writeGroupMemory(g.slug, g.name); close(); }}>
                  {g.name}{g.slug === saved?.slug ? <Icon name="check" size={16} /> : null}
                </button>
              </li>
            ))}
          </ul>
          {saved ? <button type="button" className="kqh-forget" onClick={() => { forgetGroupMemory(); close(); }}>Forget {saved.name}</button> : null}
        </div>
      </dialog>
    </>
  );
}
