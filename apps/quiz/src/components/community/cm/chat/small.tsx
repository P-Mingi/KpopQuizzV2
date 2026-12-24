'use client';

// COMMUNITY-1 lane B: the small parts of the room: SystemLine, UnreadDivider, JumpToLatest, LiveBadge, ConnectionState, PinnedBar,
// HeldMessageNote, SlowModeNotice's text, and the care card. Boards S06 and S08.

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { CARE_CARD } from '@/lib/community/filters/messages';
import { pinText } from '@/lib/community/gifs/excerpt';
import { CHAT } from './copy';
import { IcDown, IcPin, IcShield } from './icons';

import type { Connection } from '@/lib/community/chat-store';
import type { CmJoinLine, CmMessageView } from '@/lib/community/contract.types';

export function SystemLine({ text }: { text: string }): React.ReactElement { return <p className="cmc-sys" role="status">{text}</p>; }
export function JoinLine({ line }: { line: CmJoinLine }): React.ReactElement { return <SystemLine text={CHAT.joinLine(line.handles, line.more)} />; }
/** CM-3d: the rules strip that opens the room (prototype `.sysl`: a shield, the rules in one line, a link to the full page). The text is the community rules text; no close button, as in the prototype. */
export function RulesBanner({ space, href }: { space: string; href: string }): React.ReactElement {
  return (
    <aside className="cmc-rules" aria-label={CHAT.rulesAria}>
      <IcShield size={16} />
      <span><b>{CHAT.rulesLead(space)}</b> {CHAT.rulesLine()} <Link href={href}>{CHAT.readRules}</Link></span>
    </aside>
  );
}
export function UnreadDivider(): React.ReactElement { return <div className="cmc-div" role="separator" aria-label={CHAT.newMessages}><span>{CHAT.newMessages}</span></div>; }

export function JumpToLatest({ show, count, onJump }: { show: boolean; count: number; onJump: () => void }): React.ReactElement | null {
  if (!show) return null;
  return <button type="button" className="cmc-jump" onClick={onJump}><IcDown size={16} />{CHAT.jump}{count > 0 ? <i className="cmc-jump-dot" aria-label={`${count} new`} /> : null}</button>;
}

/** "Live now" only with 2 distinct writers in 10 minutes; else "Last message N min ago" (real). No online counter, ever. */
export function LiveBadge({ live, lastAt }: { live: boolean; lastAt: string | null }): React.ReactElement {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(t); }, []);
  if (live) return <span className="cmc-live is-on"><i aria-hidden="true" />{CHAT.liveNow}</span>;
  const min = lastAt ? Math.max(0, Math.floor((now - Date.parse(lastAt)) / 60_000)) : null;
  return <span className="cmc-live">{min === null ? CHAT.quiet : CHAT.lastMessage(min)}</span>;
}

/** Reconnecting and the polling fallback say so in words; live and connecting say nothing extra. */
export function ConnectionState({ connection }: { connection: Connection }): React.ReactElement | null {
  if (connection === 'reconnecting') return <p className="cmc-conn" role="status"><span className="cmc-spin" aria-hidden="true" />{CHAT.reconnecting}<small>{CHAT.reconnectingNote}</small></p>;
  if (connection === 'polling') return <p className="cmc-conn is-poll" role="status"><i aria-hidden="true" />{CHAT.polling}<small>{CHAT.pollingNote}</small></p>;
  return null;
}

export function PinnedBar({ pins, messages, onOpen }: { pins: number[]; messages: ReadonlyMap<number, CmMessageView>; onOpen: () => void }): React.ReactElement | null {
  if (pins.length === 0) return null;
  const last = messages.get(pins[pins.length - 1]!);
  const text = last ? pinText({ text: last.body, gif: last.gif, alt: last.gif && !('removed' in last.gif) ? last.gif.alt ?? null : null, max: 90 }) : '';
  return (
    <button type="button" className="cmc-pinbar" onClick={onOpen} aria-label={`${pins.length} pinned. ${CHAT.seeAll(pins.length)}`}>
      <IcPin size={16} /><span className="cmc-pinbar-t"><b>{CHAT.pinned}</b> {text}</span>{pins.length > 1 ? <em>{CHAT.seeAll(pins.length)}</em> : null}
    </button>
  );
}

export function HeldMessageNote(): React.ReactElement { return <p className="cmc-held" role="note">{CHAT.heldNote}</p>; }

export function CareCard({ onClose }: { onClose?: () => void }): React.ReactElement {
  return (
    <aside className="cmc-care" aria-label={CARE_CARD.visibility}>
      <IcShield size={20} />
      <div>
        <strong>{CARE_CARD.visibility}</strong>
        <p>{CARE_CARD.text}</p>
        <a className="ux-btn ux-btn-primary ux-btn-sm" href="https://findahelpline.com/" target="_blank" rel="noopener noreferrer">{CARE_CARD.action}</a>
        <small>{CARE_CARD.note}</small>
      </div>
      {onClose ? <button type="button" className="cmc-care-x" aria-label="Close" onClick={onClose}>x</button> : null}
    </aside>
  );
}
