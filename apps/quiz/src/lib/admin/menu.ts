// AD-1: the eight sections of the panel (docs/chantier/admin-proto) and the links between them. The site choice rides on every link.
import type { SiteId } from '@/lib/site/types';

export const SECTIONS = [
  { key: 'accueil', path: '', label: 'Accueil', note: '' },
  { key: 'traiter', path: '/traiter', label: 'À traiter', note: 'La file unique des signalements, images, groupes et textes masqués.' },
  { key: 'messages', path: '/messages', label: 'Messages', note: 'Les messages envoyés par la page Contact et vos réponses.' },
  { key: 'statistiques', path: '/statistiques', label: 'Statistiques', note: 'Les chiffres par jeu sur 7 et 28 jours, avec export.' },
  { key: 'joueurs', path: '/joueurs', label: 'Joueurs', note: 'La fiche de chaque joueur, la suspension et l\'export.' },
  { key: 'contenu', path: '/contenu', label: 'Contenu', note: 'Les quiz, le quiz du jour, les photos et les cartes.' },
  { key: 'envois', path: '/envois', label: 'Envois', note: 'Les notifications dans la cloche du site.' },
  { key: 'systeme', path: '/systeme', label: 'Système', note: 'Les alertes Discord, les fonctions du site et les tâches automatiques.' },
] as const;

export type SectionKey = (typeof SECTIONS)[number]['key'] | 'journal' | 'recherche';

/** The phone bar holds these four; the rest is behind "Plus". */
export const PHONE_BAR: readonly SectionKey[] = ['accueil', 'traiter', 'messages', 'statistiques'];

/** `path` is '' or '/x' below the panel's address. */
export function adminHref(prefix: string, path: string, site: SiteId | null): string {
  return `${prefix}${path}${site ? `?site=${site}` : ''}`;
}
