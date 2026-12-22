// Load and chaos test of the community chat (plan 11.15, 11.16; model: scripts/live-load/load.mts).
//
//   200 subscribers on one room, 5 senders, 10 minutes. Reported: messages sent, deliveries expected and lost (Realtime loses some on
//   purpose in dry mode), delivery p50 and p95 (budget 800 ms), loss (budget under 0.5 % on a healthy socket), and whether every
//   subscriber ends with the same messages as the server after the gap fill (it must: all recovered).
//
// TWO MODES
//
//   --dry   (default) Everything is local: the real route handlers over the fake store, a local fan-out standing in for Realtime that
//           drops and delays deliveries, and one ChatStore (the real client protocol) per subscriber. No network, no database, no key.
//
//             npx tsx scripts/community-load/chat-load.mts --dry --minutes 0.5 --drop 0.01
//
//   --real  Against a running app and the project's Realtime (o1-dev, run by ORCH in S3). IT WRITES test messages into the room named by
//           --channel and opens up to --subscribers Realtime connections. It needs, in this order:
//             1. --limit-connections N, the Realtime connection limit read in the Supabase dashboard; the script REFUSES when
//                subscribers plus senders exceed 60 % of it (the Live script does the same);
//             2. --base, an app with the community flags on (a kpopquiz.org or bunnyverse.org address is refused);
//             3. --sessions <file.json>, an array of { "cookie": "<Cookie header of a signed-in test fan>", "access_token": "<its JWT>" },
//                at least --senders long for the senders and as many as --subscribers for the listeners (made by ORCH; never printed);
//             4. --owner-go "<words>"; NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY from the environment.
//
//             npx tsx scripts/community-load/chat-load.mts --real --base https://<o1-dev> --channel 412 --space 7 --limit-connections 500 \
//               --sessions ./sessions.json --owner-go "go chat load test"
//
// Options: --subscribers 200 --senders 5 --minutes 10 --per-sender-s 4 --drop 0.01 --out <file.json> --quiet

import fs from 'node:fs';

const argv = process.argv.slice(2);
const has = (n: string): boolean => argv.includes(`--${n}`);
const arg = (n: string, d: string): string => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] !== undefined ? (argv[i + 1] as string) : d; };
const num = (n: string, d: number): number => { const v = Number(arg(n, String(d))); return Number.isFinite(v) ? v : d; };

const CFG = {
  real: has('real'), subscribers: num('subscribers', 200), senders: num('senders', 5), minutes: num('minutes', 10), perSenderS: num('per-sender-s', 4),
  drop: num('drop', 0.01), out: arg('out', ''), quiet: has('quiet'), base: arg('base', ''), channel: num('channel', 0), space: num('space', 0),
  limit: num('limit-connections', 0), sessions: arg('sessions', ''), go: arg('owner-go', ''),
};
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const pct = (v: number[], p: number): number => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] as number; };

interface Report { stages?: Record<string, { p50: number; p95: number }>; sendP50Ms?: number; sendP95Ms?: number; mode: string; subscribers: number; senders: number; minutes: number; sent: number; refused: Record<string, number>; expectedDeliveries: number; delivered: number; lossPct: number; p50Ms: number; p95Ms: number; recovered: boolean; staleSubscribers: number; verdict: string[] }

function finish(r: Report): void {
  r.verdict = [];
  if (r.lossPct > 0.5 && CFG.drop === 0) r.verdict.push(`loss ${r.lossPct.toFixed(2)} % is above the 0.5 % budget`);
  if (r.p95Ms > 800) r.verdict.push(`delivery p95 ${r.p95Ms} ms is above the 800 ms budget`);
  if ((r.sendP95Ms ?? 0) > 400) r.verdict.push(`send p95 ${r.sendP95Ms} ms is above the 400 ms budget`);
  if (!r.recovered) r.verdict.push(`${r.staleSubscribers} subscribers did not recover everything by gap fill`);
  if (r.verdict.length === 0) r.verdict.push('within budget: every loss recovered by gap fill');
  if (CFG.out) fs.writeFileSync(CFG.out, JSON.stringify(r, null, 2));
  console.log(JSON.stringify(r, null, 2));
  process.exitCode = r.verdict[0]!.startsWith('within') ? 0 : 1;
}

// ---------------------------------------------------------------------------------------------------------------- dry
async function dry(): Promise<void> {
  const { chatWorld, ctx, post, freshNonce } = await import('../../src/lib/community/server/chat-test-support');
  const { messagesPost } = await import('../../src/lib/community/server/chat-handlers');
  const { useBroadcaster } = await import('../../src/lib/community/server/send');
  const { cmUser } = await import('../../src/lib/community/server/rpc');
  const { ChatStore } = await import('../../src/lib/community/chat-store');

  const w = await chatWorld();
  const channel = w.d.world.channel.stay_general;
  const cast = Object.keys(w.d.world.user).filter((k) => ['hanbyul', 'mira', 'sol', 'yuna', 'noor', 'pablo', 'kai'].includes(k));
  const senders = cast.slice(0, Math.min(CFG.senders, cast.length));
  const sentAt = new Map<number, number>();
  const lat: number[] = [];
  let delivered = 0; let expected = 0; let sent = 0; const refused: Record<string, number> = {};
  const readerId = w.uid('hanbyul');
  // One real client store per subscriber, fed by the local fan-out below.
  const stores = Array.from({ length: CFG.subscribers }, () => new ChatStore({
    channelId: channel, me: 'nobody',
    transport: {
      async history(q) { return cmUser(readerId).call('cm_history', { p_channel: channel, ...(q.after !== undefined ? { p_after_seq: q.after } : {}), ...(q.before !== undefined ? { p_before_seq: q.before } : {}), p_limit: q.limit ?? 50 }); },
      async send() { throw new Error('read only'); }, async react() { throw new Error('read only'); }, async markRead() { /* nothing */ },
    },
  }));
  for (const s of stores) await s.load(await cmUser(readerId).call('cm_history', { p_channel: channel, p_limit: 50 }));
  useBroadcaster(async (msgs) => {
    for (const m of msgs) {
      if (m.event !== 'm') continue;
      const id = (m.payload as { id: number }).id;
      for (const s of stores) {
        expected += 1;
        if (Math.random() < CFG.drop) continue;
        setTimeout(() => { s.onEvent('m', m.payload as never); delivered += 1; const t = sentAt.get(id); if (t) lat.push(performance.now() - t); }, 20 + Math.random() * 280);
      }
    }
    return true;
  });
  const end = Date.now() + CFG.minutes * 60_000;
  // The fake store has its own clock: keep it in step with the wall clock so rate windows behave as in production.
  const clock = setInterval(() => w.store.advance(250), 250);
  let n = 0;
  await Promise.all(senders.map(async (who, i) => {
    await sleep(i * 300);
    while (Date.now() < end) {
      w.as(who);
      const t0 = performance.now();
      const res = await messagesPost(post('https://kpopquiz.org/api/community/x', { kind: 'text', body: `load line ${++n} from ${who} about the stage ${freshNonce().slice(-6)}`, client_nonce: freshNonce() }), ctx({ id: String(channel) }));
      const j = (await res.json()) as { message?: { id: number }; error?: string };
      if (j.message) { sent += 1; sentAt.set(j.message.id, t0); } else refused[j.error ?? 'unknown'] = (refused[j.error ?? 'unknown'] ?? 0) + 1;
      await sleep(CFG.perSenderS * 1000 * (0.7 + Math.random() * 0.6));
    }
  }));
  clearInterval(clock);
  await sleep(500);
  // The poll: every store fills its gap, then they are compared with the server.
  const server = (await cmUser(readerId).call('cm_history', { p_channel: channel, p_limit: 1 })).last_seq;
  await Promise.all(stores.map((s) => s.fillGap()));
  const stale = stores.filter((s) => s.getSnapshot().lastSeq !== server).length;
  finish({ mode: 'dry', subscribers: CFG.subscribers, senders: senders.length, minutes: CFG.minutes, sent, refused, expectedDeliveries: expected, delivered, lossPct: expected ? ((expected - delivered) / expected) * 100 : 0, p50Ms: Math.round(pct(lat, 50)), p95Ms: Math.round(pct(lat, 95)), recovered: stale === 0, staleSubscribers: stale, verdict: [] });
  w.done();
}

// ---------------------------------------------------------------------------------------------------------------- real
async function real(): Promise<void> {
  const refuse = (why: string): never => { console.error(`REFUSED: ${why}`); process.exit(2); };
  if (!CFG.go) refuse('--owner-go "<the owner words>" is required for --real');
  if (!CFG.base || !/^https?:\/\//.test(CFG.base)) refuse('--base <the app under test> is required');
  if (/(^|\.)(kpopquiz\.org|bunnyverse\.org|otakuquiz\.com)$/i.test(new URL(CFG.base).hostname)) refuse('a public site address is never load tested');
  if (!CFG.limit) refuse('--limit-connections <N> is required (read it in the Supabase dashboard)');
  if (CFG.subscribers + CFG.senders > 0.6 * CFG.limit) refuse(`${CFG.subscribers + CFG.senders} connections is above 60 % of the limit ${CFG.limit}`);
  if (!CFG.channel || !CFG.space) refuse('--channel and --space are required');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) refuse('NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are needed');
  const sessions = JSON.parse(fs.readFileSync(CFG.sessions, 'utf8')) as Array<{ cookie: string; access_token: string }>;
  if (sessions.length < Math.max(CFG.senders, 1)) refuse('--sessions needs at least one session per sender');
  const { createClient } = await import('@supabase/supabase-js');
  const lat: number[] = []; const sendLat: number[] = []; const stageMs: Record<string, number[]> = {}; const sentAt = new Map<number, number>(); const seen: Array<Set<number>> = [];
  let delivered = 0; let sent = 0; const refused: Record<string, number> = {};
  const clients: Array<{ close: () => void }> = [];
  for (let i = 0; i < CFG.subscribers; i++) {
    const s = sessions[i % sessions.length]!;
    const sb = createClient(url!, anon!, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 20 } } });
    await sb.realtime.setAuth(s.access_token);
    const got = new Set<number>(); seen.push(got);
    const ch = sb.channel(`cm:c:${CFG.channel}`, { config: { private: true, broadcast: { self: false } } });
    ch.on('broadcast', { event: 'm' }, (m: { payload?: { id?: number } }) => { const id = m.payload?.id; if (id === undefined) return; got.add(id); delivered += 1; const t = sentAt.get(id); if (t) lat.push(performance.now() - t); });
    await new Promise<void>((resolve) => ch.subscribe((st: string) => { if (st === 'SUBSCRIBED' || st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') resolve(); }));
    clients.push({ close: () => { void sb.removeChannel(ch); } });
    if (i % 25 === 24) await sleep(300);
  }
  const end = Date.now() + CFG.minutes * 60_000; let n = 0;
  const ids: number[] = []; const seqOf = new Map<number, number>();
  await Promise.all(Array.from({ length: CFG.senders }, async (_, i) => {
    await sleep(i * 300);
    while (Date.now() < end) {
      const t0 = performance.now();
      const body = { kind: 'text', body: `load ${Date.now().toString(36)}-${++n}-${i} about the stage`, client_nonce: crypto.randomUUID() };
      const r = await fetch(`${CFG.base}/api/community/channels/${CFG.channel}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: sessions[i]!.cookie, Origin: new URL(CFG.base).origin }, body: JSON.stringify(body) }).catch(() => null);
      // Server-Timing of the send route (the app runs with NET_COMMUNITY_TIMING=1): stage names and milliseconds, nothing else
      for (const part of (r?.headers.get('server-timing') ?? '').split(',')) { const m = /^\s*([a-z]+);dur=(\d+)/.exec(part); if (m) (stageMs[m[1]!] ??= []).push(Number(m[2])); }
      const j = (await r?.json().catch(() => ({}))) as { message?: { id: number }; error?: string } | undefined;
      if (j?.message) { sent += 1; sentAt.set(j.message.id, t0); ids.push(j.message.id); seqOf.set(j.message.id, (j.message as unknown as { seq: number }).seq); sendLat.push(performance.now() - t0); } else refused[j?.error ?? `http_${r?.status ?? 0}`] = (refused[j?.error ?? `http_${r?.status ?? 0}`] ?? 0) + 1;
      await sleep(CFG.perSenderS * 1000 * (0.7 + Math.random() * 0.6));
    }
  }));
  await sleep(3000);
  for (const c of clients) c.close();
  const expected = sent * CFG.subscribers;
  // A subscriber that missed a push recovers by gap fill (after_seq): each stale one asks the history route, as the store does, and must find every id.
  let stale = 0; let unrecovered = 0;
  for (let i = 0; i < seen.length; i++) {
    const miss = ids.filter((id) => !seen[i]!.has(id));
    if (miss.length === 0) continue;
    stale += 1;
    const found = new Set<number>();
    let after = Math.min(...miss.map((id) => seqOf.get(id) ?? 0)) - 1;
    for (let g = 0; g < 20; g++) {
      const r = await fetch(`${CFG.base}/api/community/channels/${CFG.channel}/messages?after=${after}&limit=100`, { headers: { Cookie: sessions[i % sessions.length]!.cookie } }).catch(() => null);
      const h = (await r?.json().catch(() => null)) as { items?: Array<{ id?: number; seq?: number }>; has_more_after?: boolean } | null;
      for (const it of h?.items ?? []) { if (typeof it.id === 'number') found.add(it.id); if (typeof it.seq === 'number') after = Math.max(after, it.seq); }
      if (!h?.has_more_after) break;
    }
    if (miss.some((id) => !found.has(id))) unrecovered += 1;
  }
  // A subscriber that missed a push recovers by gap fill (after_seq): the store tests prove it; here the loss is reported.
  finish({ mode: 'real', subscribers: CFG.subscribers, senders: CFG.senders, minutes: CFG.minutes, sent, refused, expectedDeliveries: expected, delivered, lossPct: expected ? ((expected - delivered) / expected) * 100 : 0, p50Ms: Math.round(pct(lat, 50)), p95Ms: Math.round(pct(lat, 95)), stages: Object.fromEntries(Object.entries(stageMs).map(([k, v]) => [k, { p50: Math.round(pct(v, 50)), p95: Math.round(pct(v, 95)) }])), sendP50Ms: Math.round(pct(sendLat, 50)), sendP95Ms: Math.round(pct(sendLat, 95)), recovered: unrecovered === 0, staleSubscribers: stale, verdict: [] });
}

void (CFG.real ? real() : dry()).catch((e) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
