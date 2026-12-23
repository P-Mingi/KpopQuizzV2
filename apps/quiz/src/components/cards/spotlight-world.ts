// CARDS-DESIGN-2 C2: the Spotlight world of a Full Art (kit DESIGN-PACK, "the Spotlight": the card's photo continues past the card,
// blurred, under two stage beams). Ported from the kit's worldImage and beamSprite, written for the product:
// - the photo is loaded with crossOrigin anonymous, so the canvas stays readable; without CORS (a tainted canvas), a failed load or no
//   canvas, the world is null and the Full Art keeps today's palette takeover: the opening is complete either way;
// - the world is the backdrop, never the skin (kit C1 fix 4): only the left and right 22 % of the photo's top 55 % are drawn,
//   mirrored side by side into a 24 x 38 field, so no face is ever in it; then scaled up once to 120 x 190 (a free blur, no filter);
// - it is prepared when the opening starts and read synchronously at the hit, so the hit frame does no image work (kit R2 note 3).

/** The two strips of a photo that the world is made of: the left and right 22 % of its top 55 %. Pure, for the test. */
export function worldStrips(w: number, h: number): { sw: number; sh: number; leftX: number; rightX: number } {
  const sw = w * 0.22;
  return { sw, sh: h * 0.55, leftX: 0, rightX: w - sw };
}

export const WORLD_FIELD = { w: 24, h: 38 } as const;
export const WORLD_OUT = { w: 120, h: 190 } as const;
const MAX_CACHE = 12;

const pending = new Map<string, Promise<string | null>>();
const ready = new Map<string, string | null>();

function remember(src: string, url: string | null): void {
  ready.set(src, url);
  while (ready.size > MAX_CACHE) {
    const first = ready.keys().next().value as string;
    ready.delete(first);
    pending.delete(first);
  }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}

async function draw(src: string): Promise<string | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const img = await loadImage(src);
  if (!img || !img.naturalWidth || !img.naturalHeight) return null;
  const s = worldStrips(img.naturalWidth, img.naturalHeight);
  const field = document.createElement('canvas');
  field.width = WORLD_FIELD.w; field.height = WORLD_FIELD.h;
  const f = field.getContext('2d');
  if (!f) return null;
  try { f.filter = 'saturate(.7)'; } catch { /* no canvas filter: full saturation */ }
  const half = WORLD_FIELD.w / 2;
  f.drawImage(img, s.leftX, 0, s.sw, s.sh, 0, 0, half, WORLD_FIELD.h);
  f.drawImage(img, s.rightX, 0, s.sw, s.sh, half, 0, half, WORLD_FIELD.h);
  const out = document.createElement('canvas');
  out.width = WORLD_OUT.w; out.height = WORLD_OUT.h;
  const o = out.getContext('2d');
  if (!o) return null;
  o.imageSmoothingQuality = 'high';
  o.translate(WORLD_OUT.w / 2, WORLD_OUT.h / 2); o.scale(1.6, 1.6);
  o.drawImage(field, -WORLD_OUT.w / 2, -WORLD_OUT.h / 2, WORLD_OUT.w, WORLD_OUT.h);
  // A photo served without CORS taints the canvas: toDataURL throws, prepareWorld turns it into null (the takeover stays).
  return out.toDataURL('image/png');
}

/** Starts the world of a photo (once per photo, bounded cache). Resolves to a data URL, or null: then the palette takeover stays. */
export function prepareWorld(src: string, make: (src: string) => Promise<string | null> = draw): Promise<string | null> {
  const hit = pending.get(src);
  if (hit) return hit;
  const p = make(src).catch(() => null).then((url) => { remember(src, url); return url; });
  pending.set(src, p);
  return p;
}

/** The world of a photo if it is ready now: a URL, null (it failed, the takeover stays), or undefined (still being made). */
export function worldNow(src: string): string | null | undefined {
  return ready.has(src) ? ready.get(src)! : undefined;
}

const beams = new Map<string, string>();
/** A soft stage beam (a narrow top, a wide fading foot), drawn once per colour: six stacked translucent trapezoids. */
export function beamSprite(rgb: string): string {
  const hit = beams.get(rgb);
  if (hit !== undefined) return hit;
  let url = '';
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const x = c.getContext('2d');
    if (x) {
      for (let i = 0; i < 6; i++) {
        const s = 1 - i * 0.14;
        const g = x.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0, `rgba(${rgb},${0.09 * s})`); g.addColorStop(0.6, `rgba(${rgb},${0.03 * s})`); g.addColorStop(1, `rgba(${rgb},0)`);
        x.fillStyle = g;
        x.beginPath(); x.moveTo(64 - 3 * s, 0); x.lineTo(64 + 3 * s, 0); x.lineTo(64 + 64 * s, 256); x.lineTo(64 - 64 * s, 256); x.closePath(); x.fill();
      }
      url = c.toDataURL('image/png');
    }
  }
  beams.set(rgb, url);
  return url;
}

export const BEAM_PINK = '255,170,220';
export const BEAM_BLUE = '150,215,255';

/** Test only: forget every world. */
export function resetWorlds(): void { pending.clear(); ready.clear(); beams.clear(); }
