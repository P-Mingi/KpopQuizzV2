'use client';

// COMMUNITY-V2 CM-1: "Send again" on a challenge you launched. Shares the signed link where the device can, else copies it. The link is the one the
// challenge route already handed out (the signature only proves the row is a real challenge), nothing new is created.

import { useState } from 'react';

export function SendAgain({ link, title }: { link: string; title: string }): React.ReactElement {
  const [done, setDone] = useState(false);
  const send = async (): Promise<void> => {
    try {
      if (typeof navigator.share === 'function') await navigator.share({ title, url: link });
      else await navigator.clipboard.writeText(link);
      setDone(true);
    } catch {
      /* the person closed the share sheet */
    }
  };
  return <button type="button" className="btn b-line b-sm" onClick={() => void send()}>{done ? 'Sent' : 'Send again'}</button>;
}
