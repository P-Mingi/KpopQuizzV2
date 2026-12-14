import { formatTileCount } from '@/lib/format';

const AVATAR_COLORS = [
  { bg: '#EEEDFE', text: '#3C3489' }, // purple
  { bg: '#E1F5EE', text: '#085041' }, // teal
  { bg: '#FAECE7', text: '#712B13' }, // coral
  { bg: '#FBEAF0', text: '#72243E' }, // pink
  { bg: '#E6F1FB', text: '#0C447C' }, // blue
  { bg: '#FAEEDA', text: '#633806' }, // amber
  { bg: '#EAF3DE', text: '#27500A' }, // green
  { bg: '#FCEBEB', text: '#791F1F' }, // red
] as const;

export function getAvatarColors(username: string): { bg: string; text: string } {
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash);
    hash = hash & hash;
  }
  const index = Math.abs(hash) % AVATAR_COLORS.length;
  return AVATAR_COLORS[index]!;
}

export function getAvatarInitials(username: string): string {
  return username.slice(0, 2).toUpperCase();
}

/** Play, quiz and fan counts of the cards and tiles. UX-1 W14: the exact number under 10,000 ("5,217", was "5.2k"), "k" and "M" from
 *  10,000 only (lib/format.ts formatTileCount). */
export function formatCount(n: number): string {
  return formatTileCount(n);
}

export const SLUG_MAX = 60;

/**
 * The URL slug of a new quiz or game, from its title. SEO (owner, 2026-10-13): accents
 * are folded ("Você" gives "voce", not "voc"), a separator between two words keeps
 * them apart ("BTS/BLACKPINK"), the slug never starts or ends with a hyphen (titles
 * ending in "?" used to give "...-from-3-clues-"), and a long title is cut on a word
 * boundary. Existing slugs are never rewritten: they are live, indexed URLs.
 */
export function generateSlug(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[/\\|_+&]/g, ' ')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (slug.length <= SLUG_MAX) return slug;
  const cut = slug.slice(0, SLUG_MAX + 1);
  const end = cut.lastIndexOf('-');
  return (end >= SLUG_MAX / 2 ? cut.slice(0, end) : slug.slice(0, SLUG_MAX)).replace(/-$/, '');
}

export function formatRelativeDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;

  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function formatJoinDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}
