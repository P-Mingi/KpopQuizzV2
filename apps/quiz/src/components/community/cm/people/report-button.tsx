'use client';

// COMMUNITY-1, lane C (CMC). "Report" on a post, a comment and a profile card (board S20): opens lane D's ReportSheet (the public notice form for a guest).
import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';

import { canReport } from '../safety/report-model';
import { ReportSheet } from '../safety/report-sheet';
import { useCmViewer } from '../viewer';

import type { ReportContext } from '../safety/report-sheet';
import type { ReportTarget } from '../safety/report-model';

/** `context` is the line of the sheet (S20): the author's name, handle and where the content is ("in STAY space"). */
export function ReportButton({ targetType, targetId, spaceId, className, context, iconOnly = false }: { targetType: ReportTarget; targetId: string | number; spaceId?: number; className?: string; context?: ReportContext; /** A flag icon with the name "Report" (the V2 rows). */ iconOnly?: boolean }): React.ReactElement {
  const [open, setOpen] = useState(false);
  const v = useCmViewer();
  // MOD12: a fan of 13 or 14 sees and uses the button (read only does not mean mute); a fan under 13 does not see it.
  if (v.status === 'in' && !canReport(v.me.age_lock)) return <></>;
  return (
    <>
      <UxButton variant="quiet" size="sm" className={className} onClick={() => setOpen(true)} {...(iconOnly ? { icon: 'flag' as const, 'aria-label': 'Report' } : {})}>{iconOnly ? null : 'Report'}</UxButton>
      <ReportSheet open={open} onClose={() => setOpen(false)} targetType={targetType} targetId={String(targetId)} {...(spaceId !== undefined ? { spaceId } : {})} {...(context ? { context } : {})} signedIn={v.status === 'in'} />
    </>
  );
}
