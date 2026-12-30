'use client';

import { useState } from 'react';

import { t } from '@/lib/anime/copy';
import { isSafeFor } from '@/lib/anime/spoilers';

import { SpoilerShield } from './spoiler-shield';
import { useSpoilerProgress } from './use-spoiler-progress';

import type { SpoilerArc, SpoilerScope } from '@/lib/anime/types';

interface SpoilerGateProps {
  readonly seriesSlug: string;
  readonly groupId: number;
  /** The series title, for the note. */
  readonly name: string;
  /** The quiz's spoiler level, computed on the server. */
  readonly level: { readonly arc: number; readonly scope: SpoilerScope | null };
  readonly arcName: string;
  readonly arcs: readonly SpoilerArc[];
}

/**
 * A5 on a quiz page (a quiz with a level above 0): a short note in the page, then the spoiler shield. The rule is "never
 * visible without a click": the tagged questions are in the server HTML inside closed blocks (components/anime/quiz-spoilers.tsx),
 * so the note covers nothing and asks for nothing. A reader whose stored progress already covers the quiz sees only the shield.
 */
export function SpoilerGate({ seriesSlug, groupId, name, level, arcName, arcs }: SpoilerGateProps): React.ReactElement {
  const state = useSpoilerProgress(seriesSlug, groupId);
  const [shieldOpen, setShieldOpen] = useState(false);
  const safe = state.ready && isSafeFor({ arcOrd: level.arc, scope: level.scope }, state.progress);
  const mangaOnly = level.scope === 'manga' && state.progress.scope === 'anime' && state.progress.arc >= level.arc;

  return (
    <div className="anime-o3-gate" data-testid="spoiler-gate">
      {!safe ? (
        <aside className="anime-o3-interstitial">
          {/* Google reads data-nosnippet on div, span and section only, so it sits inside the aside. */}
          <div data-nosnippet="">
            <p>{`${t('spoiler.note', { name, arc: arcName })}${mangaOnly ? ` ${t('spoiler.mangaNote')}` : ''}`}</p>
          </div>
        </aside>
      ) : null}
      <details className="anime-o3-gate-shield" open={shieldOpen} onToggle={(e) => setShieldOpen(e.currentTarget.open)}>
        <summary>{t('shield.title')}</summary>
        <SpoilerShield seriesSlug={seriesSlug} groupId={groupId} arcs={[...arcs]} signedIn={state.signedIn} embedded />
      </details>
    </div>
  );
}
