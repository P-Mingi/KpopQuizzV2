// INSTA-1 lane C: the French words of the panel, in one place. Plain ASCII punctuation: no em dash, en dash, ellipsis or emoji.
import type { Lane, PostStatus, PostType } from '@/lib/insta/contract';

export const WEEKDAYS_FR = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'] as const;
export const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'] as const;

export const STATUS_FR: Readonly<Record<PostStatus, string>> = {
  draft: 'Brouillon',
  to_approve: 'À approuver',
  scheduled: 'Programmé',
  published: 'Publié',
  published_by_hand: 'Publié à la main',
  failed: 'Échec',
  rejected: 'Rejeté',
};

export const TYPE_FR: Readonly<Record<PostType, string>> = {
  quiz: 'Quiz',
  kpopdle: 'Kpopdle',
  article: 'Article',
  explainer: 'Explainer',
  birthday: 'Anniversaire',
  debate: 'Débat',
};

export const LANE_FR: Readonly<Record<Lane, string>> = { feed: 'Feed', story: 'Story' };

/** "7 décembre": a day and a month, never a year. */
export const dayMonthFr = (month: number, day: number): string => `${day}${day === 1 ? 'er' : ''} ${MONTHS_FR[month - 1] ?? '?'}`;
