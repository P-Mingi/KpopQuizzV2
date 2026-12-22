import Link from 'next/link';

import { Icon } from '@/components/ux-v1/icon';

/**
 * UX-1 Q13 (prototype D, A1): the blind test needs sound, said next to Start. A 14 px line with 16 px headphones under the
 * hub's intro; the same line at 13 px under the "tap to play" button of the game. "Try a written quiz" leads to /quizzes:
 * its text stays on the line, its touch zone is 44 px tall (12 px above and below, p6.css .p6-snd a).
 */
export function BtSoundLine({ tap = false }: { tap?: boolean }): React.ReactElement {
  return (
    <p className={tap ? 'p6-snd is-tap' : 'p6-snd'} data-bt-sound="">
      <Icon name="headphones" size="sm" />
      <span>You need sound for this one. Can&apos;t listen? <Link href="/quizzes">Try a written quiz</Link> instead.</span>
    </p>
  );
}
