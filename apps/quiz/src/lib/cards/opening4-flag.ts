// CARDS-V4 (lot V4-B): the one reader of the flag NET_CARDS_OPENING4 (the pack opening of the approved v4 prototype: the dark room from the first frame to
// the summary, the cards thrown out of the pack, one card at a time with its light). Server only: the Cards layout reads it and hands the answer to the
// provider, the opening mount reads it from there. Off by default ('1' or 'true' is on); off keeps today's opening exactly.
import { flagOn } from '@/lib/site/registry';

export interface Opening4Env {
  readonly NET_CARDS_OPENING4?: string | undefined;
}

export function opening4On(env: Opening4Env = process.env as Opening4Env): boolean {
  return flagOn(env.NET_CARDS_OPENING4);
}
