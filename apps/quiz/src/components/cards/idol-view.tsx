'use client';

// KpopCards (lot 5, opened to everyone in CARDS-WEEK1): the idol page. The facts and the way to the idol's and the group's quizzes on kpopquiz.org are open to every
// visitor, signed in or not. The pictures are not: an edition shows its card only to the player who owns it, the others are silhouettes (no card art of an idol the
// player does not own). An idol locked for age is not in the catalog, so it stays entirely locked ("Idol not found").
import Link from 'next/link';

import { findIdol, idolQuizLinks } from '@/lib/cards/kc-idol';
import { isApiError } from '@/lib/kpopcards/contract';
import { useEffect, useState } from 'react';

import type { IdolPage } from '@/lib/kpopcards/contract';
import { kcPath } from '@/lib/cards/kc-paths';
import { sectionSlug } from '@/lib/cards/ui-model';
import { RARITIES, RARITY_LABEL } from '@/lib/cards/rules';

import { CardFront, Gem, LOCK_ICON } from './card-art';
import { EditionLadder } from './edition-ladder';
import { useCards } from './cards-provider';
import { useUpgrade } from './use-upgrade';

import '@/styles/cards/cards-collector.css';

export function IdolView({ slug }: { slug: string }): React.ReactElement {
  const { catalog, owned, status, kc } = useCards();
  // NET_CARDS_COLLECTOR (C2#10): one rule for a missing card, on every screen: its art dimmed with "Missing". The page no longer hides the pictures of issued editions.
  const col = useUpgrade().collector;
  const info = findIdol(catalog, slug, (n) => owned.has(n));
  const [page, setPage] = useState<IdolPage | null>(null);
  useEffect(() => { if (kc) void kc.idol(slug).then((r) => setPage(isApiError(r) ? null : r)); }, [kc, slug]);
  if (!info) {
    return <div className="wrap page"><h1 className="h1">Idol not found</h1><p className="page-note">No idol of this name is in the game. <Link href={kcPath.collection}>Back to the collection</Link></p></div>;
  }
  const open = page ? page.unlocked : info.cards.some((c) => owned.has(c.n));
  const { links: quizzes, cta } = idolQuizLinks(catalog, info);
  const have = info.cards.filter((c) => owned.has(c.n)).length;
  return (
    <div className={`wrap page${col ? ' kcu-col' : ''}`}>
      <p><Link className="back-link" href={info.group ? kcPath.group(sectionSlug(info.group)) : kcPath.collection}><span aria-hidden="true">&larr;</span> {info.group ?? 'Collection'}</Link></p>
      <h1 className="h1" id="t-idol">{info.name}</h1>
      <p className="lede">{info.group ?? 'Soloist'}{info.debutYear ? ` · debut ${info.debutYear}` : ''}</p>
      <div className="tags"><span className="tag num">{open ? `${have} of ${info.cards.length} cards` : `${info.cards.length} cards`}</span>{quizzes.map((q) => <a key={q.url} className="btn-outline sm" href={q.url} target="_blank" rel="noopener">{q.title}</a>)}</div>
      <p><a className="btn-primary idol-quiz" id="idol-quiz" href={cta.url} target="_blank" rel="noopener">{cta.text}</a></p>
      {!open && (!col || status === 'guest') ? <p className="page-note" role="status" id="idol-locked">{status === 'guest' ? 'Sign in and open a pack to see the cards of ' : 'Own a card of '}{info.name}{status === 'guest' ? '.' : ' to see its pictures.'}</p> : null}
      <h2 className="ladder-h" style={{ marginTop: 22 }}>All editions of {info.name}</h2>
      {col ? <EditionLadder theme="light" owned={RARITIES.filter((r) => info.editions[r] && owned.has(info.editions[r]!.n))} exists={RARITIES.filter((r) => !!info.editions[r])} className="idol-ladder" /> : null}
      <div className="ladder" id="ladder">
        {RARITIES.map((r) => {
          const c = info.editions[r];
          const rn = RARITY_LABEL[r];
          if (!c) return <span key={r} className="rung locked"><span className="lk">{LOCK_ICON}</span><span className="rn"><Gem r={r} className={`gem gc-${r}`} />{rn}</span><span className="st">Not issued</span></span>;
          const mine = owned.get(c.n);
          if (col && !mine) return <Link key={r} className="rung missing" href={kcPath.card(c.num)} aria-label={`${rn}, missing`}><span className="mini"><CardFront card={c} missing /></span><span className="rn"><Gem r={r} className={`gem gc-${r}`} />{rn}</span><span className="st">Missing</span></Link>;
          return mine && (open || col) ? (
            <Link key={r} className="rung owned" href={kcPath.card(c.num)} aria-label={`${rn}, you have ${mine.copies}`}><span className="mini"><CardFront card={c} /></span><span className="rn"><Gem r={r} className={`gem gc-${r}`} />{rn}</span><span className="st">{'×'}{mine.copies}</span></Link>
          ) : (
            <span key={r} className="rung missing"><span className="lk">{LOCK_ICON}</span><span className="rn"><Gem r={r} className={`gem gc-${r}`} />{rn}</span><span className="st">Missing</span></span>
          );
        })}
      </div>
      <footer className="foot"><Link href={kcPath.report}>Report a photo</Link><span>Every photo is free to reuse, credited on the card.</span></footer>
    </div>
  );
}
