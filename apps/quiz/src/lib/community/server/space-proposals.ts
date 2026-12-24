// CM-7: Request a space. POST /api/community/space-proposals (send a proposal) and GET (the fan's own list).
// The text (name, why, up to 3 rules) goes through the filter like any comment before it is saved; a blocked text is the filter's own 422 and nothing is stored. A held or flagged
// verdict does not stop the proposal (the team reads every one) but marks it `flagged` for the queue. The database function (CM-07-space-proposal.sql, private, applied by the owner)
// checks who may ask, the limits and the shape. After the answer, one private Discord alert goes out with NO text: the name of the group when the fan's name is one of our groups,
// else "custom name" (docs/community/moderation/DISCORD.md). Flag off: 404 (route()). Signed out: 401. A missing SQL function is a 503 not_live, never a made-up answer.

import { SITE } from '@/lib/site/registry';

import { CmError } from '../types';

import { modAlert } from './discord';
import { arr, obj, str } from './shape';
import { cmService } from './rpc';
import { guardText } from './writes';

import type { RouteCtx } from './route';

export const proposalBody = obj({ name: str(2, 60), why: str(10, 140), rules: arr(str(0, 80), 1, 3) });
export type ProposalBody = NonNullable<ReturnType<typeof proposalBody>>;

export type ProposalStatus = 'pending' | 'opened' | 'declined';
export interface ProposalSent { id: number; status: ProposalStatus; created: boolean; created_at: string; known_name: string | null }
export interface ProposalMine { id: number; name: string; status: ProposalStatus; decline_code: string | null; created_at: string }

type Rpc = (name: string, args: Record<string, unknown>) => Promise<unknown>;
let rpc: Rpc | null = null;
/** A test replaces the database call (null restores it). The functions are outside the typed RPC map on purpose: their SQL file is private and not yet applied. */
export function useProposalRpc(fn: Rpc | null): void { rpc = fn; }
export const proposalRpc: Rpc = (name, args) => (rpc ?? ((n, a) => (cmService() as unknown as { call(n: string, a: unknown): Promise<unknown> }).call(n, a)))(name, args);

function siteOrigin(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ?? `https://${SITE.domain}`;
}

const isSent = (v: unknown): v is ProposalSent =>
  typeof v === 'object' && v !== null && typeof (v as ProposalSent).id === 'number' && ['pending', 'opened', 'declined'].includes((v as ProposalSent).status)
  && typeof (v as ProposalSent).created === 'boolean' && typeof (v as ProposalSent).created_at === 'string';

export async function sendProposal(c: RouteCtx<ProposalBody>): Promise<unknown> {
  const rules = c.body.rules.map((r) => r.trim()).filter((r) => r !== '');
  if (rules.length === 0) throw new CmError('bad_shape');
  // Each text goes through the filter on its own, so the refusal points at the right field. The first block ends the call: nothing is saved.
  let flagged = false;
  for (const text of [c.body.name, c.body.why, ...rules]) {
    const g = await guardText(c, { spaceId: null, text, channel: 'comment' });
    if ('response' in g) return g.response;
    if (g.hold !== null || g.flag !== null || g.care) flagged = true;
  }
  const out = await proposalRpc('cm_space_propose', { p_actor: c.user!.id, p_site: c.site, p_name: c.body.name, p_why: c.body.why, p_rules: rules, p_flagged: flagged });
  if (!isSent(out)) throw new CmError('internal');
  // Only a NEW proposal rings Discord (a second send of the same name is the same proposal). The name is the group's own, never the fan's text.
  if (out.created) modAlert('space_request', { space: out.known_name ?? 'custom name', site: c.site }, siteOrigin());
  return { id: out.id, status: out.status, created: out.created, created_at: out.created_at };
}

export async function listMine(c: RouteCtx<undefined>): Promise<{ proposals: ProposalMine[] }> {
  const out = await proposalRpc('cm_space_proposals_mine', { p_user: c.user!.id, p_site: c.site });
  if (!Array.isArray(out)) throw new CmError('internal');
  return { proposals: out.filter((r): r is ProposalMine => typeof r === 'object' && r !== null && typeof (r as ProposalMine).id === 'number' && typeof (r as ProposalMine).name === 'string') };
}
