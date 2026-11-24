import { notFound } from 'next/navigation';

import { TwoStep } from '@/components/community/cm/people/two-step';
import { UxPage } from '@/components/ux-v1/page';
import { communityOn } from '@/lib/community/flags';

import type { Metadata } from 'next';

// /community/two-step: a moderator turns on two-step sign-in (aal2). noindex, nofollow. A 404 with NET_COMMUNITY off.
export const metadata: Metadata = { title: 'Two-step sign-in', robots: { index: false, follow: false } };

export default function Page(): React.ReactElement {
  if (!communityOn()) notFound();
  return <UxPage width="text" className="cm-page"><TwoStep next="/community" /></UxPage>;
}
