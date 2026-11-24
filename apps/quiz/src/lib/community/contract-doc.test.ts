// COMMUNITY-1: docs/community/CONTRACT.md and the code that proves it cannot drift. Every runtime table of contract.types.ts
// and types.ts is compared with the document: RPC names, parameters and grants, error codes and statuses, routes, tables,
// events, closed lists, flags. Lane A (CMA).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { O1_FLAGS } from '@/lib/site/registry';

import { CM_RPC_GRANTS, CM_RPC_PARAMS, CM_ROUTES, CM_TABLES, RT_TOPIC_OF } from './contract.types';
import { CASES } from './contract-cases';
import { FakeCommunity } from './fake-store';
import {
  ACTIONS, CM_ERRORS, CM_NOTIFICATION_TYPES, FLAIRS, HIT_CATEGORIES, HIT_CHANNELS, MOD_ACT_ACTIONS, REACTIONS, REPORT_REASONS, REPORT_REASON_TEXT, RESERVED_SLUGS,
  RESTRICTING_ACTIONS, ROUTE_ONLY_ERRORS, RT_CHANNEL_EVENTS, RT_USER_EVENTS, RULE_CODES, SLOW_MODE_VALUES,
} from './types';

const DOC = readFileSync(fileURLToPath(new URL('../../../../../docs/community/CONTRACT.md', import.meta.url)), 'utf8');
const section = (n: number): string => {
  const m = new RegExp(`^## ${n}\\. .*$`, 'm').exec(DOC);
  const next = new RegExp(`^## ${n + 1}\\. `, 'm').exec(DOC);
  if (!m) throw new Error(`section ${n} missing`);
  return DOC.slice(m.index, next ? next.index : undefined);
};
const names = <T extends string>(o: Record<T, unknown>): T[] => Object.keys(o) as T[];

describe('CONTRACT.md against the code', () => {
  it('section 4 has one entry per RPC, with the exact parameters and the grant', () => {
    const s4 = section(4);
    const entries = [...s4.matchAll(/^#### `([a-z_]+)`\n\nSQL: `([a-z_]+)\(([^`]*)\)`  \nGrant: ([^\n]+?)  \n/gm)];
    expect(entries.map((e) => e[1]).sort()).toEqual(names(CM_RPC_PARAMS).sort());
    expect(names(CM_RPC_GRANTS).sort()).toEqual(names(CM_RPC_PARAMS).sort());
    for (const e of entries) {
      const name = e[1] as keyof typeof CM_RPC_PARAMS;
      expect(e[2], name).toBe(name);
      const params = e[3]!.split(',').map((p) => p.trim().split(' ')[0]!).filter(Boolean);
      expect(params, name).toEqual([...CM_RPC_PARAMS[name]]);
      const grant = CM_RPC_GRANTS[name];
      expect(e[4], name).toBe(grant === 'service' ? 'service role' : grant === 'authenticated' ? 'authenticated' : 'anon, authenticated');
    }
    expect(DOC).toContain(`${entries.length} functions`);
  });

  it('the fake store implements every RPC', () => {
    const store = new FakeCommunity() as unknown as Record<string, unknown>;
    for (const n of names(CM_RPC_PARAMS)) expect(typeof store[`rpc_${n}`], n).toBe('function');
  });

  it('section 5 lists every error code with its status and the route-only ones', () => {
    const s5 = section(5);
    const rows = [...s5.matchAll(/^\| `([a-z_0-9]+)` \| (\d{3}) \| ([^|]*) \| ([^|]*) \|$/gm)];
    expect(rows.map((r) => r[1]).sort()).toEqual(names(CM_ERRORS).sort());
    for (const r of rows) {
      const spec = CM_ERRORS[r[1] as keyof typeof CM_ERRORS];
      expect(Number(r[2]), r[1]).toBe(spec.status);
      const fields = [...r[3]!.matchAll(/`([a-z_]+)`/g)].map((m) => m[1]);
      expect(fields, r[1]).toEqual([...spec.fields]);
      expect(r[4]!.startsWith('the route'), r[1]).toBe((ROUTE_ONLY_ERRORS as readonly string[]).includes(r[1]!));
    }
  });

  it('section 6 prints every route once', () => {
    const s6 = section(6);
    for (const r of CM_ROUTES) {
      expect(s6, r.path).toContain(`| ${r.method.join(', ')} | \`${r.path}\` | ${r.who} | ${r.flag} | ${r.lane} |`);
      for (const rpc of r.rpcs) expect(CM_RPC_PARAMS, `${r.path} uses ${rpc}`).toHaveProperty(rpc);
    }
    for (const p of ['/api/community/me/prefs', '/api/community/rules/accept', '/api/community/onboard', '/api/community/mod/gifs/block', '/api/community/gifs/search', '/api/community/gifs/trending']) {
      expect(CM_ROUTES.some((r) => r.path === p), p).toBe(true);
    }
  });

  it('section 2 lists exactly the tables of CM_TABLES', () => {
    const s2 = section(2);
    const found = [...s2.matchAll(/^\| (?:\*\*new\*\* )?`(cm_[a-z_]+)` \|/gm)].map((m) => m[1]);
    expect(found.sort()).toEqual([...CM_TABLES].sort());
  });

  it('the closed lists, events, reasons, actions and slugs are all in the document', () => {
    for (const a of ACTIONS) expect(section(9), a).toContain(`| \`${a}\` |`);
    for (const r of REPORT_REASONS) expect(section(9), r).toContain(`| \`${r}\` | ${REPORT_REASON_TEXT[r]} |`);
    for (const s of RESERVED_SLUGS) expect(section(9), s).toContain(`\`${s}\``);
    for (const e of [...RT_CHANNEL_EVENTS, ...RT_USER_EVENTS]) expect(section(7), e).toContain(`\`${e}\``);
    for (const e of Object.keys(RT_TOPIC_OF)) expect(RT_TOPIC_OF).toHaveProperty(e);
    for (const x of [...REACTIONS, ...RULE_CODES.filter((c) => c === 'LAW'), ...HIT_CATEGORIES, ...HIT_CHANNELS, ...CM_NOTIFICATION_TYPES]) expect(DOC, x).toContain(`\`${x}\``);
    for (const t of Object.values(FLAIRS).flat()) expect(section(9), t).toContain(t);
    for (const s of SLOW_MODE_VALUES) expect(section(1), String(s)).toContain(String(s));
    expect(ACTIONS.length).toBe(43);
    expect(MOD_ACT_ACTIONS.every((a) => (ACTIONS as readonly string[]).includes(a))).toBe(true);
    expect(RESTRICTING_ACTIONS.every((a) => (ACTIONS as readonly string[]).includes(a))).toBe(true);
    expect(REPORT_REASONS.length).toBe(13);
  });

  it('section 12 names the flags of O1_FLAGS and the secret', () => {
    const s12 = section(12);
    for (const f of O1_FLAGS.filter((x) => x.name.includes('NET_COMMUNITY'))) expect(s12, f.name).toContain(`\`${f.name}\``);
    expect(s12).toContain('`KLIPY_API_KEY`');
  });

  it('section 13 states the number of shared cases', () => {
    expect(section(13)).toContain(`(${CASES.length} cases)`);
  });

  it('no em dash, en dash, ellipsis character or emoji in the contract text or the visible copy of the contract', () => {
    const bad = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}${String.fromCharCode(0x2026)}]|\\p{Extended_Pictographic}`, 'u');
    expect(bad.test(DOC)).toBe(false);
    for (const t of Object.values(REPORT_REASON_TEXT)) expect(bad.test(t), t).toBe(false);
  });
});
