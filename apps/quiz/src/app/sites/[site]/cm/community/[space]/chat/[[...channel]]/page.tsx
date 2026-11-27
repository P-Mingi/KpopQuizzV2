// Run O1 twin (rule 18) of apps/quiz/src/app/(site)/community/[space]/chat/[[...channel]]/page.tsx, rows 23e, H-19: the same page on OtakuQuiz and on the hub.
import { notFound } from 'next/navigation';

import { ChatPage, chatMetadata } from '@/components/community/cm/pages/chat-page';
import { SITE_ID } from '@/lib/site/registry';

import type { Metadata } from 'next';

// One file for both builds. The hub has only the Bunnyverse Lounge (`/community/lounge/chat/{room}`); OtakuQuiz has its spaces. Members only, noindex, nofollow.
type Props = { params: Promise<{ space: string; channel?: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { space } = await params;
  if (SITE_ID === 'hub' && space !== 'lounge') notFound();
  if (SITE_ID !== 'hub' && SITE_ID !== 'anime') notFound();
  return chatMetadata(SITE_ID, space);
}

export default async function Page({ params }: Props): Promise<React.ReactElement> {
  const { space, channel } = await params;
  if ((SITE_ID === 'hub' && space !== 'lounge') || (SITE_ID !== 'hub' && SITE_ID !== 'anime')) notFound();
  return ChatPage({ site: SITE_ID, slug: space, channel: channel?.[0] ?? 'general' });
}
