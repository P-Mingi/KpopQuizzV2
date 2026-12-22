'use client';

// KpopCards DESIGN-2 (lane PACK): the lobby's hand of packs. As many printed packs as are ready (up to five): the next pack stands in front, the others
// fan out behind it in opening order. The Golden pack stands where it really is in line: apart on the right, whole, with its place ("Golden pack, 3rd
// in line"), or in front when it is next. Packs are identical inside, so a tap always opens the next one. At rest nothing runs: the light moves only
// while the pointer moves and settles, then the loop stops. Reduced motion draws the same hand, still.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { Pack3D } from './pack-3d';
import { reduced } from './kc-tilt';

import type { Pack3DHandle, PackInks } from './design2-contract';

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

export const HAND_MAX = 5;
const ordinal = (n: number): string => (n === 1 ? 'next' : n === 2 ? '2nd in line' : n === 3 ? '3rd in line' : `${n}th in line`);

/** Where every pack of the hand stands, in px of the hand's box (a pure function, so it is tested without a browser). */
export interface HandSlot { readonly key: string; readonly golden: boolean; readonly aside: boolean; readonly index: number; readonly w: number; readonly h: number; readonly x: number; readonly y: number; readonly rot: number; readonly z: number; readonly tag: string | null }
export interface HandPlan { readonly slots: readonly HandSlot[]; readonly height: number; readonly count: number }

/**
 * `count` packs are ready (0 draws one still pack as the empty hand), `goldenIn` is the place of the next Golden pack in line (1 is the next pack), `boxW` the width of the hand.
 * The regular packs form the hand; the Golden pack stands apart on the right unless it is next, when it is the front pack itself.
 */
export function planHand(count: number, goldenIn: number | null, boxW: number): HandPlan {
  const n = Math.max(1, Math.min(HAND_MAX, Math.floor(count)));
  const gk = goldenIn !== null && goldenIn >= 1 && goldenIn <= n && count > 0 ? goldenIn - 1 : -1;
  const aside = gk > 0;
  const regs: number[] = [];
  for (let k = 0; k < n; k++) if (k !== gk || gk === 0) regs.push(k);
  const cap = boxW >= 560 ? 168 : 140;
  const W = Math.round(Math.max(72, Math.min(aside ? cap - 16 : cap, boxW * (aside ? 0.32 : 0.36))));
  const H = Math.round(W / 0.6);
  const GW = Math.round(W * 0.92), GH = Math.round(GW / 0.6);
  const step = aside ? Math.round(W * 0.18) : Math.round(W * 0.33), fan = Math.min(regs.length - 1, 4) * step;
  const total = W + fan + (aside ? 18 + GW : 0);
  const x0 = Math.round((boxW - total) / 2);
  // UX-1 T4: the box is as tall as the hand without a Golden pack aside, whatever the place of the Golden pack, so the stage keeps the height its
  // placeholder reserved (kpopcards.css, .kph-sk). With the Golden pack aside the smaller packs stand on the same floor, lower by the difference.
  const HF = Math.round(Math.round(Math.max(72, Math.min(cap, boxW * 0.36))) / 0.6);
  const top = 34 + (HF - H);
  const slots: HandSlot[] = [];
  for (let j = regs.length - 1; j >= 0; j--) {
    const k = regs[j]!;
    slots.push({ key: `p${k}`, golden: k === gk, aside: false, index: j, w: W, h: H, x: x0 + j * step, y: top - j * 6, rot: j * 2.2, z: 10 - j, tag: j === 0 ? (k === gk ? 'Golden · next' : 'Next') : null });
  }
  if (aside) slots.push({ key: 'gold', golden: true, aside: true, index: 99, w: GW, h: GH, x: x0 + W + fan + 18, y: top + H - GH, rot: 5, z: 12, tag: `Golden · ${ordinal(goldenIn!)}` });
  return { slots, height: HF + 34 + 18, count: n };
}

export interface PackHandProps {
  readonly id?: string;
  readonly count: number;
  /** The place of the next Golden pack in line (1 is the next pack), or null when it is not known. */
  readonly goldenIn: number | null;
  readonly theme: PackInks;
  readonly label: string;
  readonly disabled?: boolean;
  /** Nothing is ready: one still pack, dimmed. */
  readonly empty?: boolean;
  readonly onOpen: () => void;
}

const clamp1 = (v: number): number => Math.max(-1, Math.min(1, v));

export function PackHand({ id = 'pack', count, goldenIn, theme, label, disabled = false, empty = false, onOpen }: PackHandProps): React.ReactElement {
  const box = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(398);
  const refs = useRef(new Map<string, Pack3DHandle>());
  const plan = planHand(count, goldenIn, boxW);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = (): void => setBoxW((w) => { const n = Math.round(el.getBoundingClientRect().width); return n > 0 && n !== w ? n : w; });
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // the resting pose, written once per layout: still, lit from the front (a small fixed offset per pack, so no two foils sit on the same light)
  const rest = useCallback((): void => {
    plan.slots.forEach((s, i) => {
      const h = refs.current.get(s.key);
      if (!h) return;
      h.pose(0, 0, 0, 1, true);
      h.light(i * 0.07 - 0.1, -0.05);
    });
  }, [plan.slots]);
  useLayoutEffect(rest, [rest]);

  // the light follows the pointer while it moves, then the loop stops by itself
  const st = useRef({ x: 0, y: 0, tx: 0, ty: 0, raf: 0 });
  const frame = useCallback((): void => {
    const s = st.current;
    s.raf = 0;
    s.x += (s.tx - s.x) * 0.16; s.y += (s.ty - s.y) * 0.16;
    const done = Math.abs(s.tx - s.x) < 0.004 && Math.abs(s.ty - s.y) < 0.004;
    if (done) { s.x = s.tx; s.y = s.ty; }
    plan.slots.forEach((slot, i) => {
      const h = refs.current.get(slot.key);
      if (!h) return;
      const front = slot.index === 0;
      const k = front ? 0.7 : 0.35;
      h.pose(-s.y * 13 * k, s.x * 19 * k, 0, 1, true);
      h.light(s.x * 1.1 + i * 0.07 - 0.1, s.y * 1.1 - 0.05);
    });
    if (!done) s.raf = requestAnimationFrame(frame);
  }, [plan.slots]);
  const aim = (x: number, y: number): void => {
    if (reduced()) return;
    const s = st.current;
    s.tx = x; s.ty = y;
    if (!s.raf) s.raf = requestAnimationFrame(frame);
  };
  useEffect(() => () => { if (st.current.raf) cancelAnimationFrame(st.current.raf); }, []);

  const onMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    aim(clamp1(((e.clientX - r.left) / r.width) * 2 - 1), clamp1(((e.clientY - r.top) / r.height) * 2 - 1));
  };
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>): void => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } };

  return (
    <div
      ref={box}
      id={id}
      role="button"
      tabIndex={0}
      className={`kph${empty ? ' kph-empty' : ''}`}
      style={{ height: plan.height } as Vars}
      aria-label={label}
      aria-disabled={disabled ? 'true' : 'false'}
      data-packs={plan.count}
      onClick={onOpen}
      onKeyDown={onKey}
      onPointerMove={onMove}
      onPointerLeave={() => aim(0, 0)}
    >
      {plan.slots.map((s) => (
        <div key={s.key} className={`kph-p${s.index === 0 ? ' front' : ''}${s.golden ? ' golden' : ''}${s.aside ? ' aside' : ''}`} data-slot={s.key} style={{ width: s.w, height: s.h, left: s.x, top: s.y, zIndex: s.z, transform: `rotate(${s.rot}deg)${s.aside ? '' : ` scale(${(1 - s.index * 0.03).toFixed(2)})`}` }}>
          <Pack3D ref={(h) => { if (h) refs.current.set(s.key, h); else refs.current.delete(s.key); }} kind={s.golden ? 'golden' : 'regular'} w={s.w} theme={theme} lot={s.golden ? 'G' : 'ABCDE'.charAt(s.index % 5)} floor={s.index === 0 || s.aside} />
          {s.tag ? <span className={`kph-tag${s.golden ? ' g' : ''}`}>{s.tag}</span> : null}
        </div>
      ))}
    </div>
  );
}
