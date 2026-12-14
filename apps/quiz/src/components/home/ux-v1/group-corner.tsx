'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';

import { CIcon } from '@/components/ux-v1/c-icon';
import { Icon } from '@/components/ux-v1/icon';
import { GROUP_CHANGE_EVENT, GROUP_EVENT, GROUP_KEY, parseGroupMemory } from '@/lib/home/group-memory';
import { withBasePath } from '@/lib/site/base-path';

import type { CIconName } from '@/components/ux-v1/c-icon';
import type { GroupCornerData } from '@/lib/home/group-corner';

function subscribe(cb: () => void): () => void {
  window.addEventListener('storage', cb);
  window.addEventListener(GROUP_EVENT, cb);
  return () => { window.removeEventListener('storage', cb); window.removeEventListener(GROUP_EVENT, cb); };
}
const snapshot = (): string => { try { return window.localStorage.getItem(GROUP_KEY) ?? ''; } catch { return ''; } };

const ICON: Record<string, CIconName> = { quizzes: 'layers', blindtest: 'music', 'name-all': 'grid', 'which-member': 'help', 'this-or-that': 'bolt', live: 'device' };

type State = { slug: string; data: GroupCornerData | null } | null;
const seen = new Map<string, GroupCornerData | null>();

/**
 * UX-2 D (kpopquiz.org), "Your {Group} corner": for a fan who remembered a group on this device (lib/home/group-memory.ts) it shows the group's most played quiz
 * and the ways to play it, read from GET /api/home/group-corner (ISR 1 h; the group's own public data, nothing about the fan is sent but the slug the fan picked).
 * Renders nothing on the server and without a remembered group. While the answer comes the slot (CSS, html[data-kq-group]) shows a skeleton of the same height;
 * a group with no corner (under three quizzes, a failed read) leaves the slot closed and the home in its first-visit state.
 */
export function GroupCorner(): React.ReactElement | null {
  const raw = useSyncExternalStore(subscribe, snapshot, () => '');
  const saved = useMemo(() => parseGroupMemory(raw || null), [raw]);
  const slug = saved?.slug ?? null;
  const [state, setState] = useState<State>(null);

  useEffect(() => {
    if (!slug) return;
    if (seen.has(slug)) { setState({ slug, data: seen.get(slug) ?? null }); return; }
    const ctl = new AbortController();
    fetch(withBasePath(`/api/home/group-corner?slug=${encodeURIComponent(slug)}`), { signal: ctl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<GroupCornerData>) : null))
      .catch(() => null)
      .then((d) => { if (!ctl.signal.aborted) { seen.set(slug, d); setState({ slug, data: d }); } });
    return () => ctl.abort();
  }, [slug]);

  if (!slug) return null;
  if (!state || state.slug !== slug) return null; // the slot's :empty skeleton shows meanwhile
  const c = state.data;
  if (!c) return <i hidden data-kq-none="" />;
  const change = (): void => { window.dispatchEvent(new Event(GROUP_CHANGE_EVENT)); };

  return (
    <section className="kqh-corner" aria-labelledby="kqh-corner-h">
      <div className="kqh-c-side">
        {c.photo ? <Image src={c.photo} alt="" fill sizes="220px" className="kqh-c-bg" /> : null}
        <span className={`kqh-c-av${c.photo ? '' : ' is-ini'}`} aria-hidden="true">
          {c.photo ? <Image src={c.photo} alt="" fill sizes="(max-width: 1099px) 64px, 200px" className="p1-img" /> : c.initials}
        </span>
        <div className="kqh-c-ttl">
          <p className="kqh-c-k">Your group</p>
          <h2 id="kqh-corner-h">Your {c.name} corner</h2>
          <p className="kqh-c-m">
            {c.fandom ? `${c.fandom} · ` : ''}{c.quizzes.toLocaleString('en-US')} quizzes{c.songs > 0 ? ` · ${c.songs.toLocaleString('en-US')} blind test songs` : ''}
          </p>
          <p className="kqh-c-sv">Saved on this device</p>
        </div>
        <button type="button" className="kqh-c-chg" onClick={change}>Change</button>
        <p className="kqh-c-saved"><Icon name="check" size={16} /> Saved on this device. <button type="button" onClick={change}>Change</button></p>
      </div>
      <div className="kqh-c-main">
        {c.best ? (
          <Link href={c.best.href} className="kqh-c-best" aria-label={`Play the top ${c.name} quiz: ${c.best.title}`}>
            <span className="kqh-c-cv" aria-hidden="true">
              {c.best.cover ? <Image src={c.best.cover} alt="" fill sizes="(max-width: 1099px) 64px, 200px" className="p1-img" /> : <span className="kqh-c-ini">{c.initials}</span>}
            </span>
            <span className="kqh-c-bt">
              <span className="kqh-c-bk">Most played {c.name} quiz</span>
              <b>{c.best.title}</b>
              <small><span className="kqh-c-bd">{c.best.type} &middot; {c.best.level} &middot; </span>{c.best.playsLabel}{c.best.avgPct !== null ? ` · ${c.best.avgPct}% average` : ''}</small>
            </span>
            <span className="kqh-c-go" aria-hidden="true"><CIcon name="play" size={14} />Play</span>
            <span className="kqh-c-chev" aria-hidden="true"><Icon name="right" size={18} /></span>
          </Link>
        ) : null}
        {c.tiles.length >= 2 ? (
          <div className="kqh-c-play">
            <div className="kqh-c-ph"><h3>Play {c.name}</h3><Link href={c.hub} className="kqh-c-hub">{c.name} hub</Link></div>
            <div className="kqh-c-tiles">
              {c.tiles.map((t) => (
                <Link key={t.key} href={t.href} className="kqh-c-tile" prefetch={false}>
                  <CIcon name={ICON[t.key] ?? 'layers'} size={20} />
                  <span><b>{t.title}</b><small>{t.sub}</small></span>
                </Link>
              ))}
            </div>
          </div>
        ) : c.best ? <Link href={c.hub} className="kqh-c-hub kqh-c-hub-solo">{c.name} hub</Link> : null}
      </div>
    </section>
  );
}
