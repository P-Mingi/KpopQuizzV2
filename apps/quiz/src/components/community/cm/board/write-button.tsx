'use client';

// COMMUNITY-1, lane C (CMC). "Write a post" of the board (S05): a signed-in fan goes to the write page; a guest gets the sign-in sheet
// ("Sign in to write in STAY space", "Reading stays open to everyone.") that returns to the write page. Until the viewer is known it is the plain link.

import { UxButton } from '@/components/ux-v1/button';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { appHref } from '@/lib/community/client';

import { useCmViewer } from '../viewer';

export function WriteButton({ spaceSlug, spaceName, tone = 'primary' }: { spaceSlug: string; spaceName: string; tone?: 'primary' | 'ghost' }): React.ReactElement {
  const viewer = useCmViewer();
  const signIn = useSignIn();
  const path = `/community/${spaceSlug}/write`;
  return (
    <UxButton
      href={path}
      variant={tone}
      size="sm"
      icon="pen"
      onClick={viewer.status === 'guest' ? (e: React.MouseEvent) => { e.preventDefault(); signIn({ title: `Sign in to write in ${spaceName}`, sub: 'Reading stays open to everyone.', returnTo: appHref(path) }); } : undefined}
    >Write a post</UxButton>
  );
}
