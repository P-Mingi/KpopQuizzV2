// CM-SP01: validates and clamps what cm_spaces_pulse answered, before the route returns it and before the screen reads it. A field that is not what
// the type says is dropped (a space, a person) or made honest (a count above 100 becomes 100, an active count under 3 becomes null). Never a made-up number.

import type { CirclePerson, PulseResult, SpacePulse } from './spaces-pulse.types';

export const UNREAD_CAP = 100;
export const ACTIVE_MIN = 3;
export const CIRCLE_MAX = 12;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function parseSpace(v: unknown): SpacePulse | null {
  if (!isObj(v)) return null;
  const id = v.space_id;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) return null;
  const unread = typeof v.unread === 'number' && Number.isFinite(v.unread) ? Math.min(UNREAD_CAP, Math.max(0, Math.floor(v.unread))) : 0;
  const active = typeof v.active === 'number' && Number.isFinite(v.active) && Math.floor(v.active) >= ACTIVE_MIN ? Math.floor(v.active) : null;
  return { space_id: id, unread, mention: v.mention === true, active };
}

function parsePerson(v: unknown): CirclePerson | null {
  if (!isObj(v)) return null;
  const id = v.user_id;
  const name = typeof v.name === 'string' ? v.name.trim().slice(0, 80) : '';
  if (typeof id !== 'string' || !UUID.test(id) || name === '') return null;
  const avatar = typeof v.avatar_url === 'string' && /^https:\/\//i.test(v.avatar_url) && v.avatar_url.length <= 500 ? v.avatar_url : null;
  return { user_id: id.toLowerCase(), name, avatar_url: avatar, team: v.team === true };
}

/** The number of people online across all spaces: an integer of 3 or more, else null (an absent field, a count under the minimum, a float, a string). */
function parseOnline(v: unknown): number | null {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= ACTIVE_MIN ? v : null;
}

/** The clamped result, or null when the answer is not an object with a `spaces` array and a `circle` array. */
export function parsePulse(raw: unknown): PulseResult | null {
  if (!isObj(raw) || !Array.isArray(raw.spaces) || !Array.isArray(raw.circle)) return null;
  const seen = new Set<number>();
  const spaces: SpacePulse[] = [];
  for (const x of raw.spaces) { const s = parseSpace(x); if (s && !seen.has(s.space_id)) { seen.add(s.space_id); spaces.push(s); } }
  const ids = new Set<string>();
  const circle: CirclePerson[] = [];
  for (const x of raw.circle) {
    const p = parsePerson(x);
    if (p && !ids.has(p.user_id) && circle.length < CIRCLE_MAX) { ids.add(p.user_id); circle.push(p); }
  }
  return { online: parseOnline(raw.online), spaces, circle };
}
