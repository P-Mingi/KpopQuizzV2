// CARDS-DESIGN-2, lane ART: the light of a card (setLight writes the three numbers on the moving layers only, and the lean on the tilt node),
// the tilt (nothing in reduced motion, the iOS gyroscope permission asked on a tap and never at load) and cardsReady (never waits past its timeout).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Fn = (e: unknown) => void;
function node(extra: Partial<{ mv: unknown[]; tilt: unknown }> = {}): { el: HTMLElement; fire: (t: string, e?: unknown) => void; style: Map<string, string>; classes: Set<string>; dataset: Record<string, string> } {
  const handlers = new Map<string, Fn[]>();
  const style = new Map<string, string>();
  const classes = new Set<string>();
  const dataset: Record<string, string> = {};
  const self = {
    style: { setProperty: (k: string, v: string) => style.set(k, v), removeProperty: (k: string) => style.delete(k), set transform(v: string) { style.set('transform', v); } },
    classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c), contains: (c: string) => classes.has(c) },
    dataset,
    addEventListener: (t: string, f: Fn) => handlers.set(t, [...(handlers.get(t) ?? []), f]),
    removeEventListener: (t: string, f: Fn) => handlers.set(t, (handlers.get(t) ?? []).filter((x) => x !== f)),
    getBoundingClientRect: () => ({ left: 100, top: 200, width: 200, height: 300 }),
    querySelectorAll: (q: string) => (q === '.kb-mv' ? (extra.mv ?? []) : []),
    querySelector: (q: string) => (q === '.kb-tilt' ? (extra.tilt ?? null) : null),
  };
  return { el: self as unknown as HTMLElement, fire: (t, e = {}) => (handlers.get(t) ?? []).forEach((f) => f(e)), style, classes, dataset };
}
function layer(): { el: unknown; style: Map<string, string> } {
  const style = new Map<string, string>();
  return { el: { style: { setProperty: (k: string, v: string) => style.set(k, v), removeProperty: (k: string) => style.delete(k) } }, style };
}

let frames: Array<() => void>;
let rm: boolean;
beforeEach(() => {
  vi.resetModules();
  frames = [];
  rm = false;
  vi.stubGlobal('document', { querySelector: (q: string) => (q === '.bvc.rm' && rm ? {} : null) });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('window', { addEventListener: () => undefined, removeEventListener: () => undefined });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => { frames.push(f); return frames.length; });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
});
afterEach(() => { vi.unstubAllGlobals(); });
const flush = (n = 1): void => { for (let i = 0; i < n; i++) { const f = frames; frames = []; f.forEach((x) => x()); } };

describe('setLight', () => {
  it('writes the three numbers on the moving layers only, and the lean on the tilt node', async () => {
    const { setLight } = await import('./card-light');
    const a = layer(); const b = layer(); const tilt = { style: { transform: '' } };
    const c = node({ mv: [a.el, b.el], tilt });
    setLight(c.el, 0.5, -0.25, 1);
    expect(a.style.get('--lx')).toBe('0.5000');
    expect(a.style.get('--ly')).toBe('-0.2500');
    expect(b.style.get('--lo')).toBe('1.000');
    expect(c.style.has('--lx')).toBe(false);
    expect(tilt.style.transform).toBe('perspective(420cqi) rotateX(2.75deg) rotateY(7.50deg)');
    expect(c.classes.has('kb-lit')).toBe(true);
  });
  it('clamps x, y and on', async () => {
    const { setLight } = await import('./card-light');
    const a = layer();
    setLight(node({ mv: [a.el], tilt: { style: {} } }).el, 9, -9, 4);
    expect([a.style.get('--lx'), a.style.get('--ly'), a.style.get('--lo')]).toEqual(['1.0000', '-1.0000', '1.000']);
  });
  it('resetLight puts the resting light back', async () => {
    const { setLight, resetLight } = await import('./card-light');
    const a = layer(); const tilt = { style: { transform: '', removeProperty(k: string) { if (k === 'transform') this.transform = ''; } } };
    const c = node({ mv: [a.el], tilt });
    setLight(c.el, 1, 1, 1);
    resetLight(c.el);
    expect(a.style.size).toBe(0);
    expect(tilt.style.transform).toBe('');
    expect(c.classes.has('kb-lit')).toBe(false);
  });
});

describe('attachTilt', () => {
  it('follows the mouse, springs back on leave, and cleans up', async () => {
    const { attachTilt } = await import('./card-light');
    const a = layer(); const c = node({ mv: [a.el], tilt: { style: {} } });
    const off = attachTilt(c.el);
    c.fire('pointermove', { pointerType: 'mouse', clientX: 300, clientY: 200 });
    flush(60);
    expect(Number(a.style.get('--lx'))).toBeGreaterThan(0.9);
    expect(Number(a.style.get('--ly'))).toBeLessThan(-0.9);
    c.fire('pointerleave');
    flush(120);
    expect(Math.abs(Number(a.style.get('--lx')))).toBeLessThan(0.02);
    off();
    c.fire('pointermove', { pointerType: 'mouse', clientX: 300, clientY: 200 });
    expect(frames.length).toBe(0);
  });
  it('ignores a finger that is not pressed', async () => {
    const { attachTilt } = await import('./card-light');
    const c = node({ mv: [], tilt: { style: {} } });
    attachTilt(c.el);
    c.fire('pointermove', { pointerType: 'touch', clientX: 300, clientY: 300 });
    expect(frames.length).toBe(0);
  });
  it('does nothing in reduced motion', async () => {
    rm = true;
    const { attachTilt } = await import('./card-light');
    const c = node();
    attachTilt(c.el);
    c.fire('pointermove', { pointerType: 'mouse', clientX: 300, clientY: 300 });
    expect(frames.length).toBe(0);
  });
  it('steps aside for a card driven by script', async () => {
    const { attachTilt } = await import('./card-light');
    const c = node(); c.dataset.auto = '1';
    attachTilt(c.el);
    c.fire('pointermove', { pointerType: 'mouse', clientX: 300, clientY: 300 });
    expect(frames.length).toBe(0);
  });
  it('asks the iOS gyroscope permission on a tap, never at load; a refusal is silent', async () => {
    const ask = vi.fn(() => Promise.resolve('denied' as const));
    vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: () => undefined, DeviceOrientationEvent: { requestPermission: ask } });
    const { attachTilt } = await import('./card-light');
    const c = node({ mv: [], tilt: { style: {} } });
    attachTilt(c.el);
    expect(ask).not.toHaveBeenCalled();
    c.fire('pointerdown', { pointerType: 'touch', clientX: 150, clientY: 250 });
    c.fire('pointerdown', { pointerType: 'touch', clientX: 150, clientY: 250 });
    expect(ask).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect((window.addEventListener as unknown as ReturnType<typeof vi.fn>)).not.toHaveBeenCalled();
  });
  it('listens to the gyroscope at once where no permission exists', async () => {
    const add = vi.fn();
    vi.stubGlobal('window', { addEventListener: add, removeEventListener: () => undefined, DeviceOrientationEvent: function DO() { return undefined; } });
    const { attachTilt } = await import('./card-light');
    attachTilt(node().el);
    expect(add).toHaveBeenCalledWith('deviceorientation', expect.any(Function));
  });
});

describe('cardsReady', () => {
  it('never rejects and never waits past its timeout, even for a photo that never loads', async () => {
    const { cardsReady } = await import('./card-light');
    const never = { complete: false, naturalWidth: 0, addEventListener: () => undefined };
    const root = { querySelectorAll: () => [never] } as unknown as ParentNode;
    const t0 = Date.now();
    await expect(cardsReady(root, 60)).resolves.toBeUndefined();
    expect(Date.now() - t0).toBeLessThan(500);
  });
  it('resolves when the photos are decoded, and runs the registered preparations', async () => {
    const { cardsReady, registerCardPrep } = await import('./card-light');
    const decode = vi.fn(() => Promise.resolve());
    const im = { complete: true, naturalWidth: 10, decode };
    const prep = vi.fn(() => Promise.resolve());
    registerCardPrep(prep);
    await cardsReady({ querySelectorAll: () => [im] } as unknown as ParentNode);
    expect(decode).toHaveBeenCalled();
    expect(prep).toHaveBeenCalled();
  });
  it('survives a preparation that throws', async () => {
    const { cardsReady, registerCardPrep } = await import('./card-light');
    registerCardPrep(() => Promise.reject(new Error('x')));
    await expect(cardsReady({ querySelectorAll: () => [] } as unknown as ParentNode)).resolves.toBeUndefined();
  });
});
