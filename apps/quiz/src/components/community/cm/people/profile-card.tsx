'use client';

// COMMUNITY-1, lane C (CMC). ProfileCard (board S18, plan 8.7): opened from any name or avatar; a popover on desktop, a sheet on a phone (the ux-v1
// popover and sheet). Avatar, display name, @handle, the staff flair (Owner, Admin, Mod). Actions: View passport, Follow (the existing follow
// route), Mute, Block (confirm first, network-wide, the fan is not told), Report. A 15 to 17 year old's card has no bio and no links, and
// nothing on the card shows an age band (it is not in the data this component receives). Staff viewers see "Mod tools" (lane D's console).
// The level chip, "since" line, bias, badges and bio (never for a 15 to 17 year old) come from `cm_profile_card` through GET /api/community/people/{id}/card (R-C-3).

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { UxAvatar } from '@/components/ux-v1/avatar';
import { UxButton } from '@/components/ux-v1/button';
import { ConfirmSheet } from '@/components/ux-v1/confirm-sheet';
import { UxPopover } from '@/components/ux-v1/popover';
import { useUxMe } from '@/components/ux-v1/use-ux-me';
import { useUxToast } from '@/components/ux-v1/toast';
import { appHref, call, errorText } from '@/lib/community/client';
import { getLevelInfo } from '@/lib/constants';

import { useCmViewer } from '../viewer';

import { ReportButton } from './report-button';

import type { CmAuthor, CmProfileCard } from '@/lib/community/contract.types';

interface Props { author: CmAuthor; spaceSlug?: string; spaceId?: number; children: React.ReactNode }

const SINCE = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

const cards = new Map<string, Promise<CmProfileCard | null>>();
/** The card of a member, read once per (member, space) and shared by the parts of the popover. null while it loads or when the read failed. */
function useProfileCard(authorId: string, spaceId?: number): CmProfileCard | null {
  const [card, setCard] = useState<CmProfileCard | null>(null);
  useEffect(() => {
    let live = true;
    const key = `${authorId}:${spaceId ?? ''}`;
    let p = cards.get(key);
    if (!p) {
      p = call<{ card: CmProfileCard }>('GET', `/api/community/people/${authorId}/card${spaceId !== undefined ? `?space=${spaceId}` : ''}`).then((r) => (r.ok ? r.data.card : null));
      cards.set(key, p);
      void p.then((v) => { if (v === null) cards.delete(key); });
    }
    void p.then((v) => { if (live) setCard(v); });
    return () => { live = false; };
  }, [authorId, spaceId]);
  return card;
}

/** The passport page shows the bio of a fan to everyone, so the link is offered only when the card proves the fan is 18 or over: a bio (never returned under 18)
 *  or `adult: true` (requested from lane A, R-C-20). A fan aged 15 to 17 never gets the link from the card. */
export function showsPassportLink(card: (CmProfileCard & { adult?: boolean }) | null): boolean {
  return card !== null && (card.adult === true || (card.bio !== null && card.bio !== undefined));
}

function PassportLink({ author, spaceId }: { author: CmAuthor; spaceId?: number }): React.ReactElement | null {
  const card = useProfileCard(author.id, spaceId);
  if (!showsPassportLink(card)) return null;
  return <Link className="ux-btn ux-btn-primary ux-btn-sm" href={`/u/${encodeURIComponent(author.handle)}`}>View passport</Link>;
}

/** The rest of the card (R-C-3): level chip, "since", bias, up to 3 badges, bio. Read when the card opens; a failed read leaves the basic card. */
function CardExtras({ authorId, spaceId }: { authorId: string; spaceId?: number }): React.ReactElement | null {
  const card = useProfileCard(authorId, spaceId);
  if (!card) return null;
  const lv = card.level ? getLevelInfo(card.level.xp, card.level.site_id) : null;
  return (
    <div className="cm-stack" style={{ gap: 6 }} data-testid="profile-card-extras">
      <div className="cm-row-wrap">
        {lv ? <span className="cm-pill">Lv {lv.level} {lv.name}</span> : null}
        {card.since ? <span className="cm-meta">Member since {SINCE.format(new Date(card.since))}</span> : null}
        {card.bias ? <span className="cm-meta">Bias: {card.bias}</span> : null}
      </div>
      {card.badges.length > 0 ? <div className="cm-row-wrap">{card.badges.map((b) => <span key={b.id} className="cm-pill">{b.name}</span>)}</div> : null}
      {card.bio ? <p className="cm-small" style={{ margin: 0 }}>{card.bio}</p> : null}
    </div>
  );
}

/**
 * The follow state of one fan, read when the card opens and not before. Every chat message draws a card trigger (the name), so a read on mount sent one request
 * per message: dozens of `GET /api/follow` at once on a room, which filled the six connections a browser keeps to one host and left the lazy GIF picker chunk
 * waiting ("Add a GIF" did not open the picker). The caller renders this inside the popover, which only exists while the card is open.
 */
function FollowRead({ handle, onRead }: { handle: string; onRead: (following: boolean) => void }): null {
  useEffect(() => {
    let live = true;
    void fetch(appHref(`/api/follow?username=${encodeURIComponent(handle)}`), { credentials: 'same-origin' }).then((r) => r.json()).then((d: { following?: boolean }) => { if (live) onRead(Boolean(d.following)); }).catch(() => undefined);
    return () => { live = false; };
  }, [handle, onRead]);
  return null;
}

export function ProfileCard({ author, spaceSlug, spaceId, children }: Props): React.ReactElement {
  const me = useUxMe();
  const v = useCmViewer();
  const toast = useUxToast();
  const [following, setFollowing] = useState<boolean | null>(null);
  const [muted, setMuted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const self = Boolean(me?.id && me.id === author.id);
  const signedIn = v.status === 'in';
  const staff = v.status === 'in' && (v.me.is_staff || (spaceId !== undefined && v.me.spaces.some((s) => s.space_id === spaceId && (s.role === 'moderator' || s.role === 'space_admin'))));

  async function follow(): Promise<void> {
    const next = !following;
    const r = await fetch(appHref('/api/follow'), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: author.handle, action: next ? 'follow' : 'unfollow' }) });
    if (r.ok) setFollowing(next); else toast('Something went wrong. Try again.');
  }
  async function setBlock(kind: 'mute' | 'block', on: boolean): Promise<void> {
    const r = await call('POST', '/api/community/blocks', { other: author.id, kind, on });
    if (!r.ok) { toast(errorText(r.error)); return; }
    if (kind === 'mute') setMuted(on); else { setBlocked(on); if (on) setFollowing(false); }
  }

  return (
    <>
      <UxPopover label={`@${author.handle}`} wrap trigger={(p) => <button type="button" className="cm-link-btn" {...p}>{children}</button>}>
        {() => (
          <div className="cm-profile" data-testid="profile-card">
            <div className="cm-row"><UxAvatar name={author.name || author.handle} src={author.avatar} size={60} />
              <div><div className="cm-h3">{author.name || author.handle}{author.flair ? <> <span className="cm-flair cm-flair-staff">{author.flair}</span></> : null}</div><div className="cm-meta">@{author.handle}</div></div></div>
            {signedIn && !self && following === null ? <FollowRead handle={author.handle} onRead={setFollowing} /> : null}
            <CardExtras authorId={author.id} {...(spaceId !== undefined ? { spaceId } : {})} />
            {blocked ? <p className="cm-small cm-muted" style={{ margin: 0 }}>You blocked this fan. <button type="button" className="cm-link-btn" onClick={() => void setBlock('block', false)}>Unblock</button></p> : null}
            {muted && !blocked ? <p className="cm-small cm-muted" style={{ margin: 0 }}>You muted this fan. Their messages collapse for you. <button type="button" className="cm-link-btn" onClick={() => void setBlock('mute', false)}>Unmute</button></p> : null}
            <div className="cm-profile-actions">
              <PassportLink author={author} {...(spaceId !== undefined ? { spaceId } : {})} />
              {signedIn && !self ? (
                <>
                  <UxButton size="sm" variant="ghost" aria-pressed={Boolean(following)} onClick={() => void follow()}>{following ? 'Following' : 'Follow'}</UxButton>
                  <UxButton size="sm" variant="ghost" icon="mute" onClick={() => void setBlock('mute', !muted)}>{muted ? 'Unmute' : 'Mute'}</UxButton>
                  <UxButton size="sm" variant="ghost" onClick={() => (blocked ? void setBlock('block', false) : setConfirm(true))}>{blocked ? 'Unblock' : 'Block'}</UxButton>
                  <ReportButton targetType="member" targetId={author.id} {...(spaceId !== undefined ? { spaceId } : {})} context={{ name: author.name || author.handle, handle: author.handle }} />
                </>
              ) : null}
              {staff && spaceSlug && !self ? <Link className="ux-btn ux-btn-quiet ux-btn-sm" href={`/community/${spaceSlug}/mod?member=${author.id}`}>Mod tools</Link> : null}
            </div>
          </div>
        )}
      </UxPopover>
      <ConfirmSheet open={confirm} title={`Block @${author.handle}?`} body="They will not be able to mention you, reply to you, react to your messages or follow you. They are not told. Posts in public spaces stay public." confirmLabel="Block" cancelLabel="Cancel" onConfirm={() => { setConfirm(false); void setBlock('block', true); }} onCancel={() => setConfirm(false)} />
    </>
  );
}
