// CARDS-DESIGN-3: the one reader of the flag NET_CARDS_DESIGN3 (the six cards drawn as in the approved prototype). Server only: the Cards layout reads it
// and hands the answer to the provider (components/cards/card-design3-ctx.tsx), the faces read it from there. Off by default ('1' or 'true' is on),
// and off draws every card exactly as before the lot.
import { flagOn } from '@/lib/site/registry';

export interface Design3Env {
  readonly NET_CARDS_DESIGN3?: string | undefined;
}

export function design3On(env: Design3Env = process.env as Design3Env): boolean {
  return flagOn(env.NET_CARDS_DESIGN3);
}
