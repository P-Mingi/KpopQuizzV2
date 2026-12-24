'use client';

// COMMUNITY-1 lane B (plan 8.1, 17.7, S06 callout d): the quote of a reply: author, the "GIF" chip of a GIF parent, then up to 80
// characters. A tap jumps to the quoted message (`cm_around` loads around it when it is not on screen).

import { CHAT } from './copy';

export interface ReplyQuoteProps {
  reply: { id: number; handle: string | null; snippet: string; gif: boolean; /** A sticker has no text: the quote says "Sticker". */ sticker?: boolean };
  onJump: (id: number) => void;
  /** Inside the composer: no jump, a cancel button instead. */
  onCancel?: (() => void) | undefined;
}

export function ReplyQuote({ reply, onJump, onCancel }: ReplyQuoteProps): React.ReactElement {
  const snippet = reply.sticker ? CHAT.stickerLabel : reply.snippet;
  const who = reply.handle ? `@${reply.handle}` : 'a removed message';
  return (
    <div className="cmc-rq">
      <button type="button" className="cmc-rq-b" onClick={() => onJump(reply.id)} aria-label={`${CHAT.replyFromOther} ${who}: ${snippet}. Jump to the message.`}>
        <span className="cmc-rq-h">{CHAT.replyFromOther} <b>{who}</b></span>
        <span className="cmc-rq-t">{reply.gif ? <i className="cmc-chip-gif">GIF</i> : null}{snippet.slice(0, 80)}</span>
      </button>
      {onCancel ? <button type="button" className="cmc-rq-x" aria-label={CHAT.cancelReply} onClick={onCancel}>x</button> : null}
    </div>
  );
}
