'use client';

// KpopCards: the demo box of the Help page (the prototype's #help-demo-box): "No account yet? Open one free pack." Drawn only for a signed-out visitor on a
// server that can draw a demo pack, who has not opened their one demo on this device.
import { useEffect, useState } from 'react';

import { ACCOUNT_LINE } from '@/lib/cards/glossary';

import { useCards } from './cards-provider';
import { demoUsed } from './demo-store';
import { OpenDemo } from './open-demo';

export function HelpDemo(): React.ReactElement | null {
  const { status, demo } = useCards();
  const [used, setUsed] = useState(true);
  useEffect(() => { setUsed(demoUsed()); }, []);
  if (status !== 'guest' || !demo || used) return null;
  return (
    <div className="demo" id="help-demo-box">
      {/* UX-1 GLOSS (prototype B, HE10 and W1): the account line of the glossary, and the name of the Q4 button */}
      <p><b>No account yet?</b> Open one free pack. To keep its 5 cards, sign in: {ACCOUNT_LINE.charAt(0).toLowerCase() + ACCOUNT_LINE.slice(1)}</p>
      <OpenDemo className="btn-primary" id="help-demo" label="Open my free pack" />
    </div>
  );
}
