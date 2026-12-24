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
import { staffMenuItems } from '@/lib/community/action-sheet';
import { spaceLabel } from '@/lib/community/space-label';

import { ModActionHost } from '../mod/action-sheet';
import { useCmViewer } from '../viewer';

import type { ActionId, SheetContext } from '@/lib/community/action-sheet';
import type { CmSpaceView } from '@/lib/community/contract.types';
import type { StaffRole } from '@/lib/community/permissions';

interface Props {
  postId: number; authorId: string | null; spaceId: number; spaceSlug: string; held: boolean; url: string; pinned?: boolean; locked?: boolean; featured?: boolean; authorHandle?: string | null;
  space?: Pick<CmSpaceView, 'site_id' | 'name' | 'fandom_name' | 'kind' | 'rules_extra'>; moveTargets?: ReadonlyArray<{ id: number; name: string }>;
}

/** The staff menu of a post, exactly the six items of board S09 crop 9, in its order. Warn, Mute and Ban belong to the fan's sheet, not to the post menu. */
export const POST_STAFF_ORDER = ['hide', 'lock', 'pin', 'feature', 'move', 'spoiler'] as const;
/** The board's wording of the staff items (S09 crop 9). */
const STAFF_LABEL: Record<(typeof POST_STAFF_ORDER)[number], string> = { hide: 'Hide', lock: 'Lock comments', pin: 'Pin', feature: 'Feature', move: 'Move to another space', spoiler: 'Mark spoiler' };

/** The address that is shared: always absolute, whatever the page it is shared from. */
export const shareUrl = (url: string, base: string): string => new URL(url, base).href;

export function ShareButton({ url, title }: { url: string; title: string }): React.ReactElement {
  const toast = useUxToast();
  async function share(): Promise<void> {
    try {
      const abs = shareUrl(url, window.location.href);
      if (typeof navigator.share === 'function') { await navigator.share({ title, url: abs }); return; }
      await navigator.clipboard.writeText(abs);
      toast('Link copied');
    } catch { /* cancelled */ }
  }
  return <UxButton variant="quiet" size="sm" icon="share" onClick={() => void share()}>Share</UxButton>;
}

export function PostMenu({ postId, authorId, spaceId, spaceSlug, held, pinned = false, locked = false, featured = false, authorHandle = null, space, moveTargets }: Props): React.ReactElement | null {
  const me = useUxMe();
  const v = useCmViewer();
  const router = useRouter();
  const toast = useUxToast();
  const [confirm, setConfirm] = useState(false);
  const [sheet, setSheet] = useState<ActionId[] | null>(null);
  const mine = Boolean(me?.id && authorId && me.id === authorId);
  const role = v.status === 'in' ? v.me.spaces.find((s) => s.space_id === spaceId)?.role : null;
  const staff = role === 'moderator' || role === 'space_admin' || (v.status === 'in' && v.me.is_staff);
  if (!mine && !staff) return null;
  const mineSpace = v.status === 'in' ? v.me.spaces.find((s) => s.space_id === spaceId) : undefined;
  const staffRole: StaffRole | null = v.status !== 'in' ? null : v.me.staff_role ?? (mineSpace?.role === 'space_admin' ? 'space_admin' : mineSpace?.role === 'moderator' ? (mineSpace.probation ? 'probation' : 'moderator') : null);
  const items = staffRole ? staffMenuItems(staffRole, 'post') : [];
  const itemOf = (id: string): (typeof items)[number] | undefined => items.find((i) => i.id === id);
  const ctx: SheetContext | null = staffRole && space ? { role: staffRole, spaceRules: space.rules_extra, now: new Date(), target: { type: 'post', id: String(postId), spaceId, site: space.site_id, spaceName: spaceLabel(space), spaceSlug, channel: null, authorHandle, noun: 'post', excerpt: null, reasons: [], reportCount: 0, reportId: null, status: held ? 'held' : 'visible' } as SheetContext['target'] } : null;

  async function feature(): Promise<void> {
    const r = await call('POST', '/api/community/mod/actions', { space: spaceId, target_type: 'post', target_id: String(postId), actions: [{ action: featured ? 'unfeature' : 'feature' }] });
    if (r.ok) { toast(featured ? 'Post unfeatured' : 'Post featured'); router.refresh(); } else toast(r.error.error === 'aal2_required' ? 'Turn on your second step to feature posts.' : errorText(r.error));
  }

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
            {staff ? POST_STAFF_ORDER.map((id) => {
              const i = itemOf(id);
              const label = id === 'lock' && locked ? 'Unlock comments' : id === 'pin' && pinned ? 'Unpin' : id === 'feature' && featured ? 'Unfeature' : STAFF_LABEL[id];
              const off = id === 'pin' || id === 'feature' ? held || Boolean(i?.disabled) : !i || i.disabled || !ctx;
              const run = (): void => {
                close();
                if (id === 'pin') void pin();
                else if (id === 'feature') void feature();
                else if (i) setSheet(id === 'lock' && locked ? ['unlock'] : i.picks);
              };
              return <button key={id} role="menuitem" type="button" className="ux-btn ux-btn-quiet ux-btn-sm" disabled={off} {...(i?.why ? { title: i.why } : {})} onClick={run}>{label}</button>;
            }) : null}
          </div>
        )}
      </UxPopover>
      <ConfirmSheet open={confirm} title="Delete this post?" body={held ? 'It is waiting for a moderator. Deleting it removes it.' : 'The post is removed. Its comments stay readable as a tombstone.'} confirmLabel="Delete" cancelLabel="Keep it" onConfirm={() => void del()} onCancel={() => setConfirm(false)} />
      {ctx && sheet ? <ModActionHost ctx={ctx} open variant="sheet" initialPicks={sheet} {...(moveTargets ? { moveTargets } : {})} onClose={() => { setSheet(null); router.refresh(); }} /> : null}
    </>
  );
}
