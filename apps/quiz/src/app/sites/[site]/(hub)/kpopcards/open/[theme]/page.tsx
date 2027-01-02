// KpopCards: /kpopcards/open/all, /girls, /boys, /solo, /daily, /bonus (the pack a Kpopdle win or the quiz of the day earned) (?packs=5 opens five, ?from=shards pays with 50 shards, ?demo=1 is the guest's demo pack). The page is the
// mount of the opening (components/cards/opening-mount.tsx). Not indexed.
import { notFound } from 'next/navigation';

import { OpeningMount } from '@/components/cards/opening-mount';
import { specOf } from '@/lib/cards/kc-open';
import { upgradeFlags } from '@/lib/cards/upgrade-flags';
import { robotsFor } from '@/lib/site/indexing';
import { siteStaticParams } from '@/lib/site/routing';

import type { Metadata } from 'next';

// The [site] layout no longer closes its children (2027-01-02, no dynamicParams = false). This page's values are finite: OPEN_THEMES is the
// one list, used by generateStaticParams and by the page, which refuses any other theme itself (notFound()) before it reads its spec.
// (A local next start answers a notFound() of this per-request page with a 200 and the not-found text, on origin/main as well: control
// build of 2027-01-02. Production answers 404, as it does today for /kpopcards/open/group with the rhythm flag off.)
export const dynamicParams = true;
/** The themes of /kpopcards/open/<theme>: the build list and the only values the page accepts. */
export const OPEN_THEMES: readonly string[] = ['all', 'girls', 'boys', 'solo', 'daily', 'bonus', 'group'];
// The site param comes from the build (siteStaticParams: none on kpop, so nothing under /sites is generated there; the hub's own on the hub):
// a list without it fails the kpop build ("the param site is missing from the generated route params").
export function generateStaticParams(): { site: string; theme: string }[] {
  return siteStaticParams().flatMap(({ site }) => OPEN_THEMES.map((theme) => ({ site, theme })));
}

export const metadata: Metadata = { title: 'Opening a pack', robots: robotsFor(false) };

interface Props { params: Promise<{ theme: string }>; searchParams: Promise<{ packs?: string | string[]; from?: string | string[]; demo?: string | string[] }> }
const one = (v: string | string[] | undefined): string | null => (typeof v === 'string' ? v : null);

export default async function OpenPage({ params, searchParams }: Props): Promise<React.ReactElement> {
  const [{ theme }, q] = await Promise.all([params, searchParams]);
  if (!OPEN_THEMES.includes(theme)) notFound();
  const spec = specOf({ segments: [theme], packs: one(q.packs), from: one(q.from), demo: one(q.demo), rhythm: upgradeFlags().rhythm });
  if (!spec) notFound();
  return <OpeningMount spec={spec} />;
}
