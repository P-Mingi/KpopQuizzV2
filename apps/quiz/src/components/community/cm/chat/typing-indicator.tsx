'use client';

// COMMUNITY-V2 CM-3a: "Sol is typing" under the last message (prototype .typing and .typ: three dots at 5 px, 13 px muted text, dots
// still under reduced motion). It shows only the names it is given. The room has no source of typing names yet (no realtime event and
// no RPC for it), so the room passes none and nothing renders: no fake "someone is typing", ever.

import { typingText } from '@/lib/community/chat-layout';

export function TypingIndicator({ names }: { names: readonly string[] }): React.ReactElement | null {
  const text = typingText(names);
  if (!text) return null;
  return (
    <div className="cmc-typing" role="status" aria-live="polite">
      <span className="cmc-typ"><i aria-hidden="true"><b /><b /><b /></i>{text}</span>
    </div>
  );
}
