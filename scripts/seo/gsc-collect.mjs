// Daily Search Console reading for kpopquiz.org and bunnyverse.org. Node 22, no dependency.
// Reads Google with a read-only service account, writes through two token-guarded SQL functions (SEO-GSC-01.sql).
// THE LOGS OF THIS REPO ARE PUBLIC: print counts and error classes only, never a query, a URL, an email, a key or a response body.
import { createSign } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const SITES = ['kpopquiz.org', 'bunnyverse.org'];
const API = 'https://www.googleapis.com/webmasters/v3';
const INSPECT = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';
const b64 = (s) => Buffer.from(s).toString('base64url');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
// Only the messages written here may reach the public log. Any other error (JSON.parse quotes the body it read) gives its class name only.
class Fail extends Error {}
class Stop extends Fail {}
export const say = (e) => (e instanceof Fail ? e.message : `unexpected ${e?.name ?? 'error'}`);
async function json(res, label) { try { return await res.json(); } catch { throw new Fail(`${label}: unreadable answer`); } }

export function assertion(sa, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const body = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }))}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(sa.private_key, 'base64url')}`;
}

async function call(url, init, label, pause = 2000) {
  for (let i = 0; ; i++) {
    let res;
    try { res = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) }); } catch { if (i < 3) { await sleep(pause * 2 ** i); continue; } throw new Fail(`${label}: network`); }
    if (res.ok) return res;
    if (res.status === 429 || res.status >= 500) { if (i < 3) { await sleep(pause * 2 ** i); continue; } if (res.status === 429) throw new Stop(`${label}: quota`); }
    throw new Fail(`${label}: HTTP ${res.status}`);
  }
}

export function pickProperty(entries, site) {
  const ok = (entries ?? []).filter((e) => e.permissionLevel !== 'siteUnverifiedUser').map((e) => e.siteUrl);
  return [`sc-domain:${site}`, `https://${site}/`].find((p) => ok.includes(p)) ?? null;
}

export async function readSitemap(site, pause) {
  const seen = new Set(); const urls = new Set(); const todo = [`https://${site}/sitemap.xml`];
  while (todo.length) {
    const u = todo.shift();
    if (seen.has(u) || seen.size > 60) continue;
    seen.add(u);
    const xml = await (await call(u, { headers: { 'user-agent': 'kq-gsc-collect' } }, 'sitemap', pause)).text();
    const index = /<sitemapindex/i.test(xml);
    for (const m of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)) {
      const loc = m[1].replaceAll('&amp;', '&');
      if (!loc.startsWith(`https://${site}/`)) continue;
      if (index) todo.push(loc); else urls.add(loc);
    }
  }
  return [...urls];
}

const num = (v) => (v === undefined || v === null ? null : Number(v));
export const metric = (r) => ({ clicks: r.clicks ?? 0, impressions: r.impressions ?? 0, position: r.position == null ? null : Math.round(r.position * 100) / 100 });
export function stateOf(url, res) {
  const s = res?.inspectionResult?.indexStatusResult ?? {};
  return { url, verdict: s.verdict ?? null, coverage: s.coverageState ?? null, robots: s.robotsTxtState ?? null, indexing: s.indexingState ?? null, fetch_state: s.pageFetchState ?? null,
    google_canonical: s.googleCanonical ?? null, user_canonical: s.userCanonical ?? null, last_crawl: s.lastCrawlTime ?? null };
}

export async function run(env = process.env, { pause = 2000, log = console.log } = {}) {
  for (const k of ['GSC_SERVICE_ACCOUNT', 'SEO_INGEST_TOKEN', 'SUPABASE_URL', 'SUPABASE_ANON_KEY']) if (!env[k]) throw new Fail(`missing secret ${k}`);
  let sa; try { sa = JSON.parse(env.GSC_SERVICE_ACCOUNT); } catch { throw new Fail('GSC_SERVICE_ACCOUNT is not JSON'); }
  const days = Math.min(Math.max(Number(env.BACKFILL_DAYS) || 7, 1), 60);
  const max = Math.min(Number(env.MAX_INSPECT) || 900, 1800);
  const tok = await json(await call('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: assertion(sa) }) }, 'google sign-in', pause), 'google sign-in');
  if (typeof tok?.access_token !== 'string') throw new Fail('google sign-in: no token');
  const g = { authorization: `Bearer ${tok.access_token}`, 'content-type': 'application/json' };
  const rpc = async (fn, args) => json(await call(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST',
    headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${env.SUPABASE_ANON_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_token: env.SEO_INGEST_TOKEN, ...args }) }, fn, pause), fn);
  const list = (await json(await call(`${API}/sites`, { headers: g }, 'sites', pause), 'sites')).siteEntry;
  let failed = 0;

  for (const site of SITES) {
    const counts = {}; const notes = [];
    const put = async (kind, rows) => { for (let i = 0; i < rows.length; i += 1000) await rpc('seo_gsc_ingest', { p_site: site, p_kind: kind, p_rows: rows.slice(i, i + 1000) }); counts[kind] = (counts[kind] ?? 0) + rows.length; };
    // One part that fails does not stop the others: the run is marked failed with the reason.
    const part = async (name, fn) => { try { await fn(); } catch (e) { notes.push(e instanceof Fail ? e.message : `${name}: ${say(e)}`); } };
    const prop = pickProperty(list, site);
    if (!prop) notes.push('the service account has no access to this property');
    else {
      const base = `${API}/sites/${encodeURIComponent(prop)}`;
      const query = async (dimensions, startDate, endDate) => {
        const rows = [];
        for (let startRow = 0; startRow < 100_000; startRow += 25_000) {
          const r = (await json(await call(`${base}/searchAnalytics/query`, { method: 'POST', headers: g, body: JSON.stringify({ startDate, endDate, dimensions, rowLimit: 25_000, startRow }) }, 'searchAnalytics', pause), 'searchAnalytics')).rows ?? [];
          rows.push(...r); if (r.length < 25_000) break;
        }
        return rows;
      };
      await part('performance', async () => {
        const now = Date.now();
        const daily = await query(['date'], dayOf(now - Math.max(days + 3, 30) * 864e5), dayOf(now));
        await put('daily', daily.map((r) => ({ day: r.keys[0], ...metric(r) })));
        for (const day of daily.map((r) => r.keys[0]).sort().slice(-days)) {
          await put('page', (await query(['page'], day, day)).map((r) => ({ day, key: r.keys[0], ...metric(r) })));
          await put('query', (await query(['query'], day, day)).filter((r) => r.impressions >= 3).map((r) => ({ day, key: r.keys[0], ...metric(r) })));
        }
      });
      await part('sitemaps', async () => {
        const s = (await json(await call(`${base}/sitemaps`, { headers: g }, 'sitemaps', pause), 'sitemaps')).sitemap ?? [];
        await put('sitemap', s.map((x) => ({ path: x.path, last_submitted: x.lastSubmitted ?? null, last_downloaded: x.lastDownloaded ?? null, is_pending: x.isPending ?? null,
          errors: num(x.errors), warnings: num(x.warnings), submitted: (x.contents ?? []).reduce((a, c) => a + Number(c.submitted ?? 0), 0) })));
      });
      await part('inspection', async () => {
        const due = await rpc('seo_gsc_due', { p_site: site, p_urls: await readSitemap(site, pause), p_limit: max });
        counts.due = due.length; let bad = 0; let stop = null; const buf = [];
        const work = async () => {
          for (let u = due.shift(); u && !stop; u = due.shift()) {
            try { buf.push(stateOf(u, await json(await call(INSPECT, { method: 'POST', headers: g, body: JSON.stringify({ inspectionUrl: u, siteUrl: prop }) }, 'inspection', pause), 'inspection'))); }
            catch (e) { bad++; if (e instanceof Stop || bad > 25) stop = e; }
            // a store that fails stops the five workers together, never one alone
            if (buf.length >= 100) { try { await put('url', buf.splice(0)); } catch (e) { stop = e; } }
          }
        };
        await Promise.all(Array.from({ length: 5 }, work));
        if (buf.length) await put('url', buf.splice(0));
        counts.inspect_errors = bad;
        if (stop) throw stop;
      });
    }
    const ok = notes.length === 0;
    if (!ok) failed++;
    await rpc('seo_gsc_ingest', { p_site: site, p_kind: 'run', p_rows: [{ ok, note: notes.join('; ') || null, counts }] });
    log(`${site}: ${ok ? 'ok' : 'FAILED'} ${JSON.stringify(counts)}${ok ? '' : ` (${notes.join('; ')})`}`);
  }
  return failed;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().then((f) => { process.exitCode = f ? 1 : 0; }, (e) => { console.error(`gsc-collect: ${say(e)}`); process.exitCode = 1; });
}
