// Sessions of the community e2e on o1-scratch (run by S3: `env.sh scratch -- npx tsx e2e/community/seed/sessions.mts`).
// Pattern of e2e/ux-v1/auth.setup.ts: the service role MINTS a one-time magic link for a fixture account (generateLink, no email is
// sent), the app's own SSR client verifies it, and the cookies it writes are saved as a Playwright storage state in apps/quiz/e2e/.auth/
// (gitignored). Creates NO auth user: only the fixture accounts of docs/o1/fixtures-scratch.json and the fixture `mingi`.
// aal2 (the two moderators of the staff specs and the owner): a TOTP factor is enrolled through the MFA API of that session; its secret is kept in
// ~/kpq-o1/secrets/cm-e2e-totp.json (mode 600) and never printed. Prints only file names and ids of fixtures, never a value.
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

const here = path.dirname(fileURLToPath(import.meta.url));
const AUTH_DIR = path.resolve(here, '../../.auth');
const O1 = process.env.O1_FIXTURES ?? '/Users/louis/IT/Dev/projects/KpopQuizzV2/.claude/worktrees/o1/docs/o1/fixtures-scratch.json';
const SECRETS = path.join(os.homedir(), 'kpq-o1/secrets/cm-e2e-totp.json');
const HOST = process.env.CM_E2E_HOST ?? 'localhost';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!; const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!; const svc = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!url || !anon || !svc || !/(^|[^a-z])o1-scratch|supabase/.test(url)) throw new Error('run under env.sh scratch');

const admin = createClient(url, svc, { auth: { persistSession: false, autoRefreshToken: false } });
const fixtures = JSON.parse(fs.readFileSync(O1, 'utf8')) as { users: Array<{ key: string; email: string; username: string; id: string }> };

// who (key of the state file) -> fixture username, and whether the state must be aal2
const CAST: Array<{ key: string; username: string; aal2?: boolean }> = [
  { key: 'a', username: 'o1_kpop_heavy' }, { key: 'b', username: 'o1_dual' }, { key: 'new', username: 'o1_kpop_only' },
  { key: 'staff', username: 'o1_admin_reviewer', aal2: true }, { key: 'owner', username: 'mingi', aal2: true },
  // o1_anime_new twice: the moderator of the Anime Lounge at aal2 (the staff session of gifs.spec on the anime build) and the same fan at aal1 (mod2, the moderator
  // without two-step sign-in of mod-queue.spec). The aal2 one comes first and mod2 last: a TOTP verify (mfa.verify) deletes every other session of the user, so
  // an aal1 session minted before it is gone (the page then shows the signed-out header and the spec fails).
  { key: 'anime-staff', username: 'o1_anime_new', aal2: true }, { key: 'mod2', username: 'o1_anime_new' },
];

const b32 = (s: string): Buffer => {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = ''; for (const c of s.replace(/=+$/, '').toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((x) => parseInt(x, 2)));
};
/** RFC 6238, SHA-1, 6 digits, 30 s. */
function totp(secret: string, at = Date.now()): string {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac('sha1', b32(secret)).update(c).digest(); const o = h[h.length - 1]! & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, '0');
}

const secrets: Record<string, { factorId: string; secret: string }> = fs.existsSync(SECRETS) ? JSON.parse(fs.readFileSync(SECRETS, 'utf8')) : {};
const saveSecrets = (): void => { fs.mkdirSync(path.dirname(SECRETS), { recursive: true, mode: 0o700 }); fs.writeFileSync(SECRETS, JSON.stringify(secrets), { mode: 0o600 }); fs.chmodSync(SECRETS, 0o600); };

async function session(email: string, username: string, aal2: boolean): Promise<{ cookies: Array<{ name: string; value: string }>; access: string }> {
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error || !data?.properties?.hashed_token) throw new Error(`generateLink failed for ${username}`);
  const jar = new Map<string, string>();
  const ssr = createServerClient(url, anon, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (l) => { for (const c of l) { if (c.value) jar.set(c.name, c.value); else jar.delete(c.name); } } } });
  const v = await ssr.auth.verifyOtp({ type: 'email', token_hash: data.properties.hashed_token });
  if (v.error) throw new Error(`verifyOtp failed for ${username}`);
  if (aal2) {
    const known = secrets[username];
    const list = await ssr.auth.mfa.listFactors();
    const verified = list.data?.totp?.find((f) => f.status === 'verified');
    let factorId: string; let secret: string;
    if (verified && known && known.factorId === verified.id) { factorId = known.factorId; secret = known.secret; }
    else {
      // a factor this script does not know the secret of (or an unverified leftover) is removed, then one is enrolled
      for (const f of list.data?.all ?? []) { if (f.factor_type === 'totp') await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: v.data.user!.id }); }
      const en = await ssr.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'cm-e2e' });
      if (en.error || !en.data) throw new Error(`mfa enroll failed for ${username}: ${en.error?.message ?? ''}`);
      factorId = en.data.id; secret = en.data.totp.secret; secrets[username] = { factorId, secret }; saveSecrets();
    }
    const ch = await ssr.auth.mfa.challenge({ factorId });
    if (ch.error || !ch.data) throw new Error(`mfa challenge failed for ${username}`);
    const ok = await ssr.auth.mfa.verify({ factorId, challengeId: ch.data.id, code: totp(secret) });
    if (ok.error) throw new Error(`mfa verify failed for ${username}`);
    const lvl = await ssr.auth.mfa.getAuthenticatorAssuranceLevel();
    if (lvl.data?.currentLevel !== 'aal2') throw new Error(`${username} is not aal2`);
  }
  const cur = await ssr.auth.getSession();
  return { cookies: [...jar].map(([name, value]) => ({ name, value })), access: cur.data.session?.access_token ?? '' };
}

fs.mkdirSync(AUTH_DIR, { recursive: true });
const ids: Record<string, string> = {};
const loadSessions: Array<{ cookie: string; access_token: string }> = [];
for (const c of CAST) {
  let email: string; let id: string;
  const f = fixtures.users.find((u) => u.username === c.username);
  if (f) { email = f.email; id = f.id; } else {
    const { data: p } = await admin.from('profiles').select('id').eq('username', c.username).maybeSingle();
    const u = p ? await admin.auth.admin.getUserById(p.id as string) : null;
    if (!p || !u?.data.user?.email) throw new Error(`no fixture account for ${c.username}`);
    email = u.data.user.email; id = p.id as string;
  }
  const { cookies, access } = await session(email, c.username, !!c.aal2);
  if (['a', 'b', 'new', 'staff', 'mod2'].includes(c.key)) loadSessions.push({ cookie: cookies.map((k) => `${k.name}=${k.value}`).join('; '), access_token: access });
  const expires = Math.floor(Date.now() / 1000) + 3600 * 24;
  const state = { cookies: cookies.map((k) => ({ name: k.name, value: k.value, domain: HOST, path: '/', expires, httpOnly: false, secure: false, sameSite: 'Lax' as const })), origins: [] };
  const file = path.join(AUTH_DIR, `cm-${c.key}.json`);
  fs.writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
  ids[c.key] = id;
  console.log(`state ${c.key} (${c.username}${c.aal2 ? ', aal2' : ''}) -> e2e/.auth/cm-${c.key}.json`);
}
// the sessions of the load test (scripts/community-load/chat-load.mts --sessions): a Cookie header and a JWT each, valid one hour
fs.writeFileSync(path.join(AUTH_DIR, 'cm-load-sessions.json'), JSON.stringify(loadSessions), { mode: 0o600 });
// the parity test user of lane C's specs (onboarding, join, under 15) is the fan the reset returns to "never onboarded" (o1_kpop_only)
fs.copyFileSync(path.join(AUTH_DIR, 'cm-new.json'), path.join(AUTH_DIR, 'test-user.json'));

// What the specs read: paths and ids of the seed (no secret in it).
const one = async <T,>(q: PromiseLike<{ data: T | null }>): Promise<T | null> => (await q).data;
const sp = await one(admin.from('cm_spaces').select('id,slug,site_id,status,kind').in('status', ['open', 'resting']));
const spaces = (sp ?? []) as Array<{ id: number; slug: string; site_id: string; status: string; kind: string }>;
const resting = spaces.find((s) => s.status === 'resting');
const series = spaces.find((s) => s.site_id === 'anime' && s.kind === 'fandom');
const spoiler = series ? await one(admin.from('cm_posts').select('id,slug').eq('space_id', series.id).not('spoiler_arc_ord', 'is', null).limit(1).maybeSingle()) as { id: number; slug: string } | null : null;
const fan = ids.new!;
const notice = await one(admin.from('cm_mod_actions').select('bundle_id').eq('target_user', fan).in('action', ['hide', 'warn']).order('bundle_id', { ascending: false }).limit(1).maybeSingle()) as { bundle_id: number } | null;
const quiz = await one(admin.from('quizzes').select('slug').eq('site_id', 'kpop').eq('status', 'published').limit(1).maybeSingle()) as { slug: string } | null;
const abs = (k: string): string => path.join(AUTH_DIR, `cm-${k}.json`);
const env: Record<string, string> = {
  COMMUNITY_E2E_WRITES: '1', COMMUNITY_E2E_SPACE: 'stray-kids', COMMUNITY_E2E_ROOM: 'general',
  COMMUNITY_E2E_STATE_A: abs('a'), COMMUNITY_E2E_STATE_B: abs('b'), COMMUNITY_E2E_STATE_NEW: abs('new'), COMMUNITY_E2E_STATE_STAFF: abs('staff'),
  COMMUNITY_E2E_USER2_STATE: abs('b'), COMMUNITY_E2E_FAN_STATE: abs('new'), COMMUNITY_E2E_UNDER15_STATE: abs('new'), CM_OWNER_STORAGE: abs('owner'),
  ...(resting ? { COMMUNITY_E2E_RESTING_SPACE: resting.slug } : {}),
  ...(spoiler && series ? { COMMUNITY_E2E_SPOILER_POST: `/anime/community/${series.slug}/p/${spoiler.id}-${spoiler.slug}` } : {}),
  ...(notice ? { COMMUNITY_E2E_NOTICE_ID: String(notice.bundle_id) } : {}),
  ...(quiz ? { COMMUNITY_E2E_QUIZ: quiz.slug } : {}),
  ADMIN_USER_IDS: ids.owner!,
};
fs.writeFileSync(path.join(AUTH_DIR, 'cm-e2e.env'), Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 });
console.log('env names:', Object.keys(env).join(' '));
