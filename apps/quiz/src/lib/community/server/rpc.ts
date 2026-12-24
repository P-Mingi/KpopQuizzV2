// COMMUNITY-1: the typed caller of the `cm_*` RPCs (docs/community/CONTRACT.md section 4 and 5). Server only. Lane A (CMA) owns it.
//
//   service role  every write RPC, staff reads, cron   (createServiceRoleClient: the grant of 11.3, never the browser)
//   user client   cm_history, cm_viewer_state, cm_my_notice ... (auth.uid() decides; cookies of the request)
//   anon client   the public reads (cm_post_comments, cm_request_board ...)
//
// `cm:<code>` raised by SQL (`raise exception 'cm:slow_mode' using detail = '{"retry_after":12}'`) comes back as a CmError.
// A missing function or table (the SQL is not applied yet) is `not_live`: readers fail closed, like `isMissingTable` in v12.
// A test, or local development with COMMUNITY_FAKE=1, runs the same calls against the fake store (never in a production build).
// The Supabase modules are imported lazily so unit tests import this file without Next.

import { CmError, ERROR_SPECS, isCmErrorCode } from '../types';

import type { AnyRpcArgs, AnyRpcName, AnyRpcResult, CmClient, CmErrorBody, CmIdentity } from '../contract.types';
import type { CmErrorCode, CmErrorField } from '../types';
import type { FakeCommunity } from '../fake-store';

// ---------------------------------------------------------------------------------------------
// Errors

interface PgLikeError { message?: string | null; details?: string | null; hint?: string | null; code?: string | null }

const FIELD_KEYS = new Set<string>(['retry_after', 'until', 'rule', 'reason', 'care', 'notice', 'current', 'missing', 'limit']);

/** Parses the DETAIL of a raised exception: a JSON object whose keys are the extra fields of the error. Anything else is ignored. */
export function parseDetail(details: string | null | undefined): Partial<Record<CmErrorField, unknown>> {
  if (!details) return {};
  try {
    const v: unknown = JSON.parse(details);
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([k]) => FIELD_KEYS.has(k))) as Partial<Record<CmErrorField, unknown>>;
  } catch {
    return {};
  }
}

/** Maps what supabase-js returns for a failed `.rpc()` to the contract's error. */
export function mapCmError(e: PgLikeError | null | undefined): CmError {
  const message = e?.message ?? '';
  const m = /^cm:([a-z0-9_]+)$/.exec(message);
  if (m && isCmErrorCode(m[1]!)) return new CmError(m[1], parseDetail(e?.details));
  if (e?.code === '42501') return new CmError('permission_denied');
  // 42883 undefined function, 42P01 undefined table, PGRST202 / PGRST205 not in the schema cache: the SQL is not applied (yet).
  if (e?.code === '42883' || e?.code === '42P01' || e?.code === 'PGRST202' || e?.code === 'PGRST205') return new CmError('not_live');
  return new CmError('internal');
}

/** The HTTP answer of an error: status and the JSON body of CONTRACT.md section 5. Unknown errors are 500 `internal`, with no detail. */
export function errorAnswer(err: unknown): { status: number; body: CmErrorBody } {
  const e = err instanceof CmError ? err : new CmError('internal');
  const spec = ERROR_SPECS[e.code];
  const body: CmErrorBody = { error: e.code };
  for (const k of spec.fields) {
    const v = e.fields[k];
    if (v === undefined || v === null) continue;
    (body as unknown as Record<string, unknown>)[k] = v;
  }
  return { status: spec.status, body };
}

/** The reverse, for a client that reads a route answer (tests of the routes, the islands). */
export function codeOfBody(body: unknown): CmErrorCode | null {
  const c = (body as { error?: unknown } | null)?.error;
  return typeof c === 'string' && isCmErrorCode(c) ? c : null;
}

// ---------------------------------------------------------------------------------------------
// Backends

let injected: FakeCommunity | null = null;
let shared: FakeCommunity | null = null;

/** A test injects a store (and clears it with null). Never used by production code. */
export function useFakeCommunity(store: FakeCommunity | null): void { injected = store; }

function fakeWanted(): boolean {
  return injected !== null || (process.env.COMMUNITY_FAKE === '1' && process.env.NODE_ENV !== 'production');
}

/** The store local development shares between requests (a module singleton, empty at start). */
export async function sharedFakeCommunity(): Promise<FakeCommunity> {
  if (injected) return injected;
  if (!shared) shared = new (await import('../fake-store')).FakeCommunity();
  return shared;
}

/** The fake store when a test injected one (or local development asked for it), else null: for the few server reads that are not an RPC (ads-minor.ts). */
export async function fakeCommunityIfWanted(): Promise<FakeCommunity | null> {
  return fakeWanted() ? sharedFakeCommunity() : null;
}

async function supabaseFor(identity: CmIdentity): Promise<{ rpc: (name: string, args: unknown) => PromiseLike<{ data: unknown; error: PgLikeError | null }> }> {
  const mod = await import('@/lib/supabase/server');
  if (identity.kind === 'service') return mod.createServiceRoleClient() as never;
  if (identity.kind === 'user') return (await mod.createServerClient()) as never;
  return mod.createPublicReadClient() as never;
}

/**
 * The client of one identity. `cmRpc({ kind: 'service' }).call('cm_send', {...})` is typed from `CmRpcMap`.
 * `user` means "the request's own session": the id is only for the fake store; the real client reads the cookies.
 */
export function cmRpc(identity: CmIdentity): CmClient {
  return {
    async call<N extends AnyRpcName>(name: N, args: AnyRpcArgs<N>): Promise<AnyRpcResult<N>> {
      if (fakeWanted()) return (await sharedFakeCommunity()).client(identity).call(name, args);
      const db = await supabaseFor(identity);
      const { data, error } = await db.rpc(name, args as unknown);
      if (error) throw mapCmError(error);
      return data as AnyRpcResult<N>;
    },
  };
}

export const cmService = (): CmClient => cmRpc({ kind: 'service' });
export const cmUser = (id: string): CmClient => cmRpc({ kind: 'user', id });
export const cmAnon = (): CmClient => cmRpc({ kind: 'anon' });

/** The refusals of an appointment that depend on the person who would be appointed. */
const ABOUT_THE_PERSON: ReadonlySet<string> = new Set(['not_eligible', 'not_member', 'not_onboarded', 'no_stamp', 'not_found', 'team_account']);

/**
 * A refusal to appoint someone to the staff, as the staff screens may know it. The appointment answers one generic refusal: whatever depends on the person (an approved
 * application, the checks on the account, the number of spaces) reads the same, for every role: the same code, the same body, no field. The detail stays in the database.
 * Any other error (the space, the role asked, the rank of the actor) passes through unchanged.
 */
export function plainRefusal(e: unknown): unknown {
  return e instanceof CmError && ABOUT_THE_PERSON.has(e.code) ? new CmError('not_eligible') : e;
}
