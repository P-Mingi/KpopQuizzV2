// AUTOMOD-PERF: the anchors of a compiled regex, derived from its source, never typed by hand.
//
// A regex is read as the ordered list of its leaf alternatives: the top-level alternation, and in each branch the alternation of the first group
// that only assertions and plain characters precede (one way to match those, so `Z(?:a|b)S` is `ZaS|ZbS`, the very same matches in the same order).
// The anchors of a leaf are literal pieces such that every match of the leaf contains at least one of them. A leaf without a piece of weight 3 (3
// characters, 2 for Hangul, kana, Han and Thai, the at sign alone) is weak. On a view (the very string the regex reads: folded, leet, closed gaps,
// so "1nsta" is tested where it reads "insta"), a strong leaf whose anchors are all absent cannot match anywhere, and an alternation gives exactly
// the matches of its other leaves, in the same order. A leaf also needs each of its other literal pieces (weight 2 is enough there: `ig` and `is`
// together), so a leaf whose anchor is in the view but not all its pieces cannot match either. So the engine runs, per view: the whole regex when
// one strong leaf may match, else the weak leaves when one of them may, else the weak leaves that need no piece at all, else nothing. The result is
// the same, only faster. The anchors a view holds are found in one pass over it (AnchorIndex.probe). Anything the parser does not fully follow (a flag that changes
// how letters match, a capturing group, a back reference, a syntax it does not know) makes the regex run whole: in doubt, it runs.

type Strs = Set<string>;
interface Info {
  /** Every string the node can match, when finite and small; null otherwise. */
  readonly exact: Strs | null;
  /** A necessary condition: every match contains one of these strings; null = none known. */
  readonly req: readonly string[] | null;
  /** A zero-width assertion (^, $, \b, look-arounds): transparent between literal pieces. */
  readonly zero: boolean;
}

type Node =
  | { t: 'seq'; s: number; e: number; items: Node[] }
  | { t: 'alt'; s: number; e: number; alts: Node[] }
  | { t: 'group'; s: number; e: number; inner: Node; plain: boolean }
  | { t: 'quant'; s: number; e: number; node: Node; min: number; max: number }
  | { t: 'atom'; s: number; e: number; info: Info; lit: boolean; str?: string };

const EXACT_MAX = 48;
/** A condition of more pieces than this says little (most texts hold one) and costs much: it counts as none. */
const REQ_MAX = 128;
const NONE: Info = { exact: null, req: null, zero: false };
const ZERO: Info = { exact: new Set(['']), req: null, zero: true };

const WIDE = /[\u1100-\u11ff\u3040-\u30ff\u3130-\u318f\u3400-\u9fff\uac00-\ud7a3\uf900-\ufaff\u0e00-\u0e7f]/u;
/**
 * The weight of an anchor: a Latin, Cyrillic or Arabic character counts 1, a Hangul, kana, Han or Thai character 1.5 (so 2 of them are enough), and
 * the at sign 3 on its own (a handle: rare in chat talk, and the sign every handle rule needs).
 */
const WEIGHTS = new Map<string, number>();
export function anchorWeight(s: string): number {
  let w = WEIGHTS.get(s);
  if (w !== undefined) return w;
  w = 0;
  for (const c of s) w += c === '@' ? 3 : WIDE.test(c) ? 1.5 : 1;
  WEIGHTS.set(s, w);
  return w;
}
export const ANCHOR_MIN = 3;

const MINW = new WeakMap<readonly string[], number>();
function minWeight(xs: readonly string[]): number {
  let m = MINW.get(xs);
  if (m === undefined) {
    m = Infinity;
    for (const s of xs) m = Math.min(m, anchorWeight(s));
    MINW.set(xs, m);
  }
  return m;
}
/** A piece that holds another piece of the list adds nothing: the shorter one is in the text whenever the longer one is (short lists only). */
function lean(xs: readonly string[]): string[] {
  const uniq = [...new Set(xs)];
  if (uniq.length > 16) return uniq.sort();
  return uniq.filter((x) => !uniq.some((y) => y !== x && x.includes(y))).sort();
}
/** The better of two conditions: the one whose weakest piece is heavier, then the shorter list. */
function better(a: readonly string[] | null, b: readonly string[] | null): readonly string[] | null {
  if (!a || !a.length) return b && b.length ? b : null;
  if (!b || !b.length) return a;
  const wa = minWeight(a);
  const wb = minWeight(b);
  if (wa !== wb) return wa > wb ? a : b;
  return a.length <= b.length ? a : b;
}
function cross(a: Strs, b: Strs): Strs | null {
  if (a.size * b.size > EXACT_MAX) return null;
  const out = new Set<string>();
  for (const x of a) for (const y of b) out.add(x + y);
  return out;
}
const nonEmpty = (s: Strs): string[] | null => (s.has('') || !s.size ? null : [...s]);

// ---- parse --------------------------------------------------------------------------------------------------------------------------------
class Parser {
  i = 0;
  captures = false;
  constructor(private readonly src: string, private readonly unicode: boolean) {}
  private peek(k = 0): string | undefined { return this.src[this.i + k]; }
  private eat(): string {
    const c = this.src[this.i++];
    if (c === undefined) throw new Error('end');
    return c;
  }
  parse(): Node {
    const r = this.alternation();
    if (this.i !== this.src.length) throw new Error('trailing');
    return r;
  }
  private alternation(): Node {
    const s = this.i;
    const alts: Node[] = [this.sequence()];
    while (this.peek() === '|') {
      this.i++;
      alts.push(this.sequence());
    }
    return alts.length === 1 ? alts[0]! : { t: 'alt', s, e: this.i, alts };
  }
  private sequence(): Node {
    const s = this.i;
    const items: Node[] = [];
    while (this.i < this.src.length && this.peek() !== '|' && this.peek() !== ')') {
      const a = this.atom();
      const q = this.quantifier();
      const prev = items[items.length - 1];
      // Consecutive plain characters are one piece of text (a quantified character stays on its own).
      if (!q && a.t === 'atom' && a.str !== undefined && prev && prev.t === 'atom' && prev.str !== undefined) {
        const str = prev.str + a.str;
        items[items.length - 1] = { t: 'atom', s: prev.s, e: a.e, info: { exact: new Set([str]), req: null, zero: false }, lit: true, str };
        continue;
      }
      items.push(q ? { t: 'quant', s: a.s, e: this.i, node: a, min: q[0], max: q[1] } : a);
    }
    return { t: 'seq', s, e: this.i, items };
  }
  private quantifier(): [number, number] | null {
    const c = this.peek();
    let q: [number, number] | null = null;
    if (c === '?') q = [0, 1];
    else if (c === '*') q = [0, Infinity];
    else if (c === '+') q = [1, Infinity];
    else if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(this.src.slice(this.i, this.i + 24));
      if (!m) {
        if (this.unicode) throw new Error('lone brace');
        return null;
      }
      this.i += m[0].length - 1;
      q = [Number(m[1]), m[2] ? (m[3] ? Number(m[3]) : Infinity) : Number(m[1])];
    }
    if (!q) return null;
    this.i++;
    if (this.peek() === '?') this.i++;
    return q;
  }
  private lit(s: number, c: string): Node { return { t: 'atom', s, e: this.i, info: { exact: new Set([c]), req: null, zero: false }, lit: true, str: c }; }
  private atom(): Node {
    const s = this.i;
    const at = (info: Info): Node => ({ t: 'atom', s, e: this.i, info, lit: false });
    let c = this.eat();
    if (c === '^' || c === '$') return at(ZERO);
    if (c === '.') return at(NONE);
    if (c === '(') return this.group(s);
    if (c === '[') return at(this.klass());
    if (c === '\\') return this.escape(s);
    if (c === '*' || c === '+' || c === '?' || (c === '{' && this.unicode) || c === ')' || (c === ']' && this.unicode)) throw new Error(`bad ${c}`);
    if (this.unicode) {
      const cp = c.charCodeAt(0);
      if (cp >= 0xd800 && cp <= 0xdbff && /[\udc00-\udfff]/.test(this.peek() ?? '')) c += this.eat();
    }
    return this.lit(s, c);
  }
  private group(s: number): Node {
    let look = false;
    let plain = false;
    if (this.peek() === '?') {
      this.i++;
      const k = this.eat();
      if (k === ':') plain = true;
      else if (k === '=' || k === '!') look = true;
      else if (k === '<' && (this.peek() === '=' || this.peek() === '!')) {
        this.i++;
        look = true;
      } else if (k === '<') {
        this.captures = true;
        while (this.eat() !== '>') { /* the group name */ }
      } else throw new Error('group flag');
    } else this.captures = true;
    const inner = this.alternation();
    if (this.eat() !== ')') throw new Error('unclosed');
    if (look) return { t: 'atom', s, e: this.i, info: ZERO, lit: false };
    return { t: 'group', s, e: this.i, inner, plain };
  }
  private escape(s: number): Node {
    const at = (info: Info): Node => ({ t: 'atom', s, e: this.i, info, lit: false });
    const c = this.eat();
    if (c === 'b' || c === 'B') return at(ZERO);
    if ('dDsSwW'.includes(c)) return at(NONE);
    if ((c === 'p' || c === 'P') && this.unicode) {
      if (this.peek() === '{') while (this.eat() !== '}') { /* the property */ }
      return at(NONE);
    }
    if (/[1-9]/.test(c) || (c === 'k' && this.peek() === '<')) {
      this.captures = true; // a back reference
      return at(NONE);
    }
    return this.lit(s, this.literalEscape(c));
  }
  private literalEscape(c: string): string {
    switch (c) {
      case 'n': return '\n';
      case 't': return '\t';
      case 'r': return '\r';
      case 'f': return '\f';
      case 'v': return '\v';
      case '0': if (/\d/.test(this.peek() ?? '')) throw new Error('octal'); return '\0';
      case 'x': {
        const h = this.eat() + this.eat();
        if (!/^[0-9a-fA-F]{2}$/.test(h)) throw new Error('hex');
        return String.fromCharCode(parseInt(h, 16));
      }
      case 'u': {
        if (this.peek() === '{' && this.unicode) {
          this.i++;
          let h = '';
          while (this.peek() !== '}') h += this.eat();
          this.i++;
          return String.fromCodePoint(parseInt(h, 16));
        }
        const h = this.eat() + this.eat() + this.eat() + this.eat();
        if (!/^[0-9a-fA-F]{4}$/.test(h)) throw new Error('unicode');
        const unit = parseInt(h, 16);
        // A surrogate pair written as two escapes is one character under the u flag.
        if (this.unicode && unit >= 0xd800 && unit <= 0xdbff && this.peek() === '\\' && this.peek(1) === 'u') {
          const save = this.i;
          this.i += 2;
          const l = this.eat() + this.eat() + this.eat() + this.eat();
          const lo = parseInt(l, 16);
          if (/^[0-9a-fA-F]{4}$/.test(l) && lo >= 0xdc00 && lo <= 0xdfff) return String.fromCharCode(unit, lo);
          this.i = save;
        }
        return String.fromCharCode(unit);
      }
      case 'c': throw new Error('control');
      default:
        if (this.unicode && /[a-zA-Z0-9]/.test(c)) throw new Error('identity');
        return c;
    }
  }
  /** A small set of plain characters ("[ae]", "[-_]") is a choice of literals; a range wider than 8, a class escape or a negation is not. */
  private klass(): Info {
    let negated = false;
    if (this.peek() === '^') {
      this.i++;
      negated = true;
    }
    const set = new Set<string>();
    let open = true;
    for (;;) {
      let c = this.eat();
      if (c === ']') break;
      if (this.unicode) {
        const cp = c.charCodeAt(0);
        if (cp >= 0xd800 && cp <= 0xdbff && /[\udc00-\udfff]/.test(this.peek() ?? '')) c += this.eat();
      }
      let lo: string;
      if (c === '\\') {
        const e = this.eat();
        if ('dDsSwW'.includes(e) || ((e === 'p' || e === 'P') && this.unicode)) {
          if ((e === 'p' || e === 'P') && this.peek() === '{') while (this.eat() !== '}') { /* the property */ }
          open = false;
          continue;
        }
        lo = e === 'b' ? '\b' : this.literalEscape(e);
      } else lo = c;
      if (this.peek() === '-' && this.peek(1) !== ']' && this.peek(1) !== undefined) {
        this.i++;
        let hi = this.eat();
        if (this.unicode) {
          const cp = hi.charCodeAt(0);
          if (cp >= 0xd800 && cp <= 0xdbff && /[\udc00-\udfff]/.test(this.peek() ?? '')) hi += this.eat();
        }
        if (hi === '\\') {
          const e = this.eat();
          if ('dDsSwW'.includes(e)) {
            open = false;
            continue;
          }
          hi = this.literalEscape(e);
        }
        const a = lo.codePointAt(0)!;
        const b = hi.codePointAt(0)!;
        if (b < a) throw new Error('range');
        if (b - a > 8) {
          open = false;
          continue;
        }
        for (let k = a; k <= b; k++) set.add(String.fromCodePoint(k));
        continue;
      }
      set.add(lo);
    }
    if (negated || !open || set.size === 0 || set.size > 8) return NONE;
    return { exact: set, req: null, zero: false };
  }
}

// ---- analyse ------------------------------------------------------------------------------------------------------------------------------
const MEMO = new WeakMap<Node, Info>();
function info(n: Node): Info {
  if (n.t === 'atom') return n.info;
  const m = MEMO.get(n);
  if (m) return m;
  let r: Info;
  switch (n.t) {
    case 'group': r = info(n.inner); break;
    case 'seq': r = seqInfo(n.items); break;
    case 'alt': r = altInfo(n.alts.map(info)); break;
    case 'quant': {
      // An optional part says nothing about a match: its inside is read only when it is short (`colou?r`, `(?:abc)?def`).
      if (n.min === 0 && (n.max !== 1 || n.e - n.s > 120)) {
        r = NONE;
        break;
      }
      const a = info(n.node);
      if (a.zero) r = ZERO;
      else if (n.min === 0) r = { exact: n.max === 1 && a.exact && a.exact.size < EXACT_MAX ? new Set(['', ...a.exact]) : null, req: null, zero: false };
      else if (n.min === 1 && n.max === 1) r = a;
      else r = { exact: null, req: a.req ?? (a.exact ? nonEmpty(a.exact) : null), zero: false };
      break;
    }
  }
  MEMO.set(n, r);
  return r;
}
function altInfo(alts: readonly Info[]): Info {
  let exact: Strs | null = new Set();
  const req: string[] = [];
  let ok = true;
  for (const a of alts) {
    if (exact && a.exact && exact.size + a.exact.size <= EXACT_MAX) for (const s of a.exact) exact.add(s);
    else exact = null;
    const r = a.req ?? (a.exact ? nonEmpty(a.exact) : null);
    if (!r) ok = false;
    else req.push(...r);
  }
  const uniq = ok ? [...new Set(req)] : null;
  return { exact, req: uniq && uniq.length <= REQ_MAX ? uniq : null, zero: alts.every((a) => a.zero) };
}
/** The info of a concatenation: the best of the runs of consecutive literal pieces and of each item's own condition. */
function seqInfo(items: readonly Node[]): Info {
  let cur: Strs = new Set(['']);
  let all: Strs | null = new Set(['']);
  let best: readonly string[] | null = null;
  let zero = true;
  const close = (): void => {
    best = better(best, nonEmpty(cur));
    cur = new Set(['']);
  };
  for (const n of items) {
    const it = info(n);
    if (it.zero) continue;
    zero = false;
    if (n.t === 'quant' && !(n.min === 1 && n.max === 1) && n.min >= 1) {
      // x{m,n} with m >= 1 is x{m-1,n-1} followed by x: the run before ends with one x, and the last x starts the next run.
      const a = info(n.node);
      best = better(best, a.req);
      if (a.exact) {
        const c = cross(cur, a.exact);
        if (c) cur = c;
        close();
        cur = new Set(a.exact);
      } else close();
      all = null;
      continue;
    }
    best = better(best, it.req);
    if (it.exact) {
      const c = cross(cur, it.exact);
      if (c) cur = c;
      else {
        close();
        cur = new Set(it.exact);
      }
      all = all ? cross(all, it.exact) : null;
    } else {
      close();
      all = null;
    }
  }
  close();
  if (zero) return ZERO;
  return { exact: all, req: best ?? (all ? nonEmpty(all) : null), zero: false };
}
/** The anchors of a condition, or null when it is too weak (a piece under weight 3) or missing. */
function finish(i: Info): string[] | null {
  const req = i.req ?? (i.exact ? nonEmpty(i.exact) : null);
  if (!req || !req.length || minWeight(req) < ANCHOR_MIN) return null;
  return lean(req);
}
/** A weak leaf may still need short pieces of text (`ig` then `is`): too common to open the whole regex, enough together to leave that leaf out. */
const WEAK_MIN = 2;
const WEAK_NEEDS = 4;
/** Every condition of a sequence (each run of text and each item's own), not only the best one: all of them must hold for it to match. */
function seqNeeds(items: readonly Node[]): string[][] {
  const out: string[][] = [];
  let cur: Strs = new Set(['']);
  const add = (xs: readonly string[] | null): void => {
    if (xs && xs.length && xs.length <= REQ_MAX && minWeight(xs) >= WEAK_MIN) out.push(lean(xs));
  };
  const close = (): void => {
    add(nonEmpty(cur));
    cur = new Set(['']);
  };
  for (const n of items) {
    const it = info(n);
    if (it.zero) continue;
    if (n.t === 'quant' && !(n.min === 1 && n.max === 1) && n.min >= 1) {
      const a = info(n.node);
      add(a.req);
      if (a.exact) {
        const c = cross(cur, a.exact);
        if (c) cur = c;
        close();
        cur = new Set(a.exact);
      } else close();
      continue;
    }
    add(it.req);
    if (it.exact) {
      const c = cross(cur, it.exact);
      if (c) cur = c;
      else {
        close();
        cur = new Set(it.exact);
      }
    } else close();
  }
  close();
  // The heaviest few say the most.
  return out.sort((a, b) => minWeight(b) - minWeight(a) || a.length - b.length).slice(0, WEAK_NEEDS);
}

const unsafeFlags = (flags: string): boolean => /[iyv]/.test(flags);

/**
 * What a regex costs V8 to compile for a two-byte text (as in contact.ts): its length, and a Unicode property class as much as about a hundred
 * characters. The weak leaves of a split branch repeat what the branch shares (`Z(?:a|b)S` gives `ZaS|ZbS`): a regex of them is only built while
 * it weighs no more than the regex it comes from and no more than DERIVED_MAX, the size V8 compiles quickly (past about 0.5 MB of machine code its
 * compile time explodes). Heavier, the whole regex runs in its place: it gives the same matches.
 */
const weigh = (src: string): number => src.length + 100 * (src.split('\\p{').length - 1);
const DERIVED_MAX = 7000;
/**
 * V8 compiles a regex per subject width at its first runs: a regex built here is run at load on a one-byte and a two-byte text, twice each, so no
 * message pays for it inside its time budget. The whole regex of a gate too: without the anchors it ran on every text, so the first runs of a kind
 * (whose time the engine does not count) compiled it; behind a gate it may first run long after them.
 */
function derived(src: string, flags: string, cap: number): RegExp | null {
  if (weigh(src) > cap) return null;
  try {
    return warm(new RegExp(src, flags));
  } catch {
    // A leaf the engine cannot build again: the whole regex runs in its place.
    return null;
  }
}
function warm(re: RegExp): RegExp {
  for (const subject of ['a b', 'a b', 'a b \u3042', 'a b \u3042']) {
    re.lastIndex = 0;
    re.test(subject);
  }
  re.lastIndex = 0;
  return re;
}


/**
 * The leaves of a node: lists of items with their anchors, in the order of the alternation. A branch is split only while it is weak (no anchors),
 * and at most LEAVES_MAX leaves come out of one regex: past that, a branch stays whole.
 */
const LEAVES_MAX = 3000;
interface Leaf { items: Node[]; anchors: string[] | null }
function leavesOf(root: Node): Leaf[] {
  const out: Leaf[] = [];
  const itemsOf = (n: Node): Node[] => (n.t === 'seq' ? n.items : [n]);
  const tops = root.t === 'alt' ? root.alts : [root];
  let pending = tops.length;
  const walk = (items: Node[]): void => {
    pending--;
    let k = 0;
    while (k < items.length) {
      const n = items[k]!;
      if (info(n).zero || (n.t === 'atom' && n.lit)) k++;
      else break;
    }
    const g = items[k];
    const inner = g && g.t === 'group' && g.plain ? (g.inner.t === 'alt' ? g.inner.alts : [g.inner]) : null;
    const a = finish(seqInfo(items));
    if (inner && !a && out.length + pending + inner.length <= LEAVES_MAX) {
      pending += inner.length;
      for (const x of inner) walk([...items.slice(0, k), ...itemsOf(x), ...items.slice(k + 1)]);
      return;
    }
    out.push({ items, anchors: a });
  };
  for (const t of tops) walk(itemsOf(t));
  return out;
}

// ---- gates --------------------------------------------------------------------------------------------------------------------------------
/** A gate: open on a text that holds one of its anchors. `gid` = its number in its index (-1 for a gate that is always open). */
export interface Gate { readonly ids: Int32Array | null; readonly anchors: readonly string[] | null; readonly gid: number }

/** A regex with its gate (see the head of this file). */
export interface Gated {
  readonly full: RegExp;
  /** The weak leaves alone (null: every leaf is strong). */
  readonly weak: RegExp | null;
  readonly gate: Gate;
  /** Per weak leaf with short pieces of text it needs: one gate per piece, all open for the leaf to be possible. */
  readonly weakNeeds: ReadonlyArray<readonly Gate[]>;
  /** The weak leaves that need no such piece, alone: what runs when no other weak leaf is possible. */
  readonly bare: RegExp | null;
  /** Per strong leaf, the pieces of text it needs (anchor ids, one of each list), and the strong leaves by the anchors of their gate. */
  readonly strongNeeds?: ReadonlyArray<ReadonlyArray<Int32Array>>;
  readonly byAnchor?: ReadonlyMap<number, Int32Array>;
  /** The keys of byAnchor (the anchors of the strong leaves themselves, which the gate may hold in a shorter form). */
  readonly byKeys?: Int32Array;
  readonly leaves: number;
  /** The weak leaves, for the report (the whole regex when it is not split). */
  readonly weakLeaves: readonly string[];
}

/** The anchors of a family of regexes, with one shared list so that a view tests each distinct anchor once, whatever the number of gates. */
export class AnchorIndex {
  private readonly list: string[] = [];
  private readonly at = new Map<string, number>();
  /** Per anchor, the gates it opens. */
  private readonly opens: number[][] = [];
  private gates = 0;
  private idOf(a: string): number {
    let k = this.at.get(a);
    if (k === undefined) {
      k = this.list.length;
      this.list.push(a);
      this.at.set(a, k);
      this.opens.push([]);
      this.heads = null;
      this.probes.clear();
    }
    return k;
  }
  private gate(anchors: readonly string[]): Gate {
    const gid = this.gates++;
    this.probes.clear();
    const ids = new Int32Array(anchors.map((a) => {
      const k = this.idOf(a);
      const o = this.opens[k]!;
      if (o[o.length - 1] !== gid) o.push(gid);
      return k;
    }));
    return { ids, anchors, gid };
  }
  /** The anchors by their first 1, 2 or 3 characters (code units), to find in one pass over a text every anchor it holds. */
  private heads: Map<string, number[]> | null = null;
  private headsOf(): Map<string, number[]> {
    if (this.heads) return this.heads;
    const h = new Map<string, number[]>();
    this.list.forEach((a, k) => {
      const key = a.slice(0, 3);
      const l = h.get(key);
      if (l) l.push(k);
      else h.set(key, [k]);
    });
    return (this.heads = h);
  }
  gated(re: RegExp): Gated {
    try {
      return this.gatedNow(re);
    } catch {
      // In doubt, it runs: anything the analysis cannot follow leaves the regex whole.
      return { full: re, weak: re, gate: { ids: null, anchors: null, gid: -1 }, weakNeeds: [], bare: re, weakLeaves: [re.source], leaves: 1 };
    }
  }
  private gatedNow(re: RegExp): Gated {
    const always: Gated = { full: re, weak: re, gate: { ids: null, anchors: null, gid: -1 }, weakNeeds: [], bare: re, weakLeaves: [re.source], leaves: 1 };
    if (unsafeFlags(re.flags)) return always;
    let root: Node;
    const p = new Parser(re.source, re.flags.includes('u'));
    try {
      root = p.parse();
    } catch {
      return always;
    }
    if (p.captures) return always;
    const leaves = leavesOf(root);
    const src = re.source;
    // A leaf is pieces of the source put side by side: where two pieces were not next to each other, an empty group keeps each one read as it was
    // (`\0` then `1` must not become the escape `\01`, two halves of a surrogate pair must not become one character under the u flag).
    const text = (items: readonly Node[]): string => items.map((n, i) => (i > 0 && items[i - 1]!.e !== n.s ? '(?:)' : '') + src.slice(n.s, n.e)).join('');
    const strong = new Set<string>();
    const strongNeeds: Int32Array[][] = [];
    const byAnchor = new Map<number, number[]>();
    const needs: Gate[][] = [];
    const weak: string[] = [];
    const bare: string[] = [];
    for (const l of leaves) {
      if (l.anchors) {
        const li = strongNeeds.length;
        for (const x of l.anchors) {
          strong.add(x);
          const k = this.idOf(x);
          const at = byAnchor.get(k);
          if (!at) byAnchor.set(k, [li]);
          else if (at[at.length - 1] !== li) at.push(li);
        }
        strongNeeds.push(seqNeeds(l.items).map((xs) => new Int32Array(xs.map((x) => this.idOf(x)))));
        continue;
      }
      const t = text(l.items);
      weak.push(t);
      const n = seqNeeds(l.items);
      if (n.length) needs.push(n.map((xs) => this.gate(xs)));
      else bare.push(t);
    }
    if (!strong.size) return { ...always, weakLeaves: weak, leaves: leaves.length };
    const anchors = lean([...strong]);
    warm(re);
    const cap = Math.min(DERIVED_MAX, weigh(re.source));
    const weakRe = weak.length ? (derived(weak.join('|'), re.flags, cap) ?? re) : null;
    const bareRe = !bare.length ? null : bare.length === weak.length ? weakRe : (derived(bare.join('|'), re.flags, cap) ?? weakRe);
    return {
      full: re,
      weak: weakRe,
      gate: this.gate(anchors),
      weakNeeds: needs,
      strongNeeds,
      byAnchor: new Map([...byAnchor].map(([k, v]) => [k, new Int32Array(v)])),
      byKeys: new Int32Array(byAnchor.keys()),
      bare: bareRe,
      leaves: leaves.length,
      weakLeaves: weak,
    };
  }
  /**
   * The test of the gates on one view. At the first question every anchor the text holds is found in one pass (at each place, the anchors that
   * start with the next 1, 2 or 3 characters), and each marks its gates open: a gate is open exactly when the text includes one of its anchors.
   */
  probe(text: string): Probe {
    if (!ANCHORS.on) return OPEN;
    // The modules read the same views of a message (and the author's earlier messages again): the last tests are kept, per text.
    const kept = this.probes.get(text);
    if (kept) return kept;
    const made = this.probeNow(text);
    if (this.probes.size >= PROBES_KEPT) this.probes.delete(this.probes.keys().next().value as string);
    this.probes.set(text, made);
    return made;
  }
  private readonly probes = new Map<string, Probe>();
  private probeNow(text: string): Probe {
    let open: Uint8Array | null = null;
    let seen: Uint8Array = new Uint8Array(0);
    const present: number[] = [];
    const mark = (): Uint8Array => {
      const out = new Uint8Array(this.gates);
      const heads = this.headsOf();
      seen = new Uint8Array(this.list.length);
      const hit = (ks: number[] | undefined, i: number): void => {
        if (!ks) return;
        for (const k of ks) {
          if (seen[k] || !text.startsWith(this.list[k]!, i)) continue;
          seen[k] = 1;
          present.push(k);
          for (const g of this.opens[k]!) out[g] = 1;
        }
      };
      for (let i = 0; i < text.length; i++) {
        hit(heads.get(text[i]!), i);
        if (i + 1 < text.length) hit(heads.get(text.slice(i, i + 2)), i);
        if (i + 2 < text.length) hit(heads.get(text.slice(i, i + 3)), i);
      }
      return out;
    };
    const probe = ((g: Gate): boolean => g.gid < 0 || (open ??= mark())[g.gid] === 1) as Probe;
    probe.all = false;
    probe.has = (k) => {
      open ??= mark();
      return seen[k] === 1;
    };
    probe.present = () => {
      open ??= mark();
      return present;
    };
    return probe;
  }
  get size(): number { return this.list.length; }
}

/** Which gates are open on a text (`all`: the anchors are off, every gate is), and which anchors the text holds. */
export interface Probe {
  (g: Gate): boolean;
  all: boolean;
  has(k: number): boolean;
  present(): readonly number[];
}
const OPEN: Probe = Object.assign((): boolean => true, { all: true, has: (): boolean => true, present: (): readonly number[] => [] });

/** The regex to run on a view: the whole one when its gate is open there, else its weak leaves alone; null when nothing can match. */
export function pick(open: Probe, g: Gated): RegExp | null {
  if (open.all) return g.full;
  if (open(g.gate)) {
    // The gate is open: the whole regex runs if one strong leaf has all the pieces it needs. Only the leaves of the anchors found are looked at.
    const by = g.byAnchor;
    if (!by) return g.full;
    const ok = (li: number): boolean => g.strongNeeds![li]!.every((ids) => ids.some((k) => open.has(k)));
    const ids = g.byKeys!;
    const present = open.present();
    if (ids.length <= present.length) {
      for (const k of ids) if (open.has(k)) for (const li of by.get(k) ?? []) if (ok(li)) return g.full;
    } else {
      for (const k of present) for (const li of by.get(k) ?? []) if (ok(li)) return g.full;
    }
  }
  // A weak leaf whose pieces are all in the text may match: then every weak leaf runs, in its order. Else only those that need no piece.
  for (const n of g.weakNeeds) if (n.every(open)) return g.weak;
  return g.bare;
}

// ---- every match ---------------------------------------------------------------------------------------------------------------------------
/**
 * The matches of `text.matchAll(rx)`, read on `rx` itself. matchAll runs a copy of the regex, and a copy finds its compiled code only in a cache
 * that drops what is not used: a regex behind a gate runs rarely, so its copy would compile again inside a message (about 12 ms for a big one).
 * Same matches, in the same order: each search starts where the last ended, one character further after an empty match (a whole code point
 * under the u flag), and `rx.lastIndex` is left as it was found.
 */
export function allMatches(rx: RegExp, text: string): RegExpExecArray[] {
  if (!rx.global) throw new TypeError('allMatches needs a global regex');
  // Off (equality tests only), the engine reads matchAll as before: the tests then also prove this loop gives the same matches.
  if (!ANCHORS.on) return [...text.matchAll(rx)];
  const unicode = rx.unicode || rx.unicodeSets;
  const start = rx.lastIndex;
  const out: RegExpExecArray[] = [];
  try {
    for (let m = rx.exec(text); m; m = rx.exec(text)) {
      out.push(m);
      if (m[0] === '') {
        const i = rx.lastIndex;
        const c = unicode && i + 1 < text.length ? text.codePointAt(i)! : 0;
        rx.lastIndex = i + (c > 0xffff ? 2 : 1);
      }
    }
  } finally {
    rx.lastIndex = start;
  }
  return out;
}

// ---- the switch ---------------------------------------------------------------------------------------------------------------------------
/** The switch, for the equality tests only: off, every gate opens and the engine runs every regex as before. Production never touches it. */
export const ANCHORS = { on: true };
const PROBES_KEPT = 64;
const RESETS: Array<() => void> = [];
/** A module with a memo of results registers it here, so a switch of the anchors never reads a result computed the other way. */
export function onAnchorSwitch(reset: () => void): void { RESETS.push(reset); }
export function setAnchorsForTest(on: boolean): void {
  ANCHORS.on = on;
  for (const r of RESETS) r();
}

/** One index for every module: a view is searched once for the anchors of all of them. */
export const SHARED_INDEX = new AnchorIndex();
