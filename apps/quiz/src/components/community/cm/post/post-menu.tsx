'use client';

// COMMUNITY-1, lane C (CMC). The "More" menu of a post (board S09 state 9): the author Edits and Deletes; staff of the space open the
// mod tools (lane D's console) to Hide, Lock, Pin, Feature, Move or Mark spoiler. Share copies the link. Report is on every post.

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { ConfirmSheet } from '@/components/ux-v1/confirm-sheet';
import { UxPopover } from '@/components/ux-v1/popover';
import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { useUxToast } from '@/components/ux-v1/toast';
import { call, errorText } from '@/lib/community/client';

import { useCmViewer } from '../viewer';

interface Props { postId: number; authorId: string | null; spaceId: number; spaceSlug: string; held: boolean; url: string; pinned?: boolean }

export function ShareButton({ url, title }: { url: string; title: string }): React.ReactElement {
  const toast = useUxToast();
  async function share(): Promise<void> {
    try {
      if (typeof navigator.share === 'function') { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    } catch { /* cancelled */ }
  }
  return <UxButton variant="quiet" size="sm" icon="share" onClick={() => void share()}>Share</UxButton>;
}

export function PostMenu({ postId, authorId, spaceId, spaceSlug, held, pinned = false }: Props): React.ReactElement | null {
  const me = useUxMe();
  const v = useCmViewer();
  const router = useRouter();
  const toast = useUxToast();
  const [confirm, setConfirm] = useState(false);
  const mine = Boolean(me?.id && authorId && me.id === authorId);
  const role = v.status === 'in' ? v.me.spaces.find((s) => s.space_id === spaceId)?.role : null;
  const staff = role === 'moderator' || role === 'space_admin' || (v.status === 'in' && v.me.is_staff);
  if (!mine && !staff) return null;

  async function pin(): Promise<void> {
    const r = await call('POST', `/api/community/posts/${postId}/pin`, { on: !pinned });
    if (r.ok) { toast(pinned ? 'Post unpinned' : 'Post pinned'); router.refresh(); } else toast(r.error.error === 'aal2_required' ? 'Turn on your second step to pin posts.' : errorText(r.error));
  }

  async function del(): Promise<void> {
    const r = await call('DELETE', `/api/community/posts/${postId}`);
    setConfirm(false);
    if (r.ok) { toast('Post deleted'); router.push(`/community/${spaceSlug}/posts`); router.refresh(); } else toast(errorText(r.error));
  }

  return (
    <>
      <UxPopover label="More" menu wrap trigger={(p) => <UxButton variant="quiet" size="sm" icon="dots" aria-label="More" {...p} />}>
        {(close) => (
          <div className="cm-profile" role="menu">
            {mine ? <Link role="menuitem" className="ux-btn ux-btn-quiet ux-btn-sm" href={`/community/${spaceSlug}/write?edit=${postId}`} onClick={close}>Edit</Link> : null}
            {mine ? <button role="menuitem" type="button" className="ux-btn ux-btn-quiet ux-btn-sm" onClick={() => { close(); setConfirm(true); }}>Delete</button> : null}
            {staff && !held ? <button role="menuitem" type="button" className="ux-btn ux-btn-quiet ux-btn-sm" onClick={() => { close(); void pin(); }}>{pinned ? 'Unpin' : 'Pin'}</button> : null}
            {staff ? <Link role="menuitem" className="ux-btn ux-btn-quiet ux-btn-sm" href={`/community/${spaceSlug}/mod?target=post:${postId}`} onClick={close}>Mod tools</Link> : null}
          </div>
        )}
      </UxPopover>
      <ConfirmSheet open={confirm} title="Delete this post?" body={held ? 'It is waiting for a moderator. Deleting it removes it.' : 'The post is removed. Its comments stay readable as a tombstone.'} confirmLabel="Delete" cancelLabel="Keep it" onConfirm={() => void del()} onCancel={() => setConfirm(false)} />
    </>
  );
}
