'use client';

// CM-6: the Message button of a passport and a profile card (condition 3): one button, the same for every member and every viewer, with no
// locked state. It reads nothing about the other member; the conversation it opens asks cm_dm_state, whose answer is the same for everyone.
// Drawn only after mount, for a signed-in viewer with the chat on, so the served HTML of a passport does not change (flags off = site identical).
// It opens the conversation in an overlay: no page of its own.

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { hasAuthCookie } from '@/lib/auth/use-me';
import { communityPublicOn } from '@/lib/community/flags';
import { sharedMe } from '@/lib/community/me-shared';

import { Conversation } from './conversation';
import { useDmLive } from './messages-view';
import { G } from './parts';

import type { CmAuthor } from '@/lib/community/contract.types';

/** Whether this viewer gets Messages at all: signed in, and the server says the chat is on. The same for every member they look at. */
function useDmOn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!communityPublicOn() || !hasAuthCookie()) return;
    let live = true;
    void sharedMe().then((r) => { if (live && r.ok && r.data.signed_in === true && r.data.chat_on === true) setOn(true); });
    return () => { live = false; };
  }, []);
  return on;
}

export function MessageButton({ user, className }: { user: CmAuthor; className?: string }): React.ReactElement | null {
  const on = useDmOn();
  const me = useUxMe();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!on || !me?.id || me.id === user.id) return null;
  return (
    <>
      <button type="button" className={className ?? 'cmd-msgbtn'} aria-haspopup="dialog" onClick={() => setOpen(true)} data-testid="dm-message-button"><G n="msg" s="s" />Message</button>
      {open ? <DmOverlay user={user} viewerId={me.id} onClose={close} /> : null}
    </>
  );
}

function DmOverlay({ user, viewerId, onClose }: { user: CmAuthor; viewerId: string; onClose: () => void }): React.ReactElement | null {
  const live = useDmLive(viewerId);
  useEffect(() => {
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="cms-root cmd-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cmd-panel" role="dialog" aria-modal="true" aria-label={`Message ${user.name || user.handle}`}>
        <Conversation threadId={null} other={user} live={live} onBack={onClose} backLabel="Close" />
      </div>
    </div>,
    document.body,
  );
}
