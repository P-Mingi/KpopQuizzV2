// AUTOMOD-1b round 3: the pair matcher behind families3.ts and grooming3.ts. A template is a field of a per-language lexicon, or two nodes that
// lie within `k` characters of each other (either order, not overlapping), or one of several nodes. Every field is found once in the text
// (one small regex per language and field, run when a template needs it, and one union regex per script and field as a gate), then the pairs
// are decided on the spans: a few small scans per text instead of one huge regex with nested lazy gaps (AM1-08).

import { allMatches, pick, SHARED_INDEX } from './anchors';
import { foldLookalikes } from './confusables';
import { germanTolerant } from './normalise';

import type { Gated, Probe } from './anchors';

export type PairScript = 'latin' | 'hangul' | 'cjk' | 'thai' | 'cyrillic' | 'arabic';
export type Node<K extends string> = K | { a: Node<K>; b: Node<K>; k: number } | { or: Array<Node<K>> };
export const pair = <K extends string>(a: Node<K>, b: Node<K>, k: number): Node<K> => ({ a, b, k });

export interface Span {
  s: number;
  e: number;
}

const EDGE_L = '(?<![a-z0-9\\u00c0-\\u024f])';
const EDGE_R = '(?![a-z0-9\\u00c0-\\u024f])';
const bare = (src: string): string => src.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').replace(/\u0e33/g, '\u0e32').replace(/[\u0400-\u04ff]+/g, foldLookalikes);

/** One lexicon entry of one field as a regex: a left edge for the scripts with spaces, a right edge for Latin only (other words take endings). */
export function fieldRegex(script: PairScript, src: string): RegExp {
  const body = bare(script === 'latin' ? germanTolerant(src) : src).replace(/_\?/g, '\\s*').replace(/_/g, '\\s+');
  const wrapped = script === 'latin' ? `${EDGE_L}(?:${body})${EDGE_R}` : script === 'cjk' || script === 'thai' ? `(?:${body})` : `${EDGE_L}(?:${body})`;
  return new RegExp(wrapped, 'gu');
}

export const SCRIPT_HAS: Record<PairScript, RegExp> = {
  latin: /[a-z]/,
  hangul: /[가-힣]/,
  cjk: /[\u3040-\u30ff\u3400-\u9fff]/,
  thai: /[\u0e00-\u0e7f]/,
  cyrillic: /[\u0400-\u04ff]/,
  arabic: /[\u0600-\u06ff]/,
};

export interface LexEntry<K extends string> {
  script: PairScript;
  fields: Partial<Record<K, string>>;
}

export class PairMatcher<K extends string> {
  private readonly compiled: Array<{ script: PairScript; re: Partial<Record<K, RegExp>> }>;
  private readonly union: Record<PairScript, Partial<Record<K, RegExp>>> = { latin: {}, hangul: {}, cjk: {}, thai: {}, cyrillic: {}, arabic: {} };
  /** AUTOMOD-PERF: each union regex with its anchors (anchors.ts). Only its yes or no is read, so the alternatives that cannot match are left out. */
  private readonly index = SHARED_INDEX;
  private readonly gates: Record<PairScript, Partial<Record<K, Gated>>> = { latin: {}, hangul: {}, cjk: {}, thai: {}, cyrillic: {}, arabic: {} };

  constructor(entries: ReadonlyArray<LexEntry<K>>) {
    this.compiled = entries.map((x) => {
      const re: Partial<Record<K, RegExp>> = {};
      for (const key of Object.keys(x.fields) as K[]) re[key] = fieldRegex(x.script, x.fields[key]!);
      return { script: x.script, re };
    });
    for (const script of Object.keys(this.union) as PairScript[]) {
      const of = entries.filter((x) => x.script === script);
      const keys = new Set<K>();
      for (const x of of) for (const k of Object.keys(x.fields) as K[]) keys.add(k);
      for (const key of keys) {
        const u = fieldRegex(script, of.map((x) => x.fields[key]).filter((v): v is string => !!v).join('|'));
        this.union[script][key] = u;
        this.gates[script][key] = this.index.gated(u);
      }
    }
  }

  private possible(node: Node<K>, script: PairScript, text: string, memo: Map<string, boolean>, open: Probe): boolean {
    if (typeof node === 'string') {
      const key = `${script}:${node}`;
      const hit = memo.get(key);
      if (hit !== undefined) return hit;
      const g = this.gates[script][node];
      const u = g ? pick(open, g) : null;
      let ok = false;
      if (u) {
        u.lastIndex = 0;
        ok = u.test(text);
        u.lastIndex = 0;
      }
      memo.set(key, ok);
      return ok;
    }
    if ('or' in node) return node.or.some((n2) => this.possible(n2, script, text, memo, open));
    return this.possible(node.a, script, text, memo, open) && this.possible(node.b, script, text, memo, open);
  }

  private spans(node: Node<K>, text: string, re: Partial<Record<K, RegExp>>, memo: Map<string, Span[]>): Span[] {
    if (typeof node === 'string') {
      const hit = memo.get(node);
      if (hit) return hit;
      const found: Span[] = [];
      const r0 = re[node];
      if (r0) {
        r0.lastIndex = 0;
        for (const m of allMatches(r0, text)) if (m[0]) found.push({ s: m.index ?? 0, e: (m.index ?? 0) + m[0].length });
      }
      memo.set(node, found);
      return found;
    }
    if ('or' in node) return node.or.flatMap((n2) => this.spans(n2, text, re, memo));
    const sa = this.spans(node.a, text, re, memo);
    if (!sa.length) return [];
    const sb = this.spans(node.b, text, re, memo);
    if (!sb.length) return [];
    const out: Span[] = [];
    // Two single words never overlap; a span built of two nodes may hold the word of the third ("threat, wait, school" in one order or another).
    const composite = typeof node.a !== 'string' || typeof node.b !== 'string';
    for (const x of sa) {
      for (const y of sb) {
        const gap = y.s >= x.e ? y.s - x.e : x.s >= y.e ? x.s - y.e : composite ? 0 : -1;
        if (gap >= 0 && gap <= node.k) out.push({ s: Math.min(x.s, y.s), e: Math.max(x.e, y.e) });
      }
    }
    return out;
  }

  /** Every span where a template holds, per template index. */
  run(text: string, templates: ReadonlyArray<Node<K>>): Array<{ template: number; span: Span }> {
    const out: Array<{ template: number; span: Span }> = [];
    const seen = new Set<string>();
    const gate = new Map<string, boolean>();
    const open = this.index.probe(text);
    for (const c of this.compiled) {
      if (!SCRIPT_HAS[c.script].test(text)) continue;
      const memo = new Map<string, Span[]>();
      for (let t = 0; t < templates.length; t++) {
        if (!this.possible(templates[t]!, c.script, text, gate, open)) continue;
        for (const sp of this.spans(templates[t]!, text, c.re, memo)) {
          const key = `${t}:${sp.s}:${sp.e}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ template: t, span: sp });
        }
      }
    }
    return out;
  }
}
