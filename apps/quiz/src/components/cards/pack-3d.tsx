'use client';

// KpopCards DESIGN-2 (lane PACK): the booster. A printed pillow pack in CSS 3D, drawn once and moved by the opening through a handle (Pack3DHandle of
// design2-contract.ts): a film body in one ink, spot foil under a static mask, a crowd of lightstick dots, a gloss sticker, metallised crimps, two tear
// notches and a ragged tear line made of 16 strips. Only transform and opacity ever move, no blend mode, no filter on a moving subtree. The Golden pack
// is another material (pearl foil, a black obi), not a colourway. At rest the pack costs nothing: no timer, no animation, textures made once and cached.
import { useId, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';

import { ODDS, RARITY_LABEL } from '@/lib/cards/rules';

import { colorwayOf, seriesName } from './pack-inks';
import { GEM, NS, PACK_RATIO, RARITY_ORDER, STRIP_H, brushURL, grainURL, packMasks, polyBody, polyFlap, polyRim, polyStrip, polyWhole, ragAt } from './pack-shape';

import type { Pack3DHandle, Pack3DProps } from './design2-contract';
import '@/styles/cards/cards-pack.css';

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const smooth = (t: number): number => t * t * (3 - 2 * t);
const LOTS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
const MASCOT = '/mascot/mascot-default.png';
/** 1 in N cards of an edition, from the published odds (rules.ts ODDS). */
const ONE_IN = RARITY_ORDER.map((r) => Math.round(100 / ODDS[r]));

let SHAPES_IN = false;
/** The clip paths are the same for every pack (percent of the pack), so they are written once into one style element, not into every pack. */
function ensureShapes(): void {
  if (SHAPES_IN || typeof document === 'undefined') return;
  SHAPES_IN = true;
  const whole = polyWhole();
  let css = `.bvc .kp-face,.bvc .kp-back .kpf{clip-path:${whole}}.bvc .kp.torn .kp-face{clip-path:${polyBody()}}.bvc .kp-rim .kp-rw i{clip-path:${polyRim()}}`;
  for (let i = 0; i < NS; i++) css += `.bvc .kp-strip:nth-child(${i + 1}){clip-path:${polyStrip(i)}}`;
  css += `.bvc .kp-strip.lite{clip-path:${polyFlap()}}`;
  const s = document.createElement('style');
  s.setAttribute('data-kp-shapes', '');
  s.textContent = css;
  document.head.appendChild(s);
}

function Gem({ r }: { r: keyof typeof GEM }): React.ReactElement {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={GEM[r]} /></svg>;
}

function Sticker({ id }: { id: string }): React.ReactElement {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs><path id={`${id}t`} d="M50 50m-34 0a34 34 0 1 1 68 0" /></defs>
      <circle cx="50" cy="50" r="48" fill="#FBFAF7" />
      <circle cx="50" cy="50" r="45.2" fill="none" stroke="#16131C" strokeWidth=".7" />
      <text fontFamily="inherit" fontWeight={900} fontSize="9.6" letterSpacing="1.4" fill="#16131C" className="kp-st-t"><textPath href={`#${id}t`} startOffset="50%" textAnchor="middle">5 PHOTOCARDS</textPath></text>
      <image href={MASCOT} x="28" y="28" width="44" height="44" />
    </svg>
  );
}

const Crimp = ({ pos }: { pos: 't' | 'b' }): React.ReactElement => <i className={`kp-crimp ${pos}`}><i className="kp-m-crimp" /></i>;

/** The face, printed. The back seam carries what is not on the front: the six editions with their odds, the small print and the lot. */
function Face({ golden, series, id }: { golden: boolean; series: string; id: string }): React.ReactElement {
  return (
    <div className={`kpf ${golden ? 'kpf-gold' : 'kpf-reg'}`}>
      <i className="kpf-ink" />
      {golden ? null : <i className="kpf-tone" />}
      {golden ? <div className="kpf-pearl"><i className="kp-m-pbase p-base" /><i className="kp-m-piri p-iri" /><i className="kp-m-pspec p-spec" /></div> : null}
      <div className="kpf-gloss"><i className="kp-m-band g-band" /></div>
      {golden ? <i className="kpf-heroink" /> : null}
      {golden ? <div className="kpf-obi"><i className="kp-m-obi o-sheen" /><span className="o-t">Golden pack</span><span className="o-s">Card 5 is Holo or better</span><span className="o-n">Every 10th pack</span></div> : null}
      <div className="kpf-print">
        <span className="wm">KPOPCARDS</span>
        <span className="ser">Series 1 <i />{series}</span>
        <span className="nt l" /><span className="nt r" />
      </div>
      <div className="kpf-foil"><i className="kp-m-fbase f-base" /><i className="kp-m-fholo f-holo" /><i className="kp-m-fspec f-spec" /></div>
      <div className="kpf-sticker"><div className="st-in"><Sticker id={id} /><i className="kp-m-stspec st-spec" /></div></div>
      <i className="kpf-vol" /><i className="kp-m-sheen kpf-sheen" />
      <Crimp pos="t" /><Crimp pos="b" />
    </div>
  );
}

function Back({ golden, lot }: { golden: boolean; lot: string }): React.ReactElement {
  return (
    <div className={`kpf ${golden ? 'kpf-gold' : 'kpf-reg'} back`}>
      <i className="kpf-ink" />
      {golden ? <div className="kpf-pearl still"><i className="p-base" /></div> : null}
      <div className="pb">
        <p className="pb-h">1 of 6 editions</p>
        <ul className="pb-ed">
          {RARITY_ORDER.map((r, i) => <li key={r} className={golden && (r === 'C' || r === 'U') ? 'dim' : undefined}><Gem r={r} /><span>{RARITY_LABEL[r]}</span><em>{`1 in ${ONE_IN[i]}`}</em></li>)}
        </ul>
        <p className="pb-sp">{`5 photocards, each one of 6 editions. ${golden ? 'Golden pack: card 5 is Holo or better. ' : ''}Odds for every edition at bunnyverse.org/kpopcards/odds. Free game, no purchase needed.`}</p>
        <p className="pb-lot">{`BV1 · SERIES 1 · LOT 2612 · ${lot}`}</p>
      </div>
      <i className="fin" /><i className="kpf-vol" />
      <Crimp pos="t" /><Crimp pos="b" />
    </div>
  );
}

/** One strip of the flap carries only what lies above the tear line (ink, pearl, shading, the top crimp), so sixteen copies stay cheap. */
function flapHTML(golden: boolean): string {
  return `<div class="kpf ${golden ? 'kpf-gold' : 'kpf-reg'} flap"><i class="kpf-ink"></i>${golden ? '<div class="kpf-pearl still"><i class="p-base"></i><i class="p-iri"></i></div>' : ''}<i class="kpf-vol"></i><i class="kp-crimp t"><i class="kp-m-crimp"></i></i></div>`;
}

interface Movers { readonly [k: string]: readonly HTMLElement[] }
const MOVER_KEYS = ['fbase', 'fholo', 'fspec', 'band', 'sheen', 'stspec', 'crimp', 'pbase', 'piri', 'pspec', 'obi'] as const;

/** `lite`: the tear is one piece, not sixteen strips (the five mini packs of Open 5, which tear at once with one slide). */
export function Pack3D({ kind, w, theme = null, lot, floor = true, className, lite = false, ref }: Pack3DProps & { readonly lite?: boolean }): React.ReactElement {
  const W = Math.round(w);
  const H = Math.round(W / PACK_RATIO);
  const golden = kind === 'golden';
  const cw = useMemo(() => colorwayOf(theme), [theme]);
  const series = seriesName(theme);
  const rootRef = useRef<HTMLDivElement>(null);
  const uid = `kps${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const lotText = (lot ?? LOTS[0]).slice(0, 8).toUpperCase();
  const D = Math.round(W * 0.055);

  const st = useRef({ tear: 0, dir: 1 as 1 | -1, torn: false, stripsMade: false });
  const parts = useRef<{ float: HTMLElement; obj: HTMLElement; shadow: HTMLElement; box: HTMLElement; rimW: HTMLElement; rimI: HTMLElement; tearFront: HTMLElement; beam: HTMLElement; bloom: HTMLElement; leak: HTMLElement; emerge: HTMLElement; strips: HTMLElement[]; m: Movers } | null>(null);

  // the pieces the handle moves, found once after the mount
  useLayoutEffect(() => {
    ensureShapes();
    const el = rootRef.current;
    if (!el) return;
    const q = (s: string): HTMLElement => el.querySelector<HTMLElement>(s)!;
    const m: Record<string, readonly HTMLElement[]> = {};
    for (const k of MOVER_KEYS) m[k] = [...el.querySelectorAll<HTMLElement>(`.kp-face .kp-m-${k}`)];
    el.style.setProperty('--grain', `url(${grainURL()})`);
    el.style.setProperty('--brush', `url(${brushURL()})`);
    parts.current = { float: q('.kp-float'), obj: q('.kp-obj'), shadow: q('.kp-shadow'), box: q('.kp-strips'), rimW: q('.kp-rw'), rimI: q('.kp-rw i'), tearFront: q('.kp-front-tear'), beam: q('.kp-beam'), bloom: q('.kp-bloom'), leak: q('.kp-leak'), emerge: q('.kp-emerge'), strips: [], m };
  }, []);

  // the printed masks, painted once per size and kind (cached), then set on the three layers that use them
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let live = true;
    const family = getComputedStyle(el).fontFamily || 'Archivo';
    void packMasks(W, kind, family).then((mk) => {
      if (!live) return;
      const set = (sel: string, url: string | undefined): void => { const n = el.querySelector<HTMLElement>(sel); if (n && url) { n.style.maskImage = `url(${url})`; n.style.setProperty('-webkit-mask-image', `url(${url})`); } };
      set('.kp-face .kpf-foil', mk.foil);
      set('.kp-face .kpf-gloss', mk.gloss);
      set('.kp-face .kpf-tone', mk.tone);
      const hi = el.querySelector<HTMLElement>('.kp-face .kpf-heroink');
      if (hi && mk.ink) hi.style.backgroundImage = `url(${mk.ink})`;
      el.classList.add('masked');
    });
    return () => { live = false; };
  }, [W, kind]);

  useImperativeHandle(ref, (): Pack3DHandle => {
    const T = (list: readonly HTMLElement[] | undefined, s: string): void => { if (list) for (const e of list) e.style.transform = s; };
    const O = (list: readonly HTMLElement[] | undefined, v: string): void => { if (list) for (const e of list) e.style.opacity = v; };
    const t3 = (x: number, y: number, r = 0): string => `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)${r ? ` rotate(${r}deg)` : ''}`;
    const makeStrips = (): void => {
      const p = parts.current;
      if (!p || st.current.stripsMade) return;
      st.current.stripsMade = true;
      if (lite) {
        p.box.innerHTML = `<div class="kp-strip lite" style="left:0;width:${W}px;height:${((STRIP_H / 100) * H).toFixed(2)}px"><div class="kp-flapc" style="left:0">${flapHTML(golden)}</div></div>`;
        p.strips = [...p.box.querySelectorAll<HTMLElement>('.kp-strip')];
        return;
      }
      let html = '';
      for (let i = 0; i < NS; i++) html += `<div class="kp-strip" style="left:${((i * W) / NS).toFixed(2)}px;width:${(W / NS + (i < NS - 1 ? 0.7 : 0)).toFixed(2)}px;height:${((STRIP_H / 100) * H).toFixed(2)}px"><div class="kp-flapc" style="left:${((-i * W) / NS).toFixed(2)}px">${flapHTML(golden)}</div></div>`;
      p.box.innerHTML = html;
      p.strips = [...p.box.querySelectorAll<HTMLElement>('.kp-strip')];
    };
    const api: Pack3DHandle = {
      get el(): HTMLDivElement { return rootRef.current!; },
      w: W,
      h: H,
      pose(tiltX, tiltY, t, calm = 1, still = false) {
        const p = parts.current;
        if (!p) return;
        const fy = still ? 0 : Math.sin(t * 1.25) * 5;
        const fr = still ? 0 : Math.sin(t * 0.97) * 0.6;
        p.float.style.transform = `translate3d(0,${fy.toFixed(2)}px,0) rotate(${fr.toFixed(2)}deg)`;
        p.obj.style.transform = `rotateX(${(tiltX * calm).toFixed(2)}deg) rotateY(${(tiltY * calm).toFixed(2)}deg)`;
        p.shadow.style.transform = `translate3d(${((tiltY * 6) / 19).toFixed(1)}px,0,0) scale(${(1 - fy * 0.012).toFixed(3)},1)`;
      },
      light(x, y) {
        const p = parts.current;
        if (!p) return;
        const m = p.m;
        T(m.fbase, t3(-0.33 * W * x, -0.1 * H * y));
        T(m.fholo, t3(-0.78 * W * x, -0.28 * H * y, 22));
        T(m.fspec, t3(-0.78 * W * x, -0.28 * H * y, 22));
        T(m.band, t3(-0.72 * W * x, -0.36 * H * y, 28));
        T(m.sheen, t3(-0.54 * W * x, -0.04 * H * y, 6));
        T(m.stspec, `translate3d(${(x * -34).toFixed(1)}%,${(y * -30).toFixed(1)}%,0)`);
        T(m.crimp, t3(-0.66 * W * x, 0));
        T(m.pbase, t3(-0.27 * W * x, -0.12 * H * y));
        T(m.piri, t3(0.42 * W * x, 0.2 * H * y));
        T(m.pspec, t3(-0.72 * W * x, -0.32 * H * y, 25));
        T(m.obi, t3(-0.84 * W * x, 0, 10));
        // the foil film is brightest at grazing angles: its opacity follows the lean, and the gloss monogram is unseen at rest
        const g = Math.min(1, Math.hypot(x, y));
        O(m.fholo, (0.75 + g * 0.25).toFixed(3));
        O(m.piri, (0.5 + g * 0.4).toFixed(3));
        O(m.band, Math.max(0, g * 1.3 - 0.15).toFixed(3));
      },
      setTear(prog, dir = st.current.dir) {
        const p = parts.current;
        const s = st.current;
        if (!p) return;
        s.tear = clamp(prog, 0, 1);
        s.dir = dir;
        if (s.tear > 0 && !s.torn) { s.torn = true; makeStrips(); rootRef.current?.classList.add('torn'); }
        const f = s.tear * NS;
        if (!lite) p.strips.forEach((strip, i) => {
          const k = dir > 0 ? i : NS - 1 - i;
          const l = clamp((f - k) / 2.4, 0, 1), e = smooth(l), far = clamp((f - k - 2.4) / 7, 0, 1);
          strip.style.transform = l <= 0 ? '' : `translate3d(${(dir * -e * far * 4).toFixed(2)}px,${(-e * H * (0.016 + far * 0.022)).toFixed(2)}px,0) rotateX(${(e * 38).toFixed(1)}deg) rotate(${(dir * -(e * 2.5 + far * 6)).toFixed(2)}deg)`;
        });
        const shown = dir > 0 ? s.tear - 1 : 1 - s.tear;
        p.rimW.style.transform = `translate3d(${(shown * 100).toFixed(2)}%,0,0)`;
        p.rimI.style.transform = `translate3d(${(-shown * 100).toFixed(2)}%,0,0)`;
        const x = (dir > 0 ? s.tear : 1 - s.tear) * W;
        p.tearFront.style.transform = `translate3d(${x.toFixed(1)}px,${((ragAt((x / W) * 100) / 100) * H).toFixed(1)}px,0)`;
        p.tearFront.style.opacity = s.tear > 0 && s.tear < 1 ? '1' : '0';
      },
      flap(t, dir, v) {
        const p = parts.current;
        if (!p) return;
        const b = p.box;
        if (t <= 0) { b.style.transform = ''; b.style.opacity = '1'; return; }
        const vx = dir * 230 * v, vy = -600 * v, vr = dir * 320 * v, g = 2300;
        b.style.transform = `translate3d(${(vx * t).toFixed(1)}px,${(vy * t + 0.5 * g * t * t).toFixed(1)}px,24px) rotate(${(vr * t).toFixed(1)}deg) rotateX(${Math.min(64, t * 170).toFixed(1)}deg)`;
        b.style.opacity = String(clamp(1 - (t - 0.3) / 0.36, 0, 1));
      },
      mouth(v) {
        const p = parts.current;
        if (!p) return;
        p.beam.style.opacity = clamp(v, 0, 1).toFixed(3);
        p.beam.style.transform = `translate3d(-50%,-100%,0) scale(${(0.4 + 0.6 * clamp(v, 0, 1.2)).toFixed(3)},${(0.2 + 0.9 * clamp(v, 0, 1.2)).toFixed(3)}) translateZ(${D / 2 + 2}px)`;
      },
      bloom(v) {
        const p = parts.current;
        if (!p) return;
        p.bloom.style.opacity = clamp(v, 0, 1).toFixed(3);
        p.bloom.style.transform = `translate3d(-50%,-50%,0) scale(${(1.6 - v * 1.2).toFixed(3)}) translateZ(${D / 2 + 2}px)`;
      },
      leak(v) { if (parts.current) parts.current.leak.style.opacity = clamp(v, 0, 1).toFixed(3); },
      setLightColor(rgb) { rootRef.current?.style.setProperty('--lc', rgb); },
      emerge(prog) {
        const p = parts.current;
        if (!p) return;
        p.emerge.style.transform = `translate3d(0,${(-prog * H * 0.5).toFixed(1)}px,0)`;
        p.emerge.style.opacity = prog > 0 ? '1' : '0';
      },
      reset() {
        const s = st.current;
        s.torn = false; s.tear = 0;
        rootRef.current?.classList.remove('torn');
        const p = parts.current;
        if (p) { p.box.innerHTML = ''; p.strips = []; s.stripsMade = false; }
        api.setTear(0); api.flap(0, s.dir, 1); api.mouth(0); api.bloom(0); api.leak(0); api.emerge(0);
      },
    };
    return api;
  }, [W, H, D, golden, lite]);

  const style: Vars = { '--W': `${W}px`, '--H': `${H}px`, '--D': `${D}px`, '--body': cw.body, '--mid': cw.mid, '--edge': cw.edge, '--dot': cw.dot, '--deep': cw.deep, '--crimp': cw.crimp, '--type': cw.type };
  const cls = `kp ${golden ? 'golden' : 'regular'}${floor ? '' : ' nofloor'}${lite ? ' lite' : ''}${className ? ` ${className}` : ''}`;
  return (
    <div ref={rootRef} className={cls} style={style} data-kp-kind={kind}>
      <i className="kp-shadow" />
      <i className="kp-leak"><i /><i /></i>
      <div className="kp-float"><div className="kp-obj">
        <div className="kp-back"><Back golden={golden} lot={lotText} /></div>
        <i className="kp-side l" /><i className="kp-side r" />
        <div className="kp-inner"><i /></div>
        <div className="kp-emerge" />
        <div className="kp-front">
          <div className="kp-face"><Face golden={golden} series={series} id={uid} /></div>
          <div className="kp-strips" />
          <div className="kp-rim"><div className="kp-rw"><i /></div></div>
          <i className="kp-front-tear" />
        </div>
        <i className="kp-beam" /><i className="kp-bloom" />
      </div></div>
    </div>
  );
}

