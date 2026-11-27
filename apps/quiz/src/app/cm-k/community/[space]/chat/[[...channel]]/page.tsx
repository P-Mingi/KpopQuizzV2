import { ChatPage, chatMetadata } from '@/components/community/cm/pages/chat-page';

import type { Metadata } from 'next';

// /community/{space}/chat and /community/{space}/chat/{room} (members only, noindex, nofollow). Lane B's chat, wired by lane C (request R6).
// A static `chat` folder wins over [[...rest]], so the space dispatcher never sees it.
type Props = { params: Promise<{ space: string; channel?: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return chatMetadata('kpop', (await params).space);
}

export default async function Page({ params }: Props): Promise<React.ReactElement> {
  const { space, channel } = await params;
  return ChatPage({ site: 'kpop', slug: space, channel: channel?.[0] ?? 'general' });
}
