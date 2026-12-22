// KpopCards DESIGN-2 (C2): the five mini packs of Open 5 are the same printed pack as the single pack (Pack3D: BV1 film in the ink of the theme or the group,
// the Golden pack in pearl with the black obi), at 63 to 132 px. The engine mounts one Pack3D per slot and moves it through its handle, so there is no second
// drawing of a pack to keep in step. This file holds the parts that need no DOM: the size, the lot letters, the shell of a slot and the props of the pack.
import { PACK_RATIO } from './pack-shape';

import type { PackInks, Pack3DProps } from './design2-contract';

/** One lot letter per slot, printed on the back seam like the pack alone (the back is only seen when the pack tilts). */
export const MINI_LOTS = ['A', 'B', 'C', 'D', 'E'] as const;

/** The box of a mini pack of width `w`: the same ratio as the pack alone (Pack3D draws its height as round(w / PACK_RATIO)). */
export function miniPackBox(w: number): { w: number; h: number } {
  const W = Math.round(w);
  return { w: W, h: Math.round(W / PACK_RATIO) };
}

/** The shell of one slot: the foot shadow and the host where the printed pack is mounted. No pack face of the old drawing lives here. */
export function miniPackShell(): string {
  return '<i class="v7-mpk-sh"></i><div class="v7-mp-host"></div>';
}

/** The props of the printed pack of slot `k`: Golden in pearl when the opening is a Golden one, the ink of the theme or the group otherwise, no floor
 *  (the slot has its own foot shadow, and five floors would be five more layers) and a tear in one piece (`lite`: five packs tear at once, sixteen strips each is too heavy). */
export function miniPackProps(o: { k: number; w: number; golden: boolean; inks: PackInks | null | undefined }): Pick<Pack3DProps, 'kind' | 'w' | 'theme' | 'lot' | 'floor'> & { readonly lite: true } {
  return { kind: o.golden ? 'golden' : 'regular', w: miniPackBox(o.w).w, theme: o.inks ?? null, lot: MINI_LOTS[o.k % MINI_LOTS.length]!, floor: false, lite: true };
}
