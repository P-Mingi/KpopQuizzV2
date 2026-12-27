// AD-2: the undo list goes to the admin's browser and comes back, so it is signed: HMAC over the steps, the admin and the time of the
// action, valid 15 minutes. The key is derived from ADMIN_RELAY_SECRET under its own label (never the relay's key itself), never logged.
// Server only.
import { createHmac, timingSafeEqual } from 'node:crypto';

import { relaySecret } from './discord-relay';

export const UNDO_TTL_MS = 15 * 60_000;
const LABEL = 'admin-queue-undo|v1';
const MAX_TOKEN = 200_000;
const SKEW_MS = 60_000;

type Env = Readonly<Record<string, string | undefined>>;

const sign = (secret: string, body: string): Buffer => createHmac('sha256', createHmac('sha256', secret).update(LABEL).digest()).update(body).digest();

/** Null without the key (then there is no undo) or without a step. */
export function signUndo(steps: readonly unknown[], adminId: string, at: string, env: Env = process.env): string | null {
  const secret = relaySecret(env);
  if (!secret || steps.length === 0) return null;
  const body = Buffer.from(JSON.stringify({ at, by: adminId, steps })).toString('base64url');
  return `${body}.${sign(secret, body).toString('base64url')}`;
}

/** The steps and the action's time of a token this server signed for this admin less than 15 minutes ago, else null. */
export function openUndo(token: unknown, adminId: string, now: number = Date.now(), env: Env = process.env): { at: string; steps: unknown } | null {
  const secret = relaySecret(env);
  if (!secret || typeof token !== 'string' || token.length > MAX_TOKEN) return null;
  const [body, mac, more] = token.split('.');
  if (!body || !mac || more !== undefined) return null;
  const want = sign(secret, body);
  const got = Buffer.from(mac, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { at?: unknown; by?: unknown; steps?: unknown };
    if (typeof data.at !== 'string' || data.by !== adminId) return null;
    const age = now - Date.parse(data.at);
    return age >= -SKEW_MS && age <= UNDO_TTL_MS ? { at: data.at, steps: data.steps } : null;
  } catch {
    return null;
  }
}
