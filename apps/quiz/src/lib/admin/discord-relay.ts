// AD-7 bis: the signed request of the test button. The panel lives on the hub deployment, the webhooks on kpopquiz: the hub asks
// kpopquiz with an HMAC over the room and the time, under ADMIN_RELAY_SECRET (set by the owner on both). Five minutes of validity,
// compared in constant time. Neither the secret nor a signature is ever written to a log. Server only.
import { createHmac, timingSafeEqual } from 'node:crypto';

import { netOrigin } from '@/lib/site/registry';

import { TEST_WORDS, type TestOutcome } from './discord-rooms';
import { isRoom, type Room } from './switches';

export const RELAY_PATH = '/api/discord-test-relay';
const WINDOW_MS = 5 * 60_000;
const MIN_SECRET = 16;

/** The shared key, or null: unset or too short to be one. */
export function relaySecret(env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  const s = env['ADMIN_RELAY_SECRET'];
  return s && s.length >= MIN_SECRET ? s : null;
}

export function signRelay(secret: string, channel: Room, ts: number): string {
  return createHmac('sha256', secret).update(`discord-test.${channel}.${ts}`).digest('hex');
}

/** The room of a request body signed less than five minutes ago, else null. */
export function verifyRelay(secret: string, body: unknown, now: number = Date.now()): Room | null {
  if (typeof body !== 'object' || body === null) return null;
  const { channel, ts, sig } = body as Record<string, unknown>;
  if (!isRoom(channel) || typeof ts !== 'number' || !Number.isSafeInteger(ts) || typeof sig !== 'string') return null;
  if (Math.abs(now - ts) > WINDOW_MS) return null;
  const want = Buffer.from(signRelay(secret, channel, ts));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? channel : null;
}

/** Asks kpopquiz to send one test message to the room. Never throws. */
export async function askRelay(channel: Room, env: Readonly<Record<string, string | undefined>> = process.env, send: typeof fetch = fetch): Promise<TestOutcome> {
  const secret = relaySecret(env);
  if (!secret) return 'relay_not_configured';
  const ts = Date.now();
  try {
    const res = await send(`${netOrigin('kpop', env)}${RELAY_PATH}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ channel, ts, sig: signRelay(secret, channel, ts) }),
    });
    const answer = (await res.json()) as { outcome?: unknown };
    return typeof answer.outcome === 'string' && Object.hasOwn(TEST_WORDS, answer.outcome) ? (answer.outcome as TestOutcome) : 'unavailable';
  } catch {
    return 'unavailable';
  }
}
