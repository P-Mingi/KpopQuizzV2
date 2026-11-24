// bunnyverse.org/community/lounge/**: the Bunnyverse Lounge, same sub-paths as any space (built in this lot, status planned until fans ask).
import { notFound } from 'next/navigation';

import { SpacePage, spaceMetadata } from '@/components/community/cm/pages/space-page';
import { communityOn } from '@/lib/community/flags';

import type { Metadata } from 'next';

export const revalidate = 30;

type Props = { params: Promise<{ rest?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  if (!communityOn()) notFound();
  return spaceMetadata({ site: 'hub', slug: 'lounge', rest: (await params).rest ?? [], searchParams: await searchParams });
}

export default async function Page({ params, searchParams }: Props): Promise<React.ReactElement> {
  if (!communityOn()) notFound();
  return SpacePage({ site: 'hub', slug: 'lounge', rest: (await params).rest ?? [], searchParams: await searchParams });
}
