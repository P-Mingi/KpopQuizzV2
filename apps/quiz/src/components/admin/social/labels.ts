// SOCIAL-1 S1b: the French words of the panel /admin/social (the owner's admin, in French; never player text). Safe in a client component.
import type { Format, Platform, SocialStatus } from '@/lib/social/contract';

export const PLATFORM_FR: Readonly<Record<Platform, string>> = { instagram: 'Instagram', reddit: 'Reddit', pinterest: 'Pinterest' };

export const FORMAT_FR: Readonly<Record<Format, string>> = {
  carousel: 'Carrousel', reel: 'Reel', story: 'Story', image: 'Image', pin: 'Pin', text_post: 'Post texte', comments: 'Commentaires',
};

export const STATUS_FR: Readonly<Record<SocialStatus, string>> = {
  draft: 'Brouillon',
  guarded: 'PASS gardien, à approuver',
  approved: 'Approuvé, planifié',
  scheduled: 'Planifié',
  publishing: 'Publication en cours',
  published: 'Publié',
  published_pending_pinterest: 'Dans le flux Pinterest',
  failed: 'Erreur',
  manual_pending: 'A faire à la main',
  cancelled: 'Retiré',
};

/** "lun. 28 déc., 19:00" in Paris time (the owner's clock). */
export function parisLabel(iso: string | null): string {
  if (!iso) return 'Sans heure';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Sans heure';
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
}

/** The day a post falls on, in Paris time: "lundi 28 décembre". */
export function parisDay(iso: string | null): string {
  if (!iso) return 'Sans heure';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Sans heure';
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }).format(d);
}
