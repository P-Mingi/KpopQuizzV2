// CARDS-DESIGN-2, lane ART: the Era two-ink picture. The photo is printed in two inks (night violet to pearl white) with a fine print grain, computed from
// the photo's own pixels in a Worker (OffscreenCanvas, never on the main thread), cached in memory per photo (bounded) and swapped in for the CSS filter look
// that the face carries meanwhile (.er-css in cards-face.css). Without a Worker, OffscreenCanvas, or a photo served with CORS headers, the CSS look stays:
// the card is complete either way. `cardsReady` (card-light) waits for the swap, so a reveal shows the final print.
import { registerCardPrep } from './card-light';

/** The ink print, on RGBA pixels in place. Self-contained on purpose: the Worker is built from this function's source (Function.prototype.toString). */
export function inkPixels(px: Uint8ClampedArray): void {
  let a = 1090 >>> 0; // A's seed
  const rnd = (): number => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const S = [[14, 6, 36], [62, 28, 138], [138, 92, 220], [234, 222, 255]]; // ink ramp: night, violet, lilac, pearl
  for (let i = 0; i < px.length; i += 4) {
    let t = (0.2126 * px[i]! + 0.7152 * px[i + 1]! + 0.0722 * px[i + 2]!) / 255;
    t = Math.pow(t, 1.3);
    t = t * t * (3 - 2 * t) * 0.7 + t * 0.3; // a print curve: deeper shadows, highlights held below paper white
    t = Math.min(1, Math.max(0, t + (rnd() - 0.5) * 0.035));
    const f = t * 3, k = Math.min(2, Math.floor(f)), m = f - k, p = S[k]!, q = S[k + 1]!;
    px[i] = p[0]! + (q[0]! - p[0]!) * m;
    px[i + 1] = p[1]! + (q[1]! - p[1]!) * m;
    px[i + 2] = p[2]! + (q[2]! - p[2]!) * m;
  }
}

/** The longest side of the working bitmap: about 120 ms on a phone, and the print grain stays fine at the sizes a card is shown. */
export const INK_MAX_SIDE = 480;

const WORKER_SRC = `const inkPixels=${inkPixels.toString()};
self.onmessage=async(e)=>{const{id,src,max}=e.data;try{const r=await fetch(src,{mode:'cors',credentials:'omit'});if(!r.ok)throw 0;const bmp=await createImageBitmap(await r.blob());
const s=Math.min(1,max/Math.max(bmp.width,bmp.height));const W=Math.max(1,Math.round(bmp.width*s)),H=Math.max(1,Math.round(bmp.height*s));
const c=new OffscreenCanvas(W,H);const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(bmp,0,0,W,H);const im=g.getImageData(0,0,W,H);inkPixels(im.data);g.putImageData(im,0,0);
const blob=await c.convertToBlob({type:'image/webp',quality:0.9});self.postMessage({id,blob});}catch(_){self.postMessage({id,blob:null});}};`;

const MAX_CACHE = 40;
const cache = new Map<string, Promise<string | null>>();
let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, (url: string | null) => void>();

function getWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof URL === 'undefined' || typeof Blob === 'undefined') return null;
  try {
    const w = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' })));
    w.onmessage = (e: MessageEvent<{ id: number; blob: Blob | null }>): void => {
      const done = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      done?.(e.data.blob ? URL.createObjectURL(e.data.blob) : null);
    };
    w.onerror = (): void => { waiting.forEach((f) => f(null)); waiting.clear(); worker = null; };
    worker = w;
  } catch { worker = null; }
  return worker;
}

/** The two-ink picture of a photo as an object URL, or null (no Worker, no CORS, a failure): then the CSS look stays. Cached per photo, bounded. */
export function eraInk(src: string): Promise<string | null> {
  const hit = cache.get(src);
  if (hit) { cache.delete(src); cache.set(src, hit); return hit; }
  const w = getWorker();
  const p = w
    ? new Promise<string | null>((resolve) => { const id = ++seq; waiting.set(id, resolve); w.postMessage({ id, src, max: INK_MAX_SIDE }); })
    : Promise.resolve<string | null>(null);
  cache.set(src, p);
  if (cache.size > MAX_CACHE) { const oldest = cache.keys().next().value; if (oldest !== undefined) cache.delete(oldest); }
  return p;
}

/** Swaps the two-ink picture into every Era photo under `root` that still carries the CSS look. Never rejects. */
export async function inkCards(root: ParentNode): Promise<void> {
  const imgs = [...root.querySelectorAll<HTMLImageElement>('img.er-css')];
  await Promise.all(imgs.map(async (img) => {
    const src = img.currentSrc || img.src;
    if (!src) return;
    const url = await eraInk(src);
    if (!url || !img.isConnected) return;
    img.removeAttribute('srcset');
    img.src = url;
    img.classList.remove('er-css');
  }));
}

registerCardPrep((root) => inkCards(root).catch(() => undefined));
