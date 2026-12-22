// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/two-step/page.tsx, rows 23g, H-21: the same page on OtakuQuiz and on the hub.
import { notFound } from 'next/navigation';

import { TwoStep } from '@/components/community/cm/people/two-step';
import { UxPage } from '@/components/ux-v1/page';
import { communityOn } from '@/lib/community/flags';
import { SITE_ID } from '@/lib/site/registry';

import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Two-step sign-in', robots: { index: false, follow: false } };

export default function Page(): React.ReactElement {
  if (!communityOn() || (SITE_ID !== 'anime' && SITE_ID !== 'hub')) notFound();
  return <UxPage width="text" className="cm-page"><TwoStep next="/community" /></UxPage>;
}
