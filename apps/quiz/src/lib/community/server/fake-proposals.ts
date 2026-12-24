// CM-7: an in-memory twin of the five space proposal functions (CM-07-space-proposal.sql, private). Route and console tests use it through `useProposalRpc`; cm07.test.ts runs the same
// scenario on this and on the SQL (PGlite) and compares the answers, so the two cannot drift. Same order of checks, same error codes, same limits.

import { CmError } from '../types';

export interface FakeProposalWorld {
  /** User ids of the owner and global admins (`cm_global_role` is not null). */
  staff: ReadonlySet<string>;
  /** Fans who may ask (`cm_voter_block` is null). */
  eligible: ReadonlySet<string>;
  handles: Readonly<Record<string, string>>;
  /** Group names per site, and the names of the open spaces per site. */
  groups: Readonly<Record<string, readonly string[]>>;
  openSpaces: Readonly<Record<string, readonly string[]>>;
  now?: () => number;
}
interface Row { id: number; site: string; user: string; name: string; why: string; rules: string[]; known: string | null; flagged: boolean; status: 'pending' | 'opened' | 'declined'; code: string | null; at: number }

const SITES = ['kpop', 'anime', 'hub'];
const CODES = ['not_allowed', 'about_one_person', 'meetups', 'not_busy_yet', 'duplicate', 'other'];
const squash = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim();
const iso = (ms: number): string => new Date(ms).toISOString();

export class FakeProposals {
  rows: Row[] = [];
  private next = 1;
  constructor(private w: FakeProposalWorld) {}
  private now = (): number => (this.w.now ? this.w.now() : Date.now());
  /** Moves every row back in time (like the SQL driver's advance). */
  age(ms: number): void { for (const r of this.rows) r.at -= ms; }

  async rpc(name: string, a: Record<string, unknown>): Promise<unknown> {
    switch (name) {
      case 'cm_space_propose': return this.propose(a);
      case 'cm_space_proposals_mine': return this.mine(a);
      case 'cm_space_proposal_queue': return this.queue(a);
      case 'cm_space_proposal_decide': return this.decide(a);
      case 'cm_space_proposal_purge': return this.purge();
      default: throw new CmError('not_live');
    }
  }

  private propose(a: Record<string, unknown>): unknown {
    const actor = String(a.p_actor); const site = String(a.p_site);
    if (!this.w.eligible.has(actor)) throw new CmError('not_eligible');
    if (!SITES.includes(site)) throw new CmError('bad_shape');
    const name = squash(a.p_name); const why = squash(a.p_why);
    if (name.length < 2 || name.length > 60 || why.length < 10 || why.length > 140) throw new CmError('bad_shape');
    const raw = a.p_rules;
    if (!Array.isArray(raw) || raw.length > 3) throw new CmError('bad_shape');
    const rules: string[] = [];
    for (const r of raw) { const t = squash(r); if (t === '') continue; if (t.length > 80) throw new CmError('bad_shape'); rules.push(t); }
    if (rules.length === 0) throw new CmError('bad_shape');
    const have = this.rows.find((r) => r.user === actor && r.site === site && r.status === 'pending' && r.name.toLowerCase() === name.toLowerCase());
    if (have) return { id: have.id, status: have.status, created: false, created_at: iso(have.at), known_name: have.known };
    if (this.rows.filter((r) => r.user === actor && r.site === site && r.status === 'pending').length >= 3) throw new CmError('rate_limited');
    if (this.rows.filter((r) => r.user === actor && r.at > this.now() - 86_400_000).length >= 2) throw new CmError('rate_limited');
    if ((this.w.openSpaces[site] ?? []).some((n) => n.toLowerCase() === name.toLowerCase())) throw new CmError('has_open_space');
    const known = (this.w.groups[site] ?? []).find((g) => g.trim().toLowerCase() === name.toLowerCase()) ?? null;
    const row: Row = { id: this.next++, site, user: actor, name, why, rules, known, flagged: a.p_flagged === true, status: 'pending', code: null, at: this.now() };
    this.rows.push(row);
    return { id: row.id, status: 'pending', created: true, created_at: iso(row.at), known_name: known };
  }

  private mine(a: Record<string, unknown>): unknown {
    const site = String(a.p_site);
    if (!SITES.includes(site)) throw new CmError('bad_shape');
    return this.rows.filter((r) => r.user === a.p_user && r.site === site).sort((x, y) => y.at - x.at || y.id - x.id).slice(0, 20)
      .map((r) => ({ id: r.id, name: r.name, status: r.status, decline_code: r.code, created_at: iso(r.at) }));
  }

  private queue(a: Record<string, unknown>): unknown {
    if (!this.w.staff.has(String(a.p_actor))) throw new CmError('forbidden');
    const site = String(a.p_site); const status = String(a.p_status ?? 'pending');
    if (!SITES.includes(site) || !['pending', 'opened', 'declined'].includes(status)) throw new CmError('bad_shape');
    const limit = Math.min(Math.max(Number(a.p_limit ?? 50), 1), 100);
    return this.rows.filter((r) => r.site === site && r.status === status).sort((x, y) => x.at - y.at || x.id - y.id).slice(0, limit)
      .map((r) => ({ id: r.id, name: r.name, why: r.why, rules: r.rules, flagged: r.flagged, status: r.status, decline_code: r.code, author: this.w.handles[r.user] ?? null, known: r.known !== null, created_at: iso(r.at) }));
  }

  private decide(a: Record<string, unknown>): unknown {
    if (!this.w.staff.has(String(a.p_actor))) throw new CmError('forbidden');
    const status = String(a.p_status); const reason = a.p_reason === null || a.p_reason === undefined ? null : String(a.p_reason);
    if (status !== 'opened' && status !== 'declined') throw new CmError('bad_shape');
    if (status === 'declined' && (reason === null || !CODES.includes(reason))) throw new CmError('bad_shape');
    const row = this.rows.find((r) => r.id === Number(a.p_id));
    if (!row) throw new CmError('not_found');
    if (row.status !== 'pending') throw new CmError('action_invalid');
    row.status = status; row.code = status === 'declined' ? reason : null;
    return { id: row.id, status, decline_code: row.code };
  }

  private purge(): number {
    const t = this.now();
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => !((r.status !== 'pending' && r.at < t - 180 * 86_400_000) || r.at < t - 365 * 86_400_000));
    return before - this.rows.length;
  }
}
