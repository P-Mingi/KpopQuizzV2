'use client';

// KpopCards UX-1 Q4 (prototype B, "Q4. Lobby invité, un seul bouton"): the lobby of a signed-out visitor is one card with one button, in place of the
// banner, the stack row and the open row. A new visitor gets the pack (it opens the free pack too, with the same name) and "Open my free pack". Once this
// device opened its demo pack, the card says so: the pack still waits for an account while its token is here ("Your demo pack is waiting.", its five cards
// in small), else the visitor is sent to sign in. With no demo on the server, the card offers the sign-in only. The state is read from this device before
// the first paint of the card (it mounts once the server answered "guest"), so the card never changes under the visitor's eyes.
import { useLayoutEffect, useState, useSyncExternalStore } from 'react';

import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { PACK_SIZE } from '@/lib/cards/rules';

import { CardFront } from './card-art';
import { useCards } from './cards-provider';
import { demoUsed, pendingDemoCards } from './demo-store';
import { useOpenDemo } from './open-demo';
import { Pack3D } from './pack-3d';

import type { SlimCard } from '@/lib/cards/ui-types';

import type { PackInks } from './design2-contract';

/** The card lays out in a row from this width (prototype B, "Après, ordinateur 1440 px"): the pack on the left, the text and the button on the right. */
const WIDE = '(min-width: 761px)';
const subscribeWide = (cb: () => void): (() => void) => { const mq = window.matchMedia(WIDE); mq.addEventListener('change', cb); return () => mq.removeEventListener('change', cb); };
const useWide = (): boolean => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => false);

/** The pack of the card: 90 px wide on a phone (116 px with its glow in the prototype), 116 px in the row (150 px with its glow). */
function GuestPack({ inks, label, onOpen }: { inks: PackInks; label: string; onOpen: () => void }): React.ReactElement {
  const wide = useWide();
  return (
    <div
      className="g-pack" id="pack" role="button" tabIndex={0} aria-label={label} onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
    >
      <span className="g-pk"><Pack3D kind="regular" w={wide ? 116 : 90} theme={inks} lot="A" floor /><span className="kph-tag">Next</span></span>
    </div>
  );
}

/** What this device knows of its demo pack: not opened yet, or opened (with the five card numbers while its token waits here, else null). */
export type GuestDemo = { used: false } | { used: true; cards: readonly number[] | null };

/** `className`: UX-1 T4, "kc-ld-out" while the lobby does not know yet whether the visitor is signed in (the CSS hides the card when the head hint says so). */
export function GuestCard({ inks, className }: { inks: PackInks; className?: string | undefined }): React.ReactElement {
  const { demo, byN } = useCards();
  const signIn = useSignIn();
  const open = useOpenDemo();
  const [d, setD] = useState<GuestDemo>({ used: false });
  useLayoutEffect(() => { if (demoUsed()) setD({ used: true, cards: pendingDemoCards() }); }, []);
  return <GuestCardView demo={demo} state={d} inks={inks} byN={byN} className={className} onOpen={open} onSignIn={() => signIn({ title: 'Sign in to open packs', sub: 'Your collection lives with your account.' })} />;
}

/** The card itself, for one state (pure: guest-card.test.ts renders every state). */
export function GuestCardView({ demo, state: d, inks, byN, className, onOpen, onSignIn }: { demo: boolean; state: GuestDemo; inks: PackInks; byN: ReadonlyMap<number, SlimCard>; className?: string | undefined; onOpen: () => void; onSignIn: () => void }): React.ReactElement {
  const extra = className ? ` ${className}` : '';
  if (!demo) {
    // No demo on this server (no signing secret): the card is the sign-in, with the pack it leads to.
    return (
      <section className={`gcard${extra}`} id="guest" aria-labelledby="guest-t">
        <GuestPack inks={inks} label="Sign in to open packs" onOpen={onSignIn} />
        <div className="g-body">
          <h3 id="guest-t">Sign in to open packs</h3>
          <p>Your collection lives with your account.</p>
          <button type="button" className="btn-primary xl" id="guest-in" onClick={onSignIn}>Sign in</button>
        </div>
      </section>
    );
  }
  if (d.used) {
    const cards = d.cards?.map((n) => byN.get(n)).filter((c): c is SlimCard => !!c) ?? [];
    const waiting = d.cards !== null;
    return (
      <section className={`gcard used${extra}`} id="guest" aria-labelledby="guest-t">
        <div className="backs" aria-hidden="true">
          {cards.length === PACK_SIZE ? cards.map((c) => <i key={c.n} className="mini"><CardFront card={c} /></i>) : Array.from({ length: PACK_SIZE }, (_, i) => <i key={i} />)}
        </div>
        <div className="g-body">
          <h3 id="guest-t">{waiting ? 'Your demo pack is waiting.' : 'You opened your demo pack on this device.'}</h3>
          <p>{waiting ? 'Sign in to keep its 5 cards.' : 'Sign in to open real packs.'}</p>
          <button type="button" className="btn-primary xl" id="guest-in" onClick={onSignIn}>{waiting ? 'Sign in to keep my cards' : 'Sign in'}</button>
        </div>
      </section>
    );
  }
  return (
    <section className={`gcard${extra}`} id="guest" aria-labelledby="guest-t">
      <GuestPack inks={inks} label="Open my free pack" onOpen={onOpen} />
      <div className="g-body">
        <h3 id="guest-t">Try KpopCards</h3>
        <p>Open 1 free pack now. No account needed.</p>
        <button type="button" className="btn-primary xl" id="guest-demo" onClick={onOpen}>Open my free pack</button>
        {/* UX-1 item 3 (prototype B): the sign-in is a text link under the one button, not a second button. It opens the sign-in sheet. */}
        <p className="g-link">I have an account. <button type="button" className="lnk" id="guest-in" onClick={onSignIn}>Sign in</button></p>
      </div>
    </section>
  );
}
