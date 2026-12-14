// COMMUNITY-1, lane C (CMC). Reserved words and slug helpers (plan 3.2, CONTRACT.md "Reserved slugs").
// The create-space RPC refuses a reserved word for a fandom space; the page dispatcher uses the same list so a space can never
// shadow a fixed route of /community.

/** The 22 reserved words of plan 3.2. A fandom space slug is never one of them; the Lounge takes `lounge`. */
export const RESERVED_SLUGS = [
  'lounge', 'requests', 'rules', 'welcome', 'notices', 'apply', 'report', 'thread', 'blog', 'debate', 'challenge', 'write',
  'mod', 'settings', 'search', 'new', 'p', 'chat', 'posts', 'about', 'admin', 'api',
] as const;
export type ReservedSlug = (typeof RESERVED_SLUGS)[number];

const RESERVED = new Set<string>(RESERVED_SLUGS);

export const isReservedSlug = (s: string): boolean => RESERVED.has(s);

/** The legacy kinds of `/community/{kind}/{id}`: thread and blog redirect, debate and challenge render as today. */
export const LEGACY_REDIRECT_KINDS = ['thread', 'blog'] as const;
export const LEGACY_PAGE_KINDS = ['debate', 'challenge'] as const;
export const isLegacyKind = (s: string): boolean => (LEGACY_REDIRECT_KINDS as readonly string[]).includes(s) || (LEGACY_PAGE_KINDS as readonly string[]).includes(s);

/** cm_spaces.slug: `^[a-z0-9-]{2,60}$`. */
export const SPACE_SLUG_RE = /^[a-z0-9-]{2,60}$/;
/** cm_posts.slug: `^[a-z0-9-]{1,80}$`. */
export const POST_SLUG_RE = /^[a-z0-9-]{1,80}$/;

/** A fandom space slug is valid when it matches the pattern and is not a reserved word. */
export function fandomSlugOk(s: string): boolean {
  return SPACE_SLUG_RE.test(s) && !isReservedSlug(s);
}

/** The group slugs (from any source) that collide with a reserved word. The unit test runs this on every known group slug. */
export function reservedConflicts(slugs: readonly string[]): string[] {
  return slugs.filter((s) => isReservedSlug(s));
}

/** A post slug from its title: lower case, ASCII words joined with hyphens, at most 80 characters, never empty. */
export function postSlug(title: string): string {
  const base = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!base) return 'post';
  if (base.length <= 80) return base;
  const cut = base.slice(0, 80);
  const at = cut.lastIndexOf('-');
  return (at > 20 ? cut.slice(0, at) : cut).replace(/-+$/, '');
}

/** `/community/{space}/p/{id}-{slug}` (the path under the site base). */
export function postPath(space: string, id: number, slug: string): string {
  return `/community/${space}/p/${id}-${slug}`;
}

/** `1842-why-oddinary` to { id: 1842, slug: 'why-oddinary' }; null when the id part is not a positive integer. */
export function parsePostParam(param: string): { id: number; slug: string } | null {
  const m = /^(\d{1,12})(?:-([a-z0-9-]{1,80}))?$/.exec(param);
  if (!m) return null;
  const id = Number(m[1]);
  return id > 0 ? { id, slug: m[2] ?? '' } : null;
}
