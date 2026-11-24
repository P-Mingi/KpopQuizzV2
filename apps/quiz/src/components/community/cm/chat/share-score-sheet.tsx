'use client';

// COMMUNITY-1 lane B (board S35, plan 8.6): "Share my score". Pick a space (the group's, the Lounge), add a line, preview the verified
// card, Send. `POST /api/community/share-result { play_id, space, line }`: the server reads the play row, so the score cannot be edited.
// The button on the results screen is lane C's; it opens this sheet. A guest gets the sign-in sheet first (the score is kept).

import { withBasePath } from '@/lib/site/base-path';
import { useId, useState } from 'react';

import { Sheet } from '@/components/ux-v1/sheet';
import { CHAT } from './copy';
import { SpaceBadge } from './panes';

import type { ChatSpace } from './types';

export interface ShareTarget { space: Pick<ChatSpace, 'id' | 'displayName' | 'initials' | 'color' | 'textColor'>; roomName: string; roomHref: string }

export interface ShareScoreSheetProps {
  open: boolean;
  onClose: () => void;
  playId: string;
  quizTitle: string;
  score: number;
  total: number;
  handle: string;
  targets: ShareTarget[];
  onShared?: (t: ShareTarget) => void;
  /** The default line ("Your turn, STAY"). */
  defaultLine?: string;
}

export function ShareScoreSheet({ open, onClose, playId, quizTitle, score, total, handle, targets, onShared, defaultLine = '' }: ShareScoreSheetProps): React.ReactElement | null {
  const id = useId().replace(/:/g, '');
  const [pick, setPick] = useState(0);
  const [line, setLine] = useState(defaultLine);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [err, setErr] = useState('');
  const t = targets[pick];
  if (!t) return null;

  const send = async (): Promise<void> => {
    setState('sending'); setErr('');
    try {
      const r = await fetch(withBasePath('/api/community/share-result'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ play_id: playId, space: t.space.id, ...(line.trim() ? { line: line.trim() } : {}) }) });
      const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
      if (r.ok) { setState('sent'); onShared?.(t); return; }
      setState('error');
      setErr(typeof j.message === 'string' ? j.message : j.error === 'slow_mode' || j.error === 'rate_limited' ? `Try again in ${String(j.retry_after ?? 10)} seconds.` : 'We could not share it. Try again.');
    } catch { setState('error'); setErr(CHAT.errors.network); }
  };

  return (
    <Sheet open={open} onClose={() => { setState('idle'); onClose(); }} title={CHAT.shareTitle} width={520}>
      {state === 'sent' ? (
        <div className="cmc-share-done" role="status">
          <p><b>{CHAT.shared(t.space.displayName).replace(' #general', '')}</b> #{t.roomName}</p>
          <a className="ux-btn ux-btn-primary" href={t.roomHref}>{CHAT.openChat}</a>
        </div>
      ) : (
        <div className="cmc-share">
          <fieldset>
            <legend>{CHAT.shareWhere}</legend>
            {targets.map((x, i) => (
              <label key={x.space.id} className={`cmc-share-opt${i === pick ? ' is-on' : ''}`}>
                <input type="radio" name={`${id}-w`} checked={i === pick} onChange={() => setPick(i)} />
                <SpaceBadge space={x.space} size={32} /><span><b>{x.space.displayName}</b><small>#{x.roomName}</small></span>
              </label>
            ))}
          </fieldset>
          <label htmlFor={`${id}-line`}>{CHAT.shareLine}</label>
          <input id={`${id}-line`} type="text" value={line} maxLength={140} onChange={(e) => setLine(e.target.value)} />
          <p className="cmc-share-h">{CHAT.sharePreview}</p>
          <div className="cmc-card cmc-res" data-testid="share-preview">
            <span className="cmc-res-s" aria-hidden="true">{score}/{total}</span>
            <div className="cmc-card-t"><b>{CHAT.scored(handle, score, total, quizTitle)}</b><span className="cmc-verified">{CHAT.verified}</span></div>
            <span className="ux-btn ux-btn-ghost ux-btn-sm" aria-hidden="true">{CHAT.beatIt}</span>
          </div>
          {err ? <p className="cmc-share-err" role="alert">{err}</p> : null}
          <button type="button" className="ux-btn ux-btn-primary ux-btn-block" disabled={state === 'sending'} onClick={() => void send()}>{CHAT.shareSend(t.space.displayName)}</button>
          <p className="cmc-share-note">{CHAT.shareNote}</p>
        </div>
      )}
    </Sheet>
  );
}
