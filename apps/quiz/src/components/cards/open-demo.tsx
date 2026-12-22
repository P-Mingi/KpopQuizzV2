'use client';

// KpopCards: the free pack of a signed-out visitor (Lot 3 point A18, "Open my free pack" since UX-1 Q4): one demo pack per device, drawn and signed by the
// server. The button goes to the opening page (/kpopcards/open/all?demo=1), which draws it; nothing is saved until the visitor signs in (the provider then
// posts the token). Used by the lobby's guest card (button and pack) and the Help page.
import { useRouter } from 'next/navigation';

import { kcPath } from '@/lib/cards/kc-paths';

import { useCards } from './cards-provider';
import { demoUsed } from './demo-store';

/** What a tap on the free pack does: the opening of the demo pack, or a toast when this device already opened it. */
export function useOpenDemo(): () => void {
  const { toast } = useCards();
  const router = useRouter();
  return () => {
    if (demoUsed()) { toast('You already opened your demo pack on this device. Sign in to open real packs.'); return; }
    router.push(`${kcPath.open('all')}?demo=1`);
  };
}

export function OpenDemo({ className = 'btn-primary', id, label = 'Open a demo pack' }: { className?: string; id?: string; label?: string }): React.ReactElement | null {
  const { status, demo } = useCards();
  const open = useOpenDemo();
  if (status !== 'guest' || !demo) return null;
  return <button type="button" className={className} {...(id ? { id } : {})} onClick={open}>{label}</button>;
}
