'use client';

// COMMUNITY-1, lane C (CMC). The world switch of the hub home (S01): All, K-pop, Anime filters the columns and the featured posts.
// The server renders every column with a data-world attribute; the switch only sets which worlds the CSS shows.

import { useState } from 'react';

type World = 'all' | 'kpop' | 'anime';

export function WorldSwitch({ children }: { children: React.ReactNode }): React.ReactElement {
  const [world, setWorld] = useState<World>('all');
  return (
    <div data-world-filter={world}>
      <div className="cm-world" role="group" aria-label="World">
        {([['all', 'All'], ['kpop', 'K-pop'], ['anime', 'Anime']] as const).map(([w, label]) => <button key={w} type="button" aria-pressed={world === w} onClick={() => setWorld(w)}>{label}</button>)}
      </div>
      {children}
    </div>
  );
}
