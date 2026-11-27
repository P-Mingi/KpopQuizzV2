// Lot BRAND-OG-1 (BRAND-OG.md 2.3 and 4.1): the share image family "Big mark". A pure template: bigMarkTree(spec, assets) returns a satori element tree of plain
// { type, props } objects (the shape e2e/o1/H1/H2a/brand-marks.mjs builds), with no Next import, so the og routes, the static PNG script and the tests share it.
// A full-bleed accent ground, the white rabbit and the name big inside the centre 560 x 560, one line or a pill under it; the wings (x < 285 and x > 915) carry only
// the address and, when a helper gives one, a real number. No picture but the rabbit: the one `img` of the tree is the rabbit (og-no-picture.test.ts).
// Every value below is the value of mockups/new-*.html of the owner-validated renders (Claude outputs/brand-og/), ported to what satori accepts.

export type OgFace = 'DM Sans' | 'M PLUS Rounded 1c' | 'Unbounded';

export interface TitlePart { readonly text: string; readonly ink: string }

export interface Ground { readonly lift: string; readonly base: string; readonly deep: string }

/** The squares of the Dle guess motif: 0 is the quiet cell (16 %), 1 the middle one (45 %), 2 the bright one (92 %), four columns a side, four rows. */
export type CellGrid = readonly (readonly (0 | 1 | 2)[])[];

export type Motif =
  | { readonly kind: 'rings' }
  | { readonly kind: 'dots' }
  | { readonly kind: 'cells'; readonly left: CellGrid; readonly right: CellGrid }
  | { readonly kind: 'glows'; readonly left: string; readonly right: string } // "r,g,b" of each glow
  | { readonly kind: 'cards' };

export interface BigMarkSpec {
  readonly id: string;
  readonly ground: Ground;
  readonly motif: Motif;
  /** The mark above the name: the rabbit alone, or the rabbit on the pink tile of the hub. */
  readonly mark: { readonly kind: 'rabbit'; readonly width: number; readonly height: number } | { readonly kind: 'tile' };
  readonly title: {
    readonly face: OgFace;
    readonly size: number;
    readonly spacing: number;
    readonly lineHeight: number;
    /** The space between the mark and the name. */
    readonly gap: number;
    /** One entry a line; the parts of a line are set side by side in their own ink. */
    readonly lines: readonly (readonly TitlePart[])[];
  };
  readonly sub:
    | { readonly kind: 'line'; readonly text: string; readonly size: number; readonly ink: string; readonly gap: number }
    | { readonly kind: 'pill'; readonly text: string; readonly size: number; readonly ink: string; readonly background: string; readonly gap: number };
  readonly address: { readonly text: string; readonly ink: string };
  /** The real number of the page (a helper's value), top right; null when no helper gives one. */
  readonly chip: { readonly text: string; readonly ink: string; readonly border: string } | null;
  /** The shift of the centre column (the hub's tile sits 4 px low). */
  readonly shift: number;
}

export interface BigMarkAssets { readonly rabbit: string }

type Node = { type: string; props: Record<string, unknown> };

const el = (type: string, style: Record<string, unknown>, children?: unknown): Node => ({
  type,
  props: { style: { display: 'flex', ...style }, ...(children === undefined ? {} : { children }) },
});

const abs = (left: number | undefined, top: number | undefined, width: number, height: number, style: Record<string, unknown>): Node =>
  el('div', { position: 'absolute', ...(left === undefined ? {} : { left }), ...(top === undefined ? {} : { top }), width, height, ...style });

/** The text of every node of a tree, in reading order (what a viewer can read: the tests of the words walk it). */
export function treeText(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(treeText);
  if (node && typeof node === 'object' && 'props' in node) return treeText((node as Node).props.children);
  return [];
}

/** Every node of a tree of a given type. */
export function treeFind(node: unknown, type: string): Node[] {
  if (Array.isArray(node)) return node.flatMap((n) => treeFind(n, type));
  if (node && typeof node === 'object' && 'props' in node) {
    const n = node as Node;
    return [...(n.type === type ? [n] : []), ...treeFind(n.props.children, type)];
  }
  return [];
}

/** A colour with no alpha: satori fades to it without going through black. */
function fade(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},0)`;
}

const DOTS: Node[] = Array.from({ length: 40 * 21 }, (_, i) => abs(15 + 30 * (i % 40) - 2.7, 15 + 30 * Math.floor(i / 40) - 2.7, 5.4, 5.4, { borderRadius: 9999, background: 'rgba(255,255,255,.16)' }));

const CELL_ALPHA = [0.16, 0.45, 0.92] as const;
const COLUMN_X = [40, 98, 156, 214] as const;
const RIGHT_X = [940, 998, 1056, 1114] as const;
const ROW_Y = [236, 294, 352, 410] as const;

function cells(grid: CellGrid, xs: readonly number[]): Node[] {
  return grid.flatMap((row, r) => row.map((level, c) => abs(xs[c], ROW_Y[r], 46, 46, {
    borderRadius: 12, background: `rgba(255,255,255,${CELL_ALPHA[level]})`, boxShadow: '0 2px 0 rgba(0,0,0,.12)',
  })));
}

// The six card backs of KpopCards (mockups/new-kpopcards.html). left, top and rotate carry the mockup's values plus the small correction that makes satori's rotation land where
// chromium's does (found by pixel-compare.mjs: satori turns a card about a slightly different point, a pixel or two off at the edges).
const CARDS: readonly { left: number; top: number; rotate: number; from: string; to: string }[] = [
  { left: 40, top: 120, rotate: -14, from: '#5DB2FF', to: '#2F80ED' },
  { left: 110 - 1, top: 300 - 1, rotate: -4, from: '#BE92FF', to: '#9B59D9' },
  { left: 36 - 1, top: 420 + 1.5, rotate: 10.5, from: '#4BE3A3', to: '#12A877' },
  { left: 1010, top: 110 - 1, rotate: 11.5, from: '#FF76B6', to: '#E8457A' },
  { left: 930 - 2, top: 290 + 1.5, rotate: 3, from: '#FFC94D', to: '#D99A00' },
  { left: 1015 - 2, top: 420 + 1.5, rotate: -8.5, from: '#C9CEDB', to: '#8B93A7' },
];

function card(c: (typeof CARDS)[number]): Node {
  return el('div', {
    position: 'absolute', left: c.left, top: c.top, width: 156, height: 218, borderRadius: 20, transform: `rotate(${c.rotate}deg)`, background: '#FFFFFF', padding: 9,
    boxShadow: '0 22px 44px rgba(0,0,0,.45)',
  }, [
    el('div', { width: '100%', height: '100%', borderRadius: 13, background: `linear-gradient(155deg, ${c.from} 0%, ${c.to} 100%)`, position: 'relative', overflow: 'hidden' }, [
      abs(-40, -60, 120, 340, { transform: 'rotate(28deg)', background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.35), rgba(255,255,255,0))' }),
    ]),
  ]);
}

function motif(spec: BigMarkSpec): Node[] {
  const m = spec.motif;
  const g = spec.ground;
  switch (m.kind) {
    case 'rings':
      return [
        abs(40, -260, 1120, 1120, { borderRadius: 9999, border: '2px solid rgba(255,255,255,0.07)' }),
        abs(180, -120, 840, 840, { borderRadius: 9999, border: '2px solid rgba(255,255,255,0.09)' }),
        abs(300, 0, 600, 600, { borderRadius: 9999, border: '2px solid rgba(255,255,255,0.11)' }),
      ];
    case 'dots':
      // satori draws no tiled gradient (backgroundSize on a radial-gradient paints nothing), so the 30 px grid is one small disc a dot: 40 x 21 of them.
      return [
        ...DOTS,
        abs(180, -70, 840, 720, { backgroundImage: `radial-gradient(ellipse closest-side at 50% 50%, ${g.lift} 0%, ${g.base} 55%, ${fade(g.base)} 100%)` }),
      ];
    case 'cells':
      return [...cells(m.left, COLUMN_X), ...cells(m.right, RIGHT_X)];
    case 'glows': {
      // The glows are 820 x 1030 ellipses that leave the canvas: satori paints a background only to 630 px of its own height, so each is half that size, scaled by 2 about its centre.
      const glow = (left: number, rgb: string): Node => abs(left, 57.5, 410, 515, { transform: 'scale(2)', backgroundImage: `radial-gradient(ellipse closest-side at 50% 50%, rgba(${rgb},.95) 0%, rgba(${rgb},0) 100%)` });
      return [glow(-55, m.left), glow(845, m.right)];
    }
    case 'cards':
      return CARDS.map(card);
  }
}

function rabbit(src: string, width: number, height: number, style: Record<string, unknown> = {}): Node {
  return { type: 'img', props: { src, width, height, style: { width, height, ...style } } };
}

function mark(spec: BigMarkSpec, assets: BigMarkAssets): Node {
  if (spec.mark.kind === 'rabbit') return rabbit(assets.rabbit, spec.mark.width, spec.mark.height);
  return el('div', {
    position: 'relative', width: 226, height: 226, borderRadius: 52, background: 'linear-gradient(160deg, #DE4A7D 0%, #D13A6E 55%, #B92F5F 100%)',
    alignItems: 'center', justifyContent: 'center', boxShadow: '0 24px 60px rgba(0,0,0,.35)',
  }, [
    abs(0, 0, 226, 226, { borderRadius: 52, border: '1px solid rgba(255,255,255,.06)' }),
    rabbit(assets.rabbit, 144, 167, { marginTop: 7 }),
  ]);
}

function title(spec: BigMarkSpec): Node {
  const t = spec.title;
  const base = { fontFamily: t.face, fontWeight: t.face === 'Unbounded' ? 700 : 800, fontSize: t.size, letterSpacing: t.spacing, lineHeight: t.lineHeight, marginTop: t.gap };
  const line = (parts: readonly TitlePart[]): Node => el('div', {}, parts.filter((p) => p.text !== '').map((p) => el('span', { color: p.ink }, p.text)));
  if (t.lines.length === 1) return el('div', base, t.lines[0]!.filter((p) => p.text !== '').map((p) => el('span', { color: p.ink }, p.text)));
  return el('div', { ...base, flexDirection: 'column', alignItems: 'center', textAlign: 'center' }, t.lines.map(line));
}

function sub(spec: BigMarkSpec): Node {
  const s = spec.sub;
  if (s.kind === 'pill') {
    return el('div', { marginTop: s.gap, padding: '12px 30px 13px', borderRadius: 999, background: s.background, fontFamily: 'Inter', fontWeight: 800, fontSize: s.size, letterSpacing: -0.5, color: s.ink }, s.text);
  }
  return el('div', { fontFamily: 'Inter', fontWeight: 700, fontSize: s.size, letterSpacing: -0.5, color: s.ink, marginTop: s.gap }, s.text);
}

/** The 1200 x 630 tree of a spec. */
export function bigMarkTree(spec: BigMarkSpec, assets: BigMarkAssets): Node {
  const g = spec.ground;
  const kids: Node[] = [
    ...motif(spec),
    el('div', { position: 'relative', flexDirection: 'column', alignItems: 'center', marginTop: spec.shift }, [mark(spec, assets), title(spec), sub(spec)]),
    el('div', { position: 'absolute', left: 44, top: 48, fontFamily: 'Inter', fontWeight: 700, fontSize: 30, color: spec.address.ink, letterSpacing: -0.6 }, spec.address.text),
  ];
  if (spec.chip) {
    kids.push(el('div', {
      position: 'absolute', right: 44, top: 42, padding: '6px 18px 7px', borderRadius: 999, border: `2px solid ${spec.chip.border}`,
      fontFamily: 'Inter', fontWeight: 800, fontSize: 30, color: spec.chip.ink, letterSpacing: -0.3,
    }, spec.chip.text));
  }
  return el('div', {
    position: 'relative', width: 1200, height: 630, background: `radial-gradient(circle at 50% 40%, ${g.lift} 0%, ${g.base} 46%, ${g.deep} 100%)`,
    overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
  }, kids);
}
