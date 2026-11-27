'use client';

// COMMUNITY-1, lane C (CMC). Every Write entry of the board and the overview (S05, S04, S34): a signed-in fan goes to the write page; a guest gets the sign-in sheet
// ("Sign in to write in STAY space", "Reading stays open to everyone.") that returns to the write page, never the write page itself. Until the viewer is known
// it is the plain link. `chip` is the empty-board prompt chip, `prompt` its text for the editor.

import Link from 'next/link';

import { UxButton } from '@/components/ux-v1/button';
import { useSignIn } from '@/components/ux-v1/sign-in-sheet';
import { appHref } from '@/lib/community/client';

import { useCmViewer } from '../viewer';

interface Props { spaceSlug: string; spaceName: string; tone?: 'primary' | 'ghost'; size?: 'sm' | 'md'; label?: string; prompt?: string; chip?: boolean }

export function WriteButton({ spaceSlug, spaceName, tone = 'primary', size = 'sm', label = 'Write a post', prompt, chip = false }: Props): React.ReactElement {
  const viewer = useCmViewer();
  const signIn = useSignIn();
  const path = `/community/${spaceSlug}/write${prompt ? `?prompt=${encodeURIComponent(prompt)}` : ''}`;
  const onClick = viewer.status === 'guest' ? (e: React.MouseEvent) => { e.preventDefault(); signIn({ title: `Sign in to write in ${spaceName}`, sub: 'Reading stays open to everyone.', returnTo: appHref(path) }); } : undefined;
  if (chip) return <Link className="ux-chip" href={path} {...(onClick ? { onClick } : {})}>{label}</Link>;
  return <UxButton href={path} variant={tone} size={size} icon="pen" onClick={onClick}>{label}</UxButton>;
}
