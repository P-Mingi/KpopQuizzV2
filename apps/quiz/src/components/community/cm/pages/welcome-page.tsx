// COMMUNITY-1, lane C (CMC). /community/welcome?next=/community/stray-kids&join=12 : the onboarding (S13 to S16), once per person, on all three
// sites (noindex, nofollow). `next` is validated: only a path under /community, never another host (an open redirect would be a gift).

import { UxPage } from '@/components/ux-v1/page';
import { readSpaces } from '@/lib/community/server/reads';
import { spaceLabel } from '@/lib/community/space-label';
import { SITE } from '@/lib/site/registry';

import { OnboardingFlow } from '../onboarding/onboarding-flow';
import { copyFor } from '../copy';
import { CmViewerProvider } from '../viewer';

import type { Suggestion } from '../onboarding/onboarding-flow';
import type { SearchParams } from './space-page';
import type { SiteId } from '@/lib/site/types';

/** `/community/...` only: no scheme, no host, no backslash, no dot segment, no protocol-relative path. */
export function safeNext(v: string | null | undefined): string {
  if (!v || v.length > 200 || !v.startsWith('/community') || v.startsWith('//') || /[\\\u0000-\u001f]/.test(v) || v.includes('..') || v.includes('://')) return '/community';
  return v;
}

export async function WelcomePage({ site, searchParams }: { site: SiteId; searchParams: SearchParams }): Promise<React.ReactElement> {
  const one = (k: string): string | null => { const v = searchParams[k]; const s = Array.isArray(v) ? v[0] : v; return typeof s === 'string' ? s : null; };
  const next = safeNext(one('next'));
  const joinId = /^\d{1,12}$/.test(one('join') ?? '') ? Number(one('join')) : null;
  const spaces = ((await readSpaces(site)) ?? []).filter((s) => s.status === 'open');
  const joining = joinId ? spaces.find((s) => s.id === joinId) ?? null : null;
  const suggestions: Suggestion[] = spaces.slice(0, 4).map((s) => ({ id: s.id, slug: s.slug, name: spaceLabel(s), kind: s.kind, why: s.kind === 'lounge' ? `The room for every ${copyFor(site).fanNoun}` : `Because you play ${s.name} quizzes:` }));
  return (
    <UxPage width="text" className="cm-page">
      <CmViewerProvider>
        <OnboardingFlow siteName={SITE.brand.name} next={next} joinSpaceId={joining?.id ?? null} joinSpaceName={joining ? spaceLabel(joining) : null} suggestions={suggestions} changed={[]} />
      </CmViewerProvider>
    </UxPage>
  );
}
