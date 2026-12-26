'use client';

// KpopCards: the mount point of the opening (agent C's PackOpening) on the /kpopcards/open/... pages. It draws the pack(s) through the contract (one pack, five,
// the pack of the day, a pack bought with shards, or the guest's demo pack), applies the result to the wallet, and renders the opening full
// screen. On close it goes back to the lobby (or opens the next pack). Nothing here decides a result: the five cards come from the server.
// The `ovopen` class on <html> (the pages behind the opening are hidden) is PackOpening's own (agent C).
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { analytics } from '@/lib/analytics';
import { kcPath } from '@/lib/cards/kc-paths';
import { nextSpec, runKey } from '@/lib/cards/kc-open';
import { isApiError as isKcError } from '@/lib/kpopcards/contract';
import { newKey } from '@/lib/kpopcards/registry';
import { openingInput } from '@/lib/cards/opening-input';
import { packLook } from '@/lib/cards/kc-themes';
import { paletteFor } from '@/lib/cards/ui-palette';
import { isError } from '@/lib/cards/ui-api';

import { useCards } from './cards-provider';
import { markDemoUsed, demoUsed } from './demo-store';
import { useOpening4 } from './opening4-ctx';
import { PackOpeningV7 } from './v7-opening';
import type { OpeningCardV7 } from './v7-opening';
import type { OpeningSource } from './opening-types';

import type { ThemeId } from '@/lib/kpopcards/contract';
import type { OpenSpec } from '@/lib/cards/kc-open';
import type { OpeningInput } from '@/lib/cards/opening-input';
import type { OpenedCard } from '@/lib/cards/types';

const ERRORS: Record<string, string> = {
  empty: 'No pack left. The next one comes soon.', bonus: 'No bonus pack is waiting right now.', shards: 'You need 50 shards for a pack.', forbidden: 'This account cannot open packs. Contact us from the Help page.', limit: 'That pack was already opened today.',
  network: 'The connection dropped. Try again.', failed: 'Something went wrong. Try again.',
};

interface Dealt { cards: OpenedCard[]; source: OpeningSource; demo: boolean; extra: Partial<Pick<OpeningInput, 'golden' | 'goldenPacks' | 'finished' | 'headline' | 'copiesShards' | 'kept' | 'bonusLeft'>> }

// CARDS-V4: the v4 opening and its stylesheet are fetched only when NET_CARDS_OPENING4 is on and a pack is dealt (flag off: never requested).
const PackOpeningV4 = dynamic(() => import('./o4-opening').then((m) => m.PackOpeningV4), { ssr: false });

export function OpeningMount({ spec: pageSpec }: { spec: OpenSpec }): React.ReactElement | null {
  const c = useCards();
  const opening4 = useOpening4();
  const { status, api, kc, catalog, toast } = c;
  const router = useRouter();
  const signIn = useSignIn();
  const [dealt, setDealt] = useState<Dealt | null>(null);
  const started = useRef<string | null>(null);
  // The opening runs on its own spec and round, not on the address alone: "Open another" from /open/all goes to the SAME address, which would change nothing.
  const [run, setRun] = useState<{ spec: OpenSpec; round: number; page: string }>({ spec: pageSpec, round: 0, page: JSON.stringify(pageSpec) });
  const pageKey = JSON.stringify(pageSpec);
  if (run.page !== pageKey) setRun(JSON.stringify(run.spec) === pageKey ? { ...run, page: pageKey } : { spec: pageSpec, round: run.round + 1, page: pageKey });
  const spec = run.spec;
  const key = runKey(run.spec, run.round);
  const w = c.lobby;

  useEffect(() => {
    if (status === 'loading' || !api || !kc) return;
    if (started.current === key) return;
    started.current = key;
    const back = (msg?: string): void => { if (msg) toast(msg); router.replace(kcPath.lobby); };
    void (async () => {
      if (spec.kind === 'demo') {
        if (status !== 'guest') { back(); return; }
        if (demoUsed()) { back('You already opened your demo pack on this device. Sign in to open real packs.'); return; }
        const r = await api.demoDraw();
        if (isError(r)) { back(ERRORS[r.error] ?? ERRORS.failed); return; }
        markDemoUsed(r.token);
        setDealt({ cards: r.cards, source: 'stock', demo: true, extra: {} });
        return;
      }
      if (status === 'guest') { signIn({ title: 'Sign in to open packs', sub: 'Your collection lives with your account.' }); back(); return; }
      if (status !== 'ready') { back(ERRORS.failed); return; }
      const r = await kc.open({
        key: newKey(),
        source: spec.kind === 'daily' ? 'daily' : spec.kind === 'bonus' ? 'bonus' : spec.kind === 'group' ? 'focus' : spec.from === 'shards' ? 'shards' : 'stock',
        ...(spec.kind === 'theme' ? { theme: spec.theme as ThemeId, packs: spec.packs } : { packs: 1 as const }),
      });
      if (isKcError(r)) {
        if (r.error === 'unauthorized') { signIn({ title: 'Sign in to open packs', sub: 'Your collection lives with your account.' }); back(); return; }
        back(ERRORS[r.error] ?? ERRORS.failed);
        return;
      }
      analytics.gameStart({ site: 'hub', game: 'cards', mode: 'classic', kind: 'cards_standard' });
      const last = r.packs[r.packs.length - 1]!;
      c.applyResult({ pack: { id: last.id, cards: last.cards.map((x) => ({ n: x.n, isNew: x.isNew, completesPair: x.completesPair, ...(x.pano ? { pano: x.pano.p } : {}) })), newCount: last.newCount, packNo: last.packNo }, state: r.state });
      const inp = openingInput(r);
      const cards = inp.cards as unknown as OpenedCard[];
      // The source names the pack in the opening's step line (the prototype's #ov-step: "Pack of the day", "Pack bought with shards").
      const source: OpeningSource = spec.kind === 'daily' ? 'daily' : spec.kind === 'bonus' ? 'bonus' : spec.kind === 'theme' && spec.from === 'shards' ? 'shards' : 'stock';
      setDealt({ cards, source, demo: false, extra: { golden: inp.golden, goldenPacks: inp.goldenPacks, finished: inp.finished, headline: inp.headline, copiesShards: inp.copiesShards, ...(inp.kept ? { kept: true } : {}), ...(inp.bonusLeft ? { bonusLeft: inp.bonusLeft } : {}) } });
      return;

    })();
  }, [status, api, kc, key, spec, router, signIn, toast, c]);

  const look = useMemo(() => {
    const golden = dealt ? dealt.extra.golden === true : w?.golden.next === true;
    if (spec.kind === 'daily') return packLook({ daily: w ? (() => { const p = paletteFor(`group:${w.daily.group.name}`); return { name: w.daily.group.name, a: p.a, c: p.c }; })() : null, golden });
    return packLook({ theme: spec.kind === 'theme' ? spec.theme : 'all', golden });
  }, [spec, w, dealt]);

  if (!dealt) return <div className="wrap page" aria-busy="true"><p className="lede" role="status">Getting your pack.</p></div>;
  // `look` and `packs` are the opening's extra props (see scratchpad B-mounts.md); the existing ones are cards, source, onClose and demo.
  const faRate = catalog.cards.find((x) => x.rate)?.rate;
  const extra = { look, packs: spec.kind === 'theme' ? spec.packs : 1, ...dealt.extra, fullArtOdds: faRate ? Number.parseFloat(faRate) : null };
  // The opening sits in the `.bvc` root, OUTSIDE `.kc-main`: while it is open the page area is hidden (visibility), so inside it nothing would show.
  // CARDS-DESIGN-2: the new opening is THE opening, whatever NET_CARDS_V7_OPENING says (the flag keeps only its other meaning: the automatic shards).
  const Opening = PackOpeningV7;
  // CARDS-V4: with NET_CARDS_OPENING4 on, one pack opens in the v4 opening (o4-opening.tsx); Open 5 keeps the opening above. Off: the line of before.
  const Shown = opening4 && extra.packs === 1 ? PackOpeningV4 : Opening;
  return createPortal(
    <Shown
      cards={dealt.cards as OpeningCardV7[]} source={dealt.source} {...extra}
      onClose={(then) => {
        if (then === 'stock' || then === 'stock5') {
          // Draw the next pack now (new round, the old cards dropped) and keep the address in step with it.
          const next = nextSpec(spec, then);
          setDealt(null);
          setRun((r) => ({ spec: next, round: r.round + 1, page: r.page }));
          router.replace(next.kind === 'theme' ? kcPath.open(next.theme as ThemeId, next.packs) : kcPath.open('all'));
        } else router.push(kcPath.lobby);
      }}
      {...(dealt.demo ? { demo: { onSignIn: () => { router.push(kcPath.lobby); signIn({ title: 'Sign in to keep your cards', sub: 'Your demo pack is added to your binder.' }); } } } : {})}
    />,
    document.querySelector('.bvc') ?? document.body,
  );
}
