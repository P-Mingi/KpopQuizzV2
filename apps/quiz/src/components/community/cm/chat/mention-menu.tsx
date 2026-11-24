'use client';

// COMMUNITY-1 lane B (plan 8.1, S07 crops 3 and 12): the autocomplete after "@". `GET /api/community/spaces/[id]/members?q=` (8 rows,
// `cm_member_search`: active members, fans who blocked you skipped). Up and Down move, Enter or Tab picks, Esc closes. A tier cap of
// mentions is told when it is reached. It never holds the full member list.

import { withBasePath } from '@/lib/site/base-path';
import { useEffect, useRef, useState } from 'react';

import { UxAvatar } from '@/components/ux-v1/avatar';
import { CHAT } from './copy';

import type { CmAuthor } from '@/lib/community/contract.types';

export interface MentionMenuProps {
  space: number;
  /** The text after the "@" (without it). Null: the menu is closed. */
  query: string | null;
  limitReached: number | null;
  onPick: (a: CmAuthor) => void;
  onClose: () => void;
  /** The composer forwards its key events here. Returns true when the menu used the key. */
  registerKeys: (h: (e: React.KeyboardEvent) => boolean) => void;
  id: string;
}

export function MentionMenu({ space, query, limitReached, onPick, onClose, registerKeys, id }: MentionMenuProps): React.ReactElement | null {
  const [rows, setRows] = useState<CmAuthor[]>([]);
  const [i, setI] = useState(0);
  const ac = useRef<AbortController | null>(null);
  const open = query !== null;

  useEffect(() => {
    if (query === null || limitReached !== null) { setRows([]); return; }
    const t = window.setTimeout(async () => {
      ac.current?.abort();
      const c = new AbortController(); ac.current = c;
      try {
        const r = await fetch(withBasePath(`/api/community/spaces/${space}/members?q=${encodeURIComponent(query)}`), { signal: c.signal, credentials: 'same-origin' });
        if (!r.ok) { setRows([]); return; }
        setRows(((await r.json()) as { members: CmAuthor[] }).members);
        setI(0);
      } catch { /* aborted or offline: no menu */ }
    }, 120);
    return () => window.clearTimeout(t);
  }, [query, space, limitReached]);

  useEffect(() => {
    registerKeys((e) => {
      if (!open) return false;
      if (limitReached !== null) { if (e.key === 'Escape') { onClose(); return true; } return false; }
      if (rows.length === 0) return false;
      if (e.key === 'ArrowDown') { setI((x) => (x + 1) % rows.length); return true; }
      if (e.key === 'ArrowUp') { setI((x) => (x - 1 + rows.length) % rows.length); return true; }
      if (e.key === 'Enter' || e.key === 'Tab') { onPick(rows[i]!); return true; }
      if (e.key === 'Escape') { onClose(); return true; }
      return false;
    });
  }, [open, rows, i, limitReached, onPick, onClose, registerKeys]);

  if (!open) return null;
  if (limitReached !== null) return <div className="cmc-men" role="status"><p className="cmc-men-lim">{CHAT.mentionLimit(limitReached)}</p></div>;
  if (rows.length === 0) return null;
  return (
    <div className="cmc-men" id={id}>
      <ul role="listbox" aria-label="Members">
        {rows.map((a, n) => (
          <li key={a.id} role="option" id={`${id}-${n}`} aria-selected={n === i} className={n === i ? 'is-on' : ''} onPointerDown={(e) => { e.preventDefault(); onPick(a); }} onMouseEnter={() => setI(n)}>
            <UxAvatar name={a.name} src={a.avatar} size={28} />
            <span><b>@{a.handle}</b><small>{a.name}</small></span>
          </li>
        ))}
      </ul>
      <p className="cmc-men-help">{CHAT.mentionHelp}</p>
      <p className="cmc-men-help">{CHAT.mentionKeys}</p>
    </div>
  );
}
