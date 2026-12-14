// Shared by the three moderation specs. They run against a real backend (o1-scratch, minted sessions of e2e/community/seed/sessions.mts): the
// staff member at aal2 (`COMMUNITY_E2E_STATE_STAFF`, moderator of stray-kids), a moderator at aal1 (`cm-mod2.json` next to it), the owner at aal2
// (`CM_OWNER_STORAGE`) and the fan the seeded notice is about (`COMMUNITY_E2E_FAN_STATE`). Nothing else is assumed: no `?as=` switch, no fake store.
import path from 'node:path';

export const SPACE_MOD = '/community/stray-kids/mod';
export const STAFF = process.env.COMMUNITY_E2E_STATE_STAFF ?? '';
export const OWNER = process.env.CM_OWNER_STORAGE ?? '';
export const FAN = process.env.COMMUNITY_E2E_FAN_STATE ?? '';
export const NOTICE_ID = process.env.COMMUNITY_E2E_NOTICE_ID ?? '';
/** The moderator without two-step sign-in sits next to the staff state file. */
export const AAL1 = STAFF ? path.join(path.dirname(STAFF), 'cm-mod2.json') : '';
export const WRITES = process.env.COMMUNITY_E2E_WRITES === '1';
export const BASE = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';
