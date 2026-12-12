// Run O1, lot SEO-2B (SEO2): preloaded with NODE_OPTIONS="--import <this file>" into a local server of apps/quiz. The server is started with
// NEXT_PUBLIC_SUPABASE_URL=https://seo2b-fixture.supabase.co, a name that matches the image hosts of next.config.ts (a group photo is rendered with next/image), and
// this file sends every request to that name to the local head fixture (head-fixture.mjs) instead. No other request is touched; nothing leaves the machine for it.
const HOST = 'https://seo2b-fixture.supabase.co';
const TARGET = process.env.SEO2B_FIXTURE ?? 'http://127.0.0.1:3126';
const original = globalThis.fetch;

globalThis.fetch = function fixtureFetch(input, init) {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!url.startsWith(HOST)) return original(input, init);
  const to = TARGET + url.slice(HOST.length);
  return typeof input === 'string' || input instanceof URL ? original(to, init) : original(new Request(to, input), init);
};
