'use client';

// "Rest this space?" proposals (plan 5.3, boards S29 and S31): an open fandom space quiet for two 28-day windows in a row. One click Rest
// (confirm first), or Dismiss. The server records a dismissal (`cm_rest_dismiss`) until the next quiet window; a request
// asks for a server record. Lane D (CMD).

import { useState } from 'react';

import { adminApi } from '@/lib/community/mod-client';
import { QUIET_SUGGESTIONS, REST_PROMPT } from '@/lib/community/quiet';
import { QUIET_RULE_TEXT, quietWindowsText, restBanner, restProposals, spaceTitle } from '@/lib/community/console-view';

import { Btn, Initials, Panel } from './ui';

import type { CmAdminSpace } from '@/lib/community/contract.types';

/** Dismissals live on the server (`cm_rest_dismiss`, `rest_dismissed_until` of `cm_admin_spaces`): the proposal stays hidden until the next quiet window,
 *  on every browser the owner uses. `spaces` carry the stored value; a click shows at once and then saves. */
export function useDismissed(spaces: readonly CmAdminSpace[]): { isDismissed: (id: number) => boolean; dismiss: (id: number) => Promise<boolean> } {
  const [local, setLocal] = useState<Record<number, string | null>>({});
  const until = (id: number): string | null => (id in local ? local[id]! : (spaces.find((s) => s.id === id)?.rest_dismissed_until ?? null));
  return {
    isDismissed: (id) => {
      const u = until(id);
      return u !== null && Date.parse(u) > Date.now();
    },
    dismiss: async (id) => {
      const r = await adminApi.dismissRest(id, true);
      if (r.ok) setLocal((m) => ({ ...m, [id]: r.data.until }));
      return r.ok;
    },
  };
}

export function RestProposals({ spaces, nowMs, onRest, onDismiss, isDismissed, full }: { spaces: readonly CmAdminSpace[]; nowMs: number; onRest: (s: CmAdminSpace) => void; onDismiss: (s: CmAdminSpace) => void; isDismissed: (id: number) => boolean; full?: boolean }): React.ReactElement {
  const list = restProposals(spaces).filter((s) => !isDismissed(s.id));
  if (list.length === 0) {
    return full ? <p className="text-sm text-secondary">No rest proposals. The daily cron checks every fandom space.</p> : <></>;
  }
  return (
    <div className="flex flex-col gap-3">
      {list.map((s) => (
        <Panel key={s.id} label={`${REST_PROMPT} ${spaceTitle(s)}`}>
          <div className="flex items-start gap-3">
            <Initials name={s.name} />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-primary">{REST_PROMPT}</p>
              <p className="mt-1 text-sm text-primary">{spaceTitle(s)} was quiet twice in a row. Rest?</p>
              {full ? (
                <>
                  <p className="mt-2 text-xs text-secondary">Quiet windows: {quietWindowsText(nowMs)}. {QUIET_RULE_TEXT} After the first window the space admins got the {QUIET_SUGGESTIONS.length} suggestions.</p>
                  <p className="mt-2 text-xs text-secondary">Banner fans will see: {restBanner(s)}</p>
                </>
              ) : null}
            </div>
            <div className="flex gap-2">
              <Btn tone="primary" small onClick={() => onRest(s)}>Rest</Btn>
              <Btn small onClick={() => onDismiss(s)}>Dismiss</Btn>
            </div>
          </div>
        </Panel>
      ))}
    </div>
  );
}
