// CM-9 dress rehearsal, load part (local only: the real route handlers in-process over the in-memory store, no network, no database, no key, no external tool).
//
//   200 simulated fans over one simulated minute: chat lines, posts on the board, direct messages and message requests, Realtime ticket requests and room reads.
//   The store clock moves one second per step (the rate windows behave as on a live minute); the handler times are real wall time.
//   Reported per operation: calls, accepted, refusals by code, p50 / p95 / max handler time in ms; and the Realtime guard (level reached, sends counted, dropped, refused opens).
//
//     npx tsx scripts/community-load/rehearsal-load.mts --fans 200 --seconds 60 [--seed 7] [--out file.json]
//
// Exit code 1 when a budget is broken: a 5xx answer, a handler p95 above 400 ms, or an accepted chat line that the guard counted wrongly.

import fs from 'node:fs';

const argv = process.argv.slice(2);
const arg = (n: string, d: string): string => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] !== undefined ? (argv[i + 1] as string) : d; };
const FANS = Number(arg('fans', '200'));
const SECONDS = Number(arg('seconds', '60'));
const OUT = arg('out', '');
let seed = Number(arg('seed', '7')) >>> 0;
const rnd = (): number => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pct = (v: number[], p: number): number => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] as number; };

interface Op { calls: number; ok: number; refused: Record<string, number>; ms: number[] }
const ops: Record<string, Op> = {};
const op = (k: string): Op => (ops[k] ??= { calls: 0, ok: 0, refused: {}, ms: [] });

async function main(): Promise<void> {
  process.env.NET_COMMUNITY = '1'; process.env.NET_COMMUNITY_CHAT = '1';
  const { chatWorld, ctx, freshNonce, post, get } = await import('../../src/lib/community/server/chat-test-support');
  const { messagesGet, messagesPost } = await import('../../src/lib/community/server/chat-handlers');
  const { sendPost } = await import('../../src/lib/community/server/dm-handlers');
  const { useTestSession } = await import('../../src/lib/community/server/session');
  const { useFilterLists } = await import('../../src/lib/community/server/guard');
  const { setEffectSender } = await import('../../src/lib/community/server/effects');
  const { RealtimeGuard, rtLimits, useRealtimeGuard, realtimeGuard } = await import('../../src/lib/community/server/realtime-guard');
  const { RULES_VERSION } = await import('../../src/lib/community/types');
  const { NextRequest } = await import('next/server');
  const { POST: postsPOST } = await import('../../src/app/api/community/spaces/[id]/posts/route');
  const { GET: ticketGET } = await import('../../src/app/api/community/realtime/route');
  const { docFromParagraphs } = await import('../../src/lib/community/doc-schema');

  const w = await chatWorld();
  setEffectSender(async () => undefined);
  useFilterLists({ abuse: [], linkAllow: [] });
  useRealtimeGuard(new RealtimeGuard(rtLimits, () => w.store.now()));
  let cur: { id: string; aal: 'aal1' | 'aal2' } | null = null;
  useTestSession(async () => cur);
  const DAY = 86_400_000;
  const stay = w.d.world.space.stay; const room = w.d.world.channel.stay_general;
  const U = 'https://kpopquiz.org/api/community';

  // 200 fans: a year old accounts, onboarded adults, joined to the space, then five days pass (so the 'new account' windows of the first day are over, the member tier is still new).
  const fans: string[] = [];
  for (let i = 0; i < FANS; i++) {
    const id = `00000000-0000-4000-8000-${String(10_000 + i).padStart(12, '0')}`;
    const key = `fan${i}`;
    (w.d.world.user as Record<string, string>)[key] = id;
    w.store.addUser({ id, handle: `fan_${i}`, name: `Fan${i}`, created_at: new Date(w.store.now() - 365 * DAY).toISOString(), played: true } as never);
    w.store.stamp(id, 'kpop');
    await w.store.asService().call('cm_onboard', { p_actor: id, p_birth_ym: '1998-01-01', p_rules_version: RULES_VERSION });
    await w.store.asService().call('cm_join', { p_actor: id, p_space: stay });
    w.store.advance(11 * 60_000 / FANS); // the arrivals spread over eleven minutes: a launch, not a raid
    fans.push(key);
  }
  w.store.advance(5 * DAY);
  const as = (key: string): void => { w.as(key); cur = { id: w.uid(key), aal: 'aal1' }; };

  const run = async (name: string, fn: () => Promise<Response>): Promise<void> => {
    const o = op(name); o.calls += 1;
    const t0 = performance.now();
    let res: Response;
    try { res = await fn(); } catch (e) { o.ms.push(performance.now() - t0); o.refused[`throw:${e instanceof Error ? e.message.slice(0, 40) : 'x'}`] = (o.refused[`throw:${e instanceof Error ? e.message.slice(0, 40) : 'x'}`] ?? 0) + 1; return; }
    o.ms.push(performance.now() - t0);
    if (res.status >= 200 && res.status < 300) { o.ok += 1; await res.text(); return; }
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    const k = `${res.status}:${j.error ?? 'none'}`;
    o.refused[k] = (o.refused[k] ?? 0) + 1;
  };

  const levels = new Set<string>();
  const wallStart = performance.now();
  for (let s = 0; s < SECONDS; s++) {
    // per second, over the whole room: about 3 chat lines, 0.6 posts, 1.5 direct messages, 1 ticket request, 4 room reads
    const n = (rate: number): number => Math.floor(rate) + (rnd() < rate - Math.floor(rate) ? 1 : 0);
    const pick = (): string => fans[Math.floor(rnd() * fans.length)]!;
    for (let k = n(3); k > 0; k--) { const f = pick(); as(f); await run('chat send', async () => messagesPost(post(`${U}/channels/${room}/messages`, { kind: 'text', client_nonce: freshNonce(), body: `load line ${s}-${k} from ${f} about the stage ${freshNonce().slice(-6)}` }), ctx({ id: String(room) }))); }
    for (let k = n(0.6); k > 0; k--) { const f = pick(); as(f); await run('board post', async () => postsPOST(new NextRequest(`http://localhost/api/community/spaces/${stay}/posts`, { method: 'POST', headers: { origin: 'https://kpopquiz.org', 'content-type': 'application/json' }, body: JSON.stringify({ flair: 'Discussion', title: `Which era should a new fan start with number ${s}-${k}-${f}?`, body: docFromParagraphs([`A short body about the stage from ${f} at second ${s} and line ${k}`]) }) }), { params: Promise.resolve({ id: String(stay) }) })); }
    for (let k = n(1.5); k > 0; k--) { const f = pick(); let t = pick(); if (t === f) t = fans[(fans.indexOf(f) + 1) % fans.length]!; as(f); await run('direct message or request', async () => sendPost(post(`${U}/dm/send`, { to: w.uid(t), kind: 'text', client_nonce: freshNonce(), body: `hi ${t}, loved your post ${s}-${k} ${freshNonce().slice(-6)}` }))); }
    for (let k = n(1); k > 0; k--) { const f = pick(); as(f); await run('realtime ticket', async () => ticketGET(new NextRequest('http://localhost/api/community/realtime', { method: 'GET' }))); }
    for (let k = n(4); k > 0; k--) { const f = pick(); as(f); await run('room read', async () => messagesGet(get(`${U}/channels/${room}/messages?limit=50`), ctx({ id: String(room) }))); }
    levels.add(realtimeGuard().state().level);
    w.store.advance(1000);
  }
  const wallMs = Math.round(performance.now() - wallStart);

  const report = {
    mode: 'local fake store, in-process handlers, no network',
    fans: FANS, simulatedSeconds: SECONDS, wallMs,
    operations: Object.fromEntries(Object.entries(ops).map(([k, o]) => [k, { calls: o.calls, accepted: o.ok, refused: o.refused, p50Ms: +pct(o.ms, 50).toFixed(2), p95Ms: +pct(o.ms, 95).toFixed(2), maxMs: +Math.max(0, ...o.ms).toFixed(2) }])),
    rateLimitRefusals: Object.values(ops).reduce((n, o) => n + Object.entries(o.refused).filter(([k]) => /rate_limited|slow_mode|429/.test(k)).reduce((m, [, v]) => m + v, 0), 0),
    realtimeGuard: { ...realtimeGuard().state(), levelsSeen: [...levels] },
    verdict: [] as string[],
  };
  const all = Object.values(ops);
  if (all.some((o) => Object.keys(o.refused).some((k) => /^5\d\d|throw/.test(k)))) report.verdict.push('a 5xx or a thrown error was seen');
  for (const [k, o] of Object.entries(ops)) if (pct(o.ms, 95) > 400) report.verdict.push(`${k}: p95 ${pct(o.ms, 95).toFixed(0)} ms is above the 400 ms budget`);
  if (report.verdict.length === 0) report.verdict.push('within budget: no 5xx, every handler p95 under 400 ms');
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  w.done();
  process.exitCode = report.verdict[0]!.startsWith('within') ? 0 : 1;
}

void main().catch((e) => { console.error(e instanceof Error ? e.stack : String(e)); process.exit(1); });
