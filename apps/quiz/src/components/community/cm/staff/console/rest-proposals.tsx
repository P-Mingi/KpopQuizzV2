'use client';

// "Rest this space?" proposals (plan 5.3, boards S29 and S31): an open fandom space quiet for two 28-day windows in a row. One click Rest
// (confirm first), or Dismiss. The server has no record of a dismissal, so it is kept in this browser for one window (28 days); a request
// asks for a server record. Lane D (CMD).

import { useEffect, useState } from 'react';

import { QUIET, QUIET_SUGGESTIONS, REST_PROMPT } from '@/lib/community/quiet';
import { QUIET_RULE_TEXT, quietWindowsText, restBanner, restProposals, spaceTitle } from '@/lib/community/console-view';

import { Btn, Initials, Panel } from './ui';

import type { CmAdminSpace } from '@/lib/community/contract.types';

const KEY = 'cm:rest-dismissed';

/** Dismissals kept in this browser: space id to the time it was dismissed. A dismissal lasts one quiet window. */
export function useDismissed(): { isDismissed: (id: number) => boolean; dismiss: (id: number) => void } {
  const [map, setMap] = useState<Record<string, number>>({});
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) setMap(JSON.parse(raw) as Record<string, number>);
    } catch {
      /* storage blocked: the proposal simply shows again */
    }
  }, []);
  return {
    isDismissed: (id) => {
      const at = map[String(id)];
      return typeof at === 'number' && Date.now() - at < QUIET.windowDays * 86_400_000;
    },
    dismiss: (id) => {
      const next = { ...map, [String(id)]: Date.now() };
      setMap(next);
      try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage blocked */
      }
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
