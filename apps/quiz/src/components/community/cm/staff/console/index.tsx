'use client';

// The tab body of the owner console: one client component per tab, picked by the `?tab=` of the page. Lane D (CMD).

import { CreateSpaceWizard } from './create-wizard';
import { AppealsTab } from './appeals-tab';
import { EscalationsTab } from './escalations-tab';
import { FiltersTab } from './filters-tab';
import { GifsTab } from './gifs-tab';
import { RolesTab } from './roles-tab';
import { SanctionsTab } from './sanctions-tab';
import { SpacesTab } from './spaces-tab';
import { StatsTab } from './stats-tab';
import { ProposalsPanel } from './proposals-panel';
import { UnlockTab } from './unlock-tab';

import type { TabId } from '@/lib/community/console-view';

export function ConsoleTabBody({ tab, prefill }: { tab: TabId; prefill?: string | undefined }): React.ReactElement {
  switch (tab) {
    case 'roles': return <RolesTab />;
    case 'unlock': return <><UnlockTab /><ProposalsPanel /></>;
    case 'filters': return <FiltersTab />;
    case 'escalations': return <EscalationsTab />;
    case 'appeals': return <AppealsTab />;
    case 'sanctions': return <SanctionsTab />;
    case 'stats': return <StatsTab />;
    case 'gifs': return <GifsTab />;
    default: return <SpacesTab prefill={prefill} />;
  }
}

export { CreateSpaceWizard };
