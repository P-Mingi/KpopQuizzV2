// KpopCards (CARDS-WEEK1, point 10): NET_CARDS_SOCIAL_HIDDEN, server, off by default. Off, the friends panel and the "Everyone" ranking are what they
// were. On, the friends panel (codes, friend rows) and the "Everyone" ranking are hidden and the lobby loses its Friends box; the player's own level and
// showcase stay. The layout reads it on the server and hands it to the provider, so the setting is one answer for every screen.
import { flagOn } from '@/lib/site/registry';

export function cardsSocialHidden(): boolean {
  return flagOn(process.env.NET_CARDS_SOCIAL_HIDDEN);
}
