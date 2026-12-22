// UX-2 E: the group a fan picked on the home, remembered on this device only. localStorage["kq_home_group"] = {"v":1,"slug","name","at"}.
// Written at the first tap on a group of the rail (owner decision, 2026-12-14) or by "Change"; cleared by "Forget {Group}". Nothing is sent to a server.
// Private mode or blocked storage: every function answers "no group" and never throws, so the home stays in its first-visit state.

export const GROUP_KEY = 'kq_home_group';
export const GROUP_EVENT = 'kq:home-group';
/** Asks the "Change your group" sheet (island GroupPick) to open, from the corner's own Change button. */
export const GROUP_CHANGE_EVENT = 'kq:home-group-change';

export interface GroupMemory { v: 1; slug: string; name: string; at: string }

const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;

/** The remembered group, or null (no key, bad JSON, wrong version, a slug that is not a slug). */
export function parseGroupMemory(raw: string | null): GroupMemory | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<GroupMemory> | null;
    if (!v || v.v !== 1 || typeof v.slug !== 'string' || !SLUG.test(v.slug) || typeof v.name !== 'string' || v.name === '') return null;
    return { v: 1, slug: v.slug, name: v.name.slice(0, 80), at: typeof v.at === 'string' ? v.at : '' };
  } catch {
    return null;
  }
}

/** Re-applies the key to the page (the attribute and the ring), e.g. after hydration or a change made in another tab. */
export function syncGroupMemory(): void {
  mirror(readGroupMemory()?.slug ?? null);
}

export function readGroupMemory(): GroupMemory | null {
  try {
    return parseGroupMemory(window.localStorage.getItem(GROUP_KEY));
  } catch {
    return null;
  }
}

/** The rules that draw the saved ring and check on the one link of the remembered group ("%s" is the slug). One source: the head script embeds it too. */
export const SAVED_RING_CSS = [
  'html.ux-v1 a[data-kq-gslug="%s"] .kqh-av{box-shadow:0 0 0 2px var(--ux-page),0 0 0 4px var(--ux-pink-fill)}',
  'html.ux-v1 a[data-kq-gslug="%s"] .kqh-ck{display:grid}',
  '@media(min-width:1100px){html.ux-v1 .kqh-chip-g[data-kq-gslug="%s"]{background:var(--ux-pink-soft);color:var(--ux-pink-ink)}}',
].join('');
export const SAVED_STYLE_ID = 'kq-group-style';

/** The attribute the CSS keys on (html[data-kq-group]) and the ring rules, kept in step with the key. */
function mirror(slug: string | null): void {
  const el = document.documentElement;
  if (slug) el.setAttribute('data-kq-group', slug);
  else el.removeAttribute('data-kq-group');
  let st = document.getElementById(SAVED_STYLE_ID);
  if (!slug) { st?.remove(); return; }
  if (!st) { st = document.createElement('style'); st.id = SAVED_STYLE_ID; document.head.appendChild(st); }
  st.textContent = SAVED_RING_CSS.split('%s').join(slug);
}

export function writeGroupMemory(slug: string, name: string, now: Date = new Date()): void {
  if (!SLUG.test(slug)) return;
  try {
    window.localStorage.setItem(GROUP_KEY, JSON.stringify({ v: 1, slug, name, at: now.toISOString() }));
  } catch {
    return;
  }
  mirror(slug);
  window.dispatchEvent(new Event(GROUP_EVENT));
}

export function forgetGroupMemory(): void {
  try {
    window.localStorage.removeItem(GROUP_KEY);
  } catch {
    // nothing to forget
  }
  mirror(null);
  window.dispatchEvent(new Event(GROUP_EVENT));
}
