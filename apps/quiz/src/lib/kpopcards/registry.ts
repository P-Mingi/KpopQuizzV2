// KpopCards: the one API object of the page, set by the provider (CardsProvider) and read by the small modules that are not components (economy-api.ts: craft, wish).
// In the fixture mode of a development server it is the seeded mock, otherwise the fetch client.
import type { KpopCardsApi } from './contract';

let current: KpopCardsApi | null = null;
export const setKcApi = (api: KpopCardsApi | null): void => { current = api; };
export const getKcApi = (): KpopCardsApi | null => current;
/** The idempotency key of one intention: a UUID, the only form the routes and the SQL accept. `crypto.randomUUID` is missing on Safari before 15.4 and on a page
 *  served without HTTPS (a phone on a local address); `getRandomValues` is there in both. */
export function newKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
