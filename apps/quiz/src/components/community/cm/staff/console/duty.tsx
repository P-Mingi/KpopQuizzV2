'use client';

// CM-2 (D5): "I'm on duty" in the owner console (the server shell cannot pass functions to a client component, so this wrapper picks the admin routes).

import { adminApi } from '@/lib/community/mod-client';

import { DutyToggle } from '../../mod/duty-toggle';

export function ConsoleDuty(): React.ReactElement {
  return <DutyToggle api={adminApi} />;
}
