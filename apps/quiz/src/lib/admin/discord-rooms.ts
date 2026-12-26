// AD-7 bis: the French names of the four Discord rooms and the words of each answer of the test button. No server import: the
// client form reads them too.
import type { Room } from './switches';

export const ROOM_LABELS: Readonly<Record<Room, string>> = {
  urgent: 'Urgent', queue: 'File de modération', partners: 'Partenaires', daily: 'Rapport du matin',
};

export type TestOutcome = 'sent' | 'not_configured' | 'relay_not_configured' | 'refused' | 'too_soon' | 'unavailable' | 'failed';

export const TEST_WORDS: Readonly<Record<TestOutcome, string>> = {
  sent: 'Message de test envoyé.',
  not_configured: 'Salon non configuré sur kpopquiz.',
  relay_not_configured: 'Relais non configuré : la clé commune manque sur kpopquiz.',
  refused: 'Refusé par kpopquiz : la clé commune n\'est pas la même des deux côtés.',
  too_soon: 'Attendez une minute avant un autre test de ce salon.',
  unavailable: 'Test impossible pour le moment.',
  failed: 'Discord n\'a pas pris le message.',
};
