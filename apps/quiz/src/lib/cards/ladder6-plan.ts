// Bunnyverse Cards, lot CARDS-LADDER-6: the plan of one subject. Pure: the rows come in, the choice of photos for the missing editions comes out.
//   - an idol: the owner's rule of 119 (planSubject: as many editions as the good photos allow, the lowest kept, Stage on an on-stage photo, the best
//     photo on the rarest edition) over the photos of the pool, best looking first; a photo of the subject can also give one FALLBACK edition, a
//     second framing of itself (ladder6-frame.ts: a centre shift or a zoom), ranked after every real photo, so the Full Art keeps a photo of its own
//     whenever one exists; at most one fallback row per photo (two rows per photo of a subject in all) and never more new rows than free slots (1 to 6);
//   - a group: its Gold only (UR), the best looking group photo, in the parts its numbered Gold cards already have.
// "One occasion per edition": no two real photos of the plan share a day, and none shares the day of a photo already in the packs (the fallback is the
// one exception: a second framing of the same photo, with the owner's yes of 2026-12-10).
import { secondFraming, type Framing } from './ladder6-frame';
import { cardWidth, FLOOR_PX, FULL_ART_PX, WINDOW_PX } from './ladder6';
import { planSubject, type PlanPhoto, type Rarity } from './photocheck-plan';

export type CandKind = 'live' | 'new' | 'twin';
export interface Cand {
  ref: string;
  kind: CandKind;
  /** The cards_photos id (a live photo) or the id of the source row (a twin). */
  id: number | null;
  /** New file or twin: the key the unit gives it. */
  key: string | null;
  look: number;
  stage: boolean;
  day: string | null;
  w: number;
  h: number;
  fx: number;
  fy: number;
  zoom: number | null;
  /** Width in pixels of the card the window gives (a group: of one part). */
  px: number;
  parts: 2 | 3 | null;
  /** A twin: the source row. */
  src?: number;
  how?: 'shift' | 'zoom';
}

export interface IdolPlanIn {
  missing: Rarity[];
  /** Live photos of the subject: id, look, stage, day, size, focal, sha1. */
  live: Array<{ id: number; look: number; stage: boolean; day: string | null; w: number; h: number; fx: number; fy: number; sha1: string | null }>;
  /** The photo ids on a card in the packs. */
  inPacks: Set<number>;
  inPackDays: Set<string>;
  /** Reviewed files that stay OK, as candidates (kind new). */
  files: Cand[];
  /** Slots from 1 to 6 no live row holds. */
  freeSlots: number;
  /** Rows per sha1 of the subject today (a twin is allowed only when it is 1). */
  rowsOf: (sha1: string | null) => number;
  /** Switch the fallback off (the count of the owner, (d)). */
  twins?: boolean;
  /** The count of the owner, (d): a photo of the same day as a photo in the packs may be used (never applied). */
  allowSameDay?: boolean;
}
export interface PlanOut {
  assign: Partial<Record<Rarity, Cand>>;
  dropped: Rarity[];
  lock: Partial<Record<Rarity, 'photo' | 'size'>>;
  conflicts: string[];
}

const rankOf = (c: Cand): number[] => [-c.look, -Number(c.stage), -c.px];
const cmp = (a: Cand, b: Cand): number => {
  const x = rankOf(a), y = rankOf(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
  return a.ref.localeCompare(b.ref);
};

/** The real photos of the pool: the live photos on no card in the packs and the reviewed files, one per day, none on the day of a card in the packs. */
export function realPool(p: IdolPlanIn): Cand[] {
  const lives: Cand[] = p.live.filter((l) => !p.inPacks.has(l.id)).map((l) => ({
    ref: `p${l.id}`, kind: 'live', id: l.id, key: null, look: l.look, stage: l.stage, day: l.day, w: l.w, h: l.h, fx: l.fx, fy: l.fy, zoom: null,
    px: cardWidth('idol', l.w, l.h), parts: null,
  }));
  const day = new Set<string>();
  const out: Cand[] = [];
  for (const c of [...lives, ...p.files].sort(cmp)) {
    if (c.px < FLOOR_PX) continue;
    if (c.day && ((!p.allowSameDay && p.inPackDays.has(c.day)) || day.has(c.day))) continue;
    if (c.day) day.add(c.day);
    out.push(c);
  }
  return out;
}

/** The fallback candidates: a second framing of the best LIVE photos of the subject (its row must exist before the unit: a reviewed file never gives a twin), after every real photo. */
export function twinPool(p: IdolPlanIn): Cand[] {
  const sources: Array<{ id: number; key: null; look: number; stage: boolean; day: string | null; w: number; h: number; fx: number; fy: number; sha1: string | null; px: number }> = [
    ...p.live.map((l) => ({ id: l.id, key: null, look: l.look, stage: l.stage, day: l.day, w: l.w, h: l.h, fx: l.fx, fy: l.fy, sha1: l.sha1, px: cardWidth('idol', l.w, l.h) })),
  ].filter((s) => s.px >= WINDOW_PX && (s.sha1 === null || p.rowsOf(s.sha1) < 2));
  sources.sort((a, b) => b.look - a.look || b.px - a.px);
  const out: Cand[] = [];
  for (const s of sources) {
    const f = secondFraming(s.w, s.h, { fx: s.fx, fy: s.fy, zoom: null } as Framing, WINDOW_PX);
    if (!f) continue;
    out.push({
      ref: `t${s.id}`, kind: 'twin', id: s.id, key: null, look: Math.max(1, s.look - 1), stage: s.stage, day: s.day, w: s.w, h: s.h, fx: f.fx, fy: f.fy, zoom: f.zoom,
      px: f.box.width, parts: null, src: s.id, how: f.kind,
    });
    if (out.length >= 4) break;
  }
  return out;
}

const toPlan = (cs: Cand[]): PlanPhoto[] => cs.map((c, i) => ({ id: i + 1, parts: 1, fullOk: c.px >= FULL_ART_PX, stage: c.stage }));

/** The plan of an idol. Never more new rows (reviewed files and twins) than free slots: the weakest new row leaves the pool until it fits. */
export function planIdol(p: IdolPlanIn): PlanOut {
  const real = realPool(p).slice(0, 9);
  let twins = p.twins === false ? [] : twinPool(p);
  let pool: Cand[] = [...real, ...twins];
  for (;;) {
    const r = planSubject(p.missing.map((rarity) => ({ rarity, cards: 1 })), toPlan(pool), {});
    const assign: PlanOut['assign'] = {};
    for (const [k, v] of Object.entries(r.assign)) assign[k as Rarity] = pool[(v as number) - 1]!;
    const fresh = Object.values(assign).filter((c) => c!.kind !== 'live');
    if (fresh.length <= p.freeSlots) return { assign, dropped: r.dropped, lock: r.lock, conflicts: r.conflicts };
    // too many new rows: take out the weakest one that was used (a twin first, then a reviewed file) and plan again
    const worst = [...fresh].sort((a, b) => Number(b.kind === 'twin') - Number(a.kind === 'twin') || cmp(b, a))[0]!;
    pool = pool.filter((c) => c !== worst);
    twins = twins.filter((c) => c !== worst);
  }
}

export interface GroupPlanIn {
  /** Parts of the numbered Gold cards (null: the group has none). */
  fixedParts: number | null;
  live: Array<{ id: number; look: number; day: string | null; w: number; h: number; parts: number | null }>;
  inPacks: Set<number>;
  inPackDays: Set<string>;
  files: Cand[];
  freeSlots: number;
}
export function planGroup(p: GroupPlanIn): { pick: Cand | null; parts: 2 | 3 | null; why: string | null } {
  const cands: Cand[] = [
    ...p.live.filter((l) => !p.inPacks.has(l.id)).map((l): Cand => {
      const parts = (l.parts === 3 ? 3 : 2) as 2 | 3;
      return { ref: `p${l.id}`, kind: 'live', id: l.id, key: null, look: l.look, stage: false, day: l.day, w: l.w, h: l.h, fx: 50, fy: 50, zoom: null, px: cardWidth('group', l.w, l.h, parts), parts };
    }),
    ...p.files,
  ].filter((c) => (p.fixedParts === null || c.parts === p.fixedParts) && c.px >= FLOOR_PX && !(c.day && p.inPackDays.has(c.day))).sort(cmp);
  const hasNew = (c: Cand): boolean => c.kind !== 'live';
  const pick = cands.find((c) => !hasNew(c) || p.freeSlots > 0) ?? null;
  if (pick) return { pick, parts: pick.parts, why: null };
  return { pick: null, parts: null, why: p.files.length === 0 && cands.length === 0 ? 'no group photo passes the checks and the eyes' : p.freeSlots === 0 ? 'no free slot (six live photos)' : 'no group photo fits its numbered parts' };
}
