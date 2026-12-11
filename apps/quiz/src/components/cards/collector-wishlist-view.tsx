'use client';

// KpopCards CARDS-UPGRADE-1, lane D (NET_CARDS_COLLECTOR, C2#7): the wishlist page, /kpopcards/wishlist. "Looking for: 12 cards · 2,180 shards to craft them",
// the cards in the order they were added or the cheapest craft first, the shards the player can spend now, and the heart to take a card off. The data is GET
// /api/cards/wishlist (WishlistPage); until the route answers, the page builds the same list from the wallet and the catalog. A missing card shows its art
// dimmed with "Missing", the one rule everywhere.
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

import { kcPath } from '@/lib/cards/kc-paths';
import { ECON_ERRORS, isEconError, wishCard } from '@/lib/cards/economy-api';
import { craftCost } from '@/lib/cards/rules';
import { lookingForLine, wishRows } from '@/lib/cards/ui-model-collector';
import { isApiError } from '@/lib/kpopcards/contract';
import { WISHLIST_CAP } from '@/lib/kpopcards/upgrade-contract';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';

import { CardFront, Ico } from './card-art';
import { useCards } from './cards-provider';
import { useUpgradeApi } from './use-upgrade';

import '@/styles/cards/cards-collector.css';

import type { WishSort } from '@/lib/cards/ui-model-collector';
import type { WishlistPage } from '@/lib/kpopcards/upgrade-contract';

const num = (n: number): string => n.toLocaleString('en-US');

export function CollectorWishlistView(): React.ReactElement {
  const { status, state, byN, refresh, toast } = useCards();
  const api = useUpgradeApi();
  const signIn = useSignIn();
  const [page, setPage] = useState<WishlistPage | null>(null);
  const [sort, setSort] = useState<WishSort>('added');
  const [busy, setBusy] = useState<number | null>(null);
  const wished = state?.wishlist;
  const wishKey = (wished ?? []).join(',');
  const free = Math.max(0, (state?.shards ?? 0) - Math.max(0, state?.shardsKept ?? 0));

  // The route's answer, read again each time the wishlist or the wallet changes; a failed or missing route falls back to the wallet and the catalog.
  useEffect(() => {
    let live = true;
    if (!api || status !== 'ready') { setPage(null); return undefined; }
    void api.wishlist().then((r) => { if (live) setPage(isApiError(r) ? null : r); });
    return () => { live = false; };
  }, [api, status, wishKey, state?.shards]);

  const built = useMemo<WishlistPage | null>(() => {
    if (page) return page;
    if (status !== 'ready' || !state) return null;
    const items = (wished ?? []).flatMap((n) => {
      const c = byN.get(n);
      if (!c) return [];
      const cost = craftCost(c.rarity);
      return [{ n: c.n, num: c.num, name: c.name, edition: c.edition, kind: c.kind, group: c.group, craft: cost, issued: true }];
    });
    return { items, count: items.length, cap: WISHLIST_CAP, shardsToCraft: items.reduce((a, x) => a + (x.craft ?? 0), 0), freeShards: free };
  }, [page, status, state, wished, byN, free]);

  const rows = useMemo(() => (built ? wishRows(built.items, built.freeShards, sort) : []), [built, sort]);
  const remove = async (n: number): Promise<void> => {
    if (busy !== null) return;
    setBusy(n);
    const r = await wishCard(n, false);
    if (isEconError(r)) toast(ECON_ERRORS[r.error] ?? ECON_ERRORS.failed!);
    else await refresh();
    setBusy(null);
  };

  return (
    <div className="wrap page kcu-col kcu-wish">
      <p><Link className="back-link" href={kcPath.collection}><span aria-hidden="true">&larr;</span> Collection</Link></p>
      <h1 className="h1" id="t-wishlist">Wishlist</h1>
      {status === 'guest' ? (
        <p className="page-note" role="status">Sign in to keep a wishlist. <button type="button" className="btn-outline sm" onClick={() => signIn({ title: 'Sign in to keep a wishlist', sub: 'Your collection lives with your account.' })}>Sign in</button></p>
      ) : null}
      {built ? (
        <>
          <p className="lede" id="wish-line">{lookingForLine(built.count, built.shardsToCraft)}</p>
          <p className="wish-sub"><span className="num">{built.count} of {built.cap}</span> cards on your list · You have <span className="num">{num(built.freeShards)}</span> free shards</p>
          {rows.length > 0 ? (
            <div className="seg wish-sort" role="group" aria-label="Sort the wishlist">
              <button type="button" aria-pressed={sort === 'added'} onClick={() => setSort('added')}>Added</button>
              <button type="button" aria-pressed={sort === 'craft'} onClick={() => setSort('craft')}>Cheapest craft</button>
            </div>
          ) : null}
          {rows.length === 0 ? (
            <p className="emptyline" id="wish-empty">Nothing here yet. Tap the heart under a missing card to add it. <Link href={kcPath.collection}>Open your collection</Link></p>
          ) : (
            <ul className="wish-list" id="wish-list">
              {rows.map((r) => {
                const c = byN.get(r.n);
                return (
                  <li key={r.n} className="wish-row">
                    {c ? <Link className="wish-card" href={kcPath.card(r.num)} aria-label={`${r.name}, ${r.edition}, missing`}><CardFront card={c} missing /></Link> : null}
                    <div className="wish-info">
                      <b className="wish-name">{r.name}</b>
                      <span className="wish-ed">{r.edition}{r.group ? ` · ${r.group}` : ''}</span>
                      <span className="wish-cost">
                        {r.craft !== null && r.issued
                          ? (r.canCraft ? <>Craft for <b>{num(r.craft)}</b> shards: you can craft it now.</> : <>Craft for <b>{num(r.craft)}</b> shards</>)
                          : 'Comes from packs'}
                      </span>
                      {r.canCraft ? <Link className="btn-primary sm wish-go" href={kcPath.card(r.num)}><Ico name="craft" />Craft it</Link> : null}
                    </div>
                    <button type="button" className="want wish-off" aria-pressed="true" aria-busy={busy === r.n} aria-label={`Remove ${r.name}, ${r.edition} from your wishlist`} onClick={() => void remove(r.n)}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#bvc-i-heart" /></svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : status === 'loading' ? <p className="emptyline" aria-busy="true">Loading your wishlist.</p> : null}
      <footer className="foot"><Link href={kcPath.help}>How it works</Link><span>Crafting uses free shards. Kept shards only open packs.</span></footer>
    </div>
  );
}

