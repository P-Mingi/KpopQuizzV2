# The card module contract (design agents D1-A, D1-B and D2)

Each card direction lives in `W/design/cards/A/` or `W/design/cards/B/` and ships one ES module `cards.js` (no framework, no
build step, no network: fonts and textures local or generated) that injects its own stylesheet and exports:

```js
export const DIRECTION = { id: 'A', name: 'short name of the direction' };
// card: a row of W/context/photos.json; an optional `rarity` field ('C','U','R','SR','UR','L') overrides the row's rarity,
// so any photo can be shown in any edition. Photo URLs resolve with setAssetBase (default: the folder W/context/).
export function setAssetBase(url) {}
export function cardEl(card, opts) {}      // -> HTMLElement. opts: { w: width in px (36 to 420), live: true to attach tilt and motion,
                                           //    owned: false for a "missing" ghost, isNew: bool (no stamp drawn by the card; D2 draws stamps) }
export function cardBackEl(opts) {}        // -> HTMLElement. opts: { w, tell: null or 'R','SR','UR','L' (an optional pre-flip glint the
                                           //    opening may ask for; a direction may ignore it) }
export function setLight(el, x, y, on) {}  // x, y in -1..1: lean and move the light by hand (screenshots, scripted motion). on: 0..1.
export function attachTilt(el) {}          // pointer + deviceorientation tilt; returns a cleanup function. Respects reduced motion.
export async function ready(root) {}       // resolves when fonts are loaded and every image under root decoded.
```

Size behaviour: the element is exactly `w` px wide and `round(w / 0.6472)` px high (the photocard ratio of our 640 x 989 photos).
Everything inside scales with the width (container query units, like the product). Below 150 px the card switches to its
binder layout by itself; at 287 px and up it is the full layout.

D2 builds the opening against this contract. Until a direction exists, D2 uses `W/design/pack/kit-adapter.js`, an adapter
with the same exports over today's kit cards. The opening page picks the module with `?cards=A`, `?cards=B` or `?cards=kit`.
