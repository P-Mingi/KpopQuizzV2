'use client';

// COMMUNITY-1, lane C (CMC). "I would help moderate" (S23 callout b): stored with the vote (`p_would_mod`) and links to the moderator
// application (lane D's /community/apply). Only a fan who voted sees the box; a change re-sends the vote with the flag.

import Link from 'next/link';
import { useState } from 'react';

import { useUxToast } from '@/components/ux-v1/toast';
import { call, errorText } from '@/lib/community/client';

import { useCmViewer } from '../viewer';

export function WouldModerateToggle({ target, voted }: { target: string; voted: boolean }): React.ReactElement | null {
  const v = useCmViewer();
  const toast = useUxToast();
  const [on, setOn] = useState(false);
  if (v.status !== 'in' || !voted) return null;
  return (
    <label className="cm-check" style={{ margin: '0 0 12px' }}>
      <input type="checkbox" checked={on} onChange={(e) => { const next = e.target.checked; setOn(next); void call('POST', '/api/community/requests', { target, on: true, would_moderate: next }).then((r) => { if (!r.ok) { toast(errorText(r.error)); setOn(!next); } }); }} />
      <span>I would help moderate. <Link href="/community/apply">Apply</Link></span>
    </label>
  );
}
