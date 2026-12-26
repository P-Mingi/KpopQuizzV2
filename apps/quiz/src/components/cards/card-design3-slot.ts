// CARDS-V4: the face renderer of the new design (card-design3.tsx) is fetched on demand, as its stylesheet is: a Cards page with NET_CARDS_DESIGN3 off never
// asks for it, and its code is in no chunk the page loads first. card-design3.tsx puts its renderer here when it is evaluated (by the import below, or by
// a test that imports it); card-art.tsx reads it from here, never with a static import. The provider waits for it while the flag is on
// (card-design3-ctx.tsx), so every card below renders at once, on the server and in the static renders of the opening.
import type { Design3Back, Design3Card, Design3Defs } from './card-design3';

export interface Design3Api {
  Design3Card: typeof Design3Card;
  Design3Back: typeof Design3Back;
  Design3Defs: typeof Design3Defs;
}

let api: Design3Api | null = null;
let loading: (Promise<Design3Api> & { status?: string; value?: Design3Api }) | null = null;

/** Called once by card-design3.tsx when it is evaluated. */
export function registerDesign3(a: Design3Api): void {
  api = a;
}
/** The renderer, or null before card-design3.tsx was evaluated. */
export function design3Api(): Design3Api | null {
  return api;
}
/** Fetches card-design3.tsx once. The promise says it is fulfilled (status and value, as React's use() reads them), so a render after it resolves never waits.
 *  Every render with the flag on calls use() on this one promise, whether the renderer is there yet or not: React forbids a component that suspended on
 *  use() to skip it when it renders again. When card-design3.tsx was evaluated first (a server render, a test), the promise is fulfilled from the start. */
export function loadDesign3(): Promise<Design3Api> {
  if (!loading && api) {
    const done: Promise<Design3Api> & { status?: string; value?: Design3Api } = Promise.resolve(api);
    done.status = 'fulfilled'; done.value = api;
    loading = done;
  }
  if (!loading) {
    const p: Promise<Design3Api> & { status?: string; value?: Design3Api } = import('./card-design3').then(() => api!);
    p.then((a) => { p.status = 'fulfilled'; p.value = a; }, () => { loading = null; });
    loading = p;
  }
  return loading;
}
