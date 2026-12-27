// ADMIN-1 (owner, 2026-10-30): the static ratchet of the admin lock. It fails when
//   - a page, template or default file (any extension) in the three admin trees, app/(site)/admin/**, app/sites/[site]/(anime)/admin/**
//     and app/api/admin/**, does not call requireAdmin (the two MFA pages: AdminMfaPage, whose module calls requireAdmin('mfa') and answers
//     notFound()), or is not a plain re-export of such a page;
//   - a handler of a route (any extension) in the same three trees is not guarded by requireAdmin('api') (or a thin wrapper that calls it:
//     the adminGate of lib/entity-images/route-kit.ts or lib/editorial/admin-api.ts), or answers a 401 or a 403 of its own;
//   - any other Next convention file (loading, error, not-found, an icon or an image route) or a nested layout appears in a page tree;
//   - one of the other admin call sites of ADMIN-0 (INVENTAIRE.md sections 4 and 5) stops going through the guard;
//   - an isAdmin call, an import of the old lib/admin module or a read of ADMIN_USER_IDS remains outside lib/admin/guard.ts;
//   - the MFA paths appear in robots, the sitemap or anywhere outside the admin lock's own files;
//   - the middleware sends /admin to /login again;
//   - an origin check runs before the admin guard, or anything but the admin 404 is answered before it.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../../', import.meta.url));
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8');

function walk(rel: string): string[] {
  const out: string[] = [];
  const dir = join(SRC, rel);
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(relative(SRC, full)));
    else out.push(relative(SRC, full));
  }
  return out;
}

const isTest = (f: string): boolean => /\.test\.tsx?$/.test(f) || /(^|\/)test-support\.ts$/.test(f) || f.endsWith('test-recorder.ts');
const code = (f: string): boolean => /\.(ts|tsx)$/.test(f) && !isTest(f);

/** The source without comments (line and block), so a word in a comment never counts as a call. */
function strip(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
}

const KPOP_ADMIN = 'app/(site)/admin';
const ANIME_ADMIN = 'app/sites/[site]/(anime)/admin';
const API_ADMIN = 'app/api/admin';
// AD-1: the one panel of the hub, behind the secret address. Its two MFA pages are its code/ and setup/ folders.
const HUB_ADMIN = 'app/sites/[site]/(hub)/door-panel';
const ADMIN_TREES = [...walk(KPOP_ADMIN), ...walk(ANIME_ADMIN), ...walk(HUB_ADMIN), ...walk(API_ADMIN)];
const PAGE_FILE = /(^|\/)(page|template|default)\.(tsx|ts|jsx|js|mdx)$/;
const ROUTE_FILE = /(^|\/)route\.(tsx|ts|jsx|js)$/;
const BANNED_FILE = /(^|\/)(loading|error|global-error|not-found|forbidden|unauthorized|opengraph-image|twitter-image|icon|apple-icon|sitemap|robots|manifest)\.[a-z]+$/;
const MFA_SEGMENT = 'k7q2m';
const PAGE_GATE = /\bawait requireAdmin\(\)/;
const MFA_PAGE = 'components/admin/mfa/mfa-page.tsx';
const MFA_GATE = /\breturn AdminMfaPage\(\{ step: '(code|setup)' \}\);/;

const adminPages = ADMIN_TREES.filter((f) => PAGE_FILE.test(f));
const HUB_MFA_PAGES = [`${HUB_ADMIN}/code/page.tsx`, `${HUB_ADMIN}/setup/page.tsx`];
const HUB_MFA_GATE = /const door = await requireAdminDoor\(\);\s*return AdminMfaPage\(\{ step: '(code|setup)', door \}\);/;
const isMfa = (f: string): boolean => f.includes(`/admin/${MFA_SEGMENT}/`) || HUB_MFA_PAGES.includes(f);

/** The admin page a plain re-export points at (`import X from '@/app/...'` then `export default X;`), else null. */
function reexportTarget(text: string): string | null {
  const def = /^export default (\w+);$/m.exec(text);
  if (!def) return null;
  const imp = new RegExp(`^import ${def[1]} from '@/(app/[^']+)';$`, 'm').exec(text);
  return imp ? `${imp[1]}.tsx` : null;
}

function pageGuarded(f: string, seen: Set<string> = new Set()): boolean {
  if (seen.has(f) || !existsSync(join(SRC, f))) return false;
  seen.add(f);
  const text = strip(read(f));
  if (isMfa(f) ? (HUB_MFA_PAGES.includes(f) ? HUB_MFA_GATE : MFA_GATE).test(text) : PAGE_GATE.test(text)) return true;
  const target = reexportTarget(text);
  return target !== null && (target.startsWith(`${KPOP_ADMIN}/`) || target.startsWith(`${ANIME_ADMIN}/`)) && pageGuarded(target, seen);
}

describe('every admin page calls requireAdmin', () => {
  it('finds the 22 kpop pages and the anime ones of ADMIN-0, the 7 of the INSTA-1 panel (2026-12-09, /admin/insta), /admin/social (SOCIAL-1, 2026-12-22), plus the two MFA pages on each build', () => {
    const kpop = adminPages.filter((f) => f.startsWith(KPOP_ADMIN) && !isMfa(f));
    const anime = adminPages.filter((f) => f.startsWith(ANIME_ADMIN) && !isMfa(f));
    expect(kpop.length).toBe(31); // 29 + /admin/community (COMMUNITY-1, brief D.md S2: extend the admin lock tests) + /admin/social (SOCIAL-1 S1b)
    expect(anime.length).toBe(4);
    expect(adminPages.filter(isMfa).sort()).toEqual([
      `${KPOP_ADMIN}/${MFA_SEGMENT}/code/page.tsx`, `${KPOP_ADMIN}/${MFA_SEGMENT}/setup/page.tsx`,
      `${ANIME_ADMIN}/${MFA_SEGMENT}/code/page.tsx`, `${ANIME_ADMIN}/${MFA_SEGMENT}/setup/page.tsx`,
      ...HUB_MFA_PAGES,
    ].sort());
    // AD-1: the home, the journal, the search and the sections of the next lots. AD-7 bis: Système. AD-2: À traiter. AD-3: Statistiques. AD-4: Joueurs.
    expect(adminPages.filter((f) => f.startsWith(HUB_ADMIN) && !isMfa(f)).length).toBe(8);
  });

  it('every page and layout of the hub panel asks for the secret door before anything else', () => {
    for (const f of ADMIN_TREES.filter((x) => x.startsWith(HUB_ADMIN) && /(page|layout)\.tsx$/.test(x))) {
      const body = strip(read(f)).split(/export default async function/)[1]!;
      expect(body.indexOf('await requireAdminDoor()'), f).toBeGreaterThanOrEqual(0);
      expect(body.indexOf('await '), f).toBe(body.indexOf('await requireAdminDoor()'));
    }
  });

  it.each(adminPages)('%s', (f) => {
    expect(pageGuarded(f), `${f}: no requireAdmin`).toBe(true);
    const text = strip(read(f));
    expect(text, `${f}: a gate of its own`).not.toMatch(/auth\.getUser\(|redirect\('\/'\)|redirect\('\/login/);
  });

  it('the MFA pages answer 404 to anyone requireAdmin(\'mfa\') refuses, and are, with their route, the only users of that mode', () => {
    for (const f of adminPages.filter((x) => isMfa(x) && x.startsWith(KPOP_ADMIN))) expect(strip(read(f)), f).toMatch(/from '@\/components\/admin\/mfa\/mfa-page'/);
    expect(strip(read(MFA_PAGE))).toMatch(/const admin = await requireAdmin\('mfa'\);\s*if \(!admin\) notFound\(\);/);
    const users = walk('').filter(code).filter((f) => /requireAdmin\('mfa'\)/.test(strip(read(f))));
    expect(users.sort()).toEqual([MFA_PAGE, `${KPOP_ADMIN}/layout.tsx`, `${ANIME_ADMIN}/layout.tsx`, `${HUB_ADMIN}/layout.tsx`, `app/api/admin/${MFA_SEGMENT}/route.ts`].sort());
  });

  it('the kpop admin layout answers 404 before its nav and its title, so a refused visitor\'s 404 says nothing about the admin', () => {
    const layout = strip(read(`${KPOP_ADMIN}/layout.tsx`));
    expect(layout).toMatch(/const admin = await requireAdmin\('mfa'\);\s*if \(!admin\) notFound\(\);\s*if \(admin\.level !== 'pass'\) return/);
    expect(layout).not.toMatch(/export const metadata/);
    expect(layout).toMatch(/export async function generateMetadata[\s\S]*await requireAdmin\('check'\)/);
    // No not-found, loading, error or image file inside an admin tree: it would render inside the admin's layout, or before its guard.
    expect(ADMIN_TREES.filter((f) => BANNED_FILE.test(f))).toEqual([]);
  });

  it('the anime and hub admin layouts answer 404 before any page, like the kpop one, and these three are the only layouts of the trees', () => {
    expect(strip(read(`${HUB_ADMIN}/layout.tsx`))).toMatch(/await requireAdminDoor\(\);\s*const admin = await requireAdmin\('mfa'\);\s*if \(!admin\) notFound\(\);/);
    expect(strip(read(`${ANIME_ADMIN}/layout.tsx`))).toMatch(/const admin = await requireAdmin\('mfa'\);\s*if \(!admin\) notFound\(\);/);
    expect(ADMIN_TREES.filter((f) => /(^|\/)layout\.[a-z]+$/.test(f)).sort()).toEqual([`${KPOP_ADMIN}/layout.tsx`, `${ANIME_ADMIN}/layout.tsx`, `${HUB_ADMIN}/layout.tsx`].sort());
  });
});

// Route handlers: each exported method runs a guard first, or is a 404 answer.
const WRAPPERS: Array<[RegExp, string]> = [
  [/\badminGate\(\)/, 'lib/entity-images/route-kit.ts'],
  [/\badminGate\(\)/, 'lib/editorial/admin-api.ts'],
];
const ROUTE_GATE = /const (\w+) = await requireAdmin\('api'\);\s*if \(!\1\.ok\) return \1\.res;/;
const WRAPPER_GATE = /const (\w+) = await adminGate\(\);\s*if \(!\1\.ok\) return \1\.res;/;
const CRON_GATE = /if \(!isCronAuthorized\(req\)\) \{\s*if \(!sameOrigin\(req\)\) return adminNotFound\(\);\s*const (\w+) = await requireAdmin\('api'\);\s*if \(!\1\.ok\) return \1\.res;\s*\}/;
const POST_CRON_GATE = /if \(!isCronAuthorized\(req\)\) \{\s*const (\w+) = await requireAdmin\('api'\);\s*if \(!\1\.ok\) return \1\.res;\s*\}/;
const MFA_ROUTE_GATE = /const (\w+) = await requireAdmin\('mfa'\);\s*if \(!\1\) return adminNotFound\(\);/;
const NOT_FOUND_EXPORTS = new Set(['notFoundHandler', 'adminNotFound']);

const adminRoutes = ADMIN_TREES.filter((f) => ROUTE_FILE.test(f));

/** The exported handlers of a route file: name, and the body (a function) or the value (`export const X = Y`). */
function handlers(text: string): Array<{ name: string; body: string | null; value: string | null }> {
  const out: Array<{ name: string; body: string | null; value: string | null }> = [];
  const starts = [...text.matchAll(/^export (?:async function (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b|const (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) = (\w+);)/gm)];
  starts.forEach((m, i) => {
    const end = i + 1 < starts.length ? starts[i + 1]!.index : text.length;
    if (m[1]) out.push({ name: m[1], body: text.slice(m.index, end), value: null });
    else out.push({ name: m[2]!, body: null, value: m[3]! });
  });
  return out;
}

/** The text of a guarded module a route re-exports a handler from (`import { X } from './x'` or '../x'). */
function importedBody(text: string, name: string, file: string): string | null {
  const m = new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from '(\\.{1,2}/[^']+)'`).exec(text);
  if (!m) return null;
  const target = join(file, '..', `${m[1]}.ts`);
  if (!existsSync(join(SRC, target))) return null;
  const src = strip(read(target));
  const fn = new RegExp(`export async function ${name}\\b[\\s\\S]*?\\n\\}`).exec(src);
  return fn ? fn[0] : null;
}

describe('every route under api/admin is guarded, method by method', () => {
  it('finds the 45 routes of ADMIN-0, the MFA route, the catch-all, the Cards photo review (2026-11-12) and the three routes of lot 3 DLE (2026-11-13: the non-free deletion and the two of the owner\'s preview), the three of the INSTA-1 panel (2026-12-09: upload, slide, zip), all under api/admin (a route in a page tree would need its own review)', () => {
    expect(adminRoutes.length).toBe(60); // AD-4: user/[id]/export. 54 + 3 of COMMUNITY-1 (admin/community/[...path], gifs, gifs/[id]/still) + 1 of SOCIAL-1 S1c (admin/social/import) + 1 of PU-1 (pulse-report/[month], the headline approval)
    expect(adminRoutes.filter((f) => !f.startsWith(`${API_ADMIN}/`))).toEqual([]);
  });

  it('the catch-all answers the admin 404 for every method, so an unknown path cannot be told from a real one', () => {
    const hs = handlers(strip(read(`${API_ADMIN}/[[...rest]]/route.ts`)));
    expect(hs.map((h) => h.value)).toEqual(Array(7).fill('adminNotFound'));
  });

  it.each(adminRoutes)('%s answers every method itself (never Next\'s 405 and its Allow header)', (f) => {
    expect(handlers(strip(read(f))).map((h) => h.name).sort()).toEqual(['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT']);
  });

  it.each(adminRoutes)('%s', (f) => {
    const text = strip(read(f));
    const hs = handlers(text);
    expect(hs.length, `${f}: no handler found`).toBeGreaterThan(0);
    for (const h of hs) {
      if (h.value !== null) {
        if (NOT_FOUND_EXPORTS.has(h.value)) continue;
        const body = importedBody(text, h.value, f);
        expect(body, `${f} ${h.name}: ${h.value} is not a guarded handler`).not.toBeNull();
        expect(WRAPPER_GATE.test(body!) || ROUTE_GATE.test(body!), `${f} ${h.name}: ${h.value} has no gate`).toBe(true);
        continue;
      }
      const body = h.body!;
      const gated = ROUTE_GATE.test(body) || WRAPPER_GATE.test(body) || POST_CRON_GATE.test(body) || (f === `app/api/admin/${MFA_SEGMENT}/route.ts` && MFA_ROUTE_GATE.test(body));
      expect(gated, `${f} ${h.name}: not guarded by requireAdmin`).toBe(true);
      expect(body, `${f} ${h.name}: a 401 or 403 of its own`).not.toMatch(/status: 40[13]\b|'Unauthorized'|'Forbidden'/);
      expect(body, `${f} ${h.name}: a getUser gate of its own`).not.toMatch(/auth\.getUser\(/);
    }
  });

  it('the thin wrappers call requireAdmin(\'api\') and answer its 404', () => {
    for (const [, file] of WRAPPERS) {
      const fn = /export async function adminGate\(\)[\s\S]*?\n\}/.exec(strip(read(file)));
      expect(fn, file).not.toBeNull();
      expect(fn![0], file).toMatch(/const gate = await requireAdmin\('api'\);\s*if \(!gate\.ok\) return \{ ok: false, res: gate\.res \};/);
    }
  });

  it('the song writes go through the service role, after requireAdmin (the open SQL policies are closing)', () => {
    for (const f of ['app/api/admin/songs/route.ts', 'app/api/admin/songs/[id]/route.ts']) {
      const text = strip(read(f));
      expect(text, f).not.toMatch(/createServerClient|gate\.supabase|const \{ supabase \} = gate/);
      for (const h of handlers(text).filter((x) => x.body !== null)) expect(h.body!, `${f} ${h.name}`).toMatch(/if \(!gate\.ok\) return gate\.res;\s*const db = createServiceRoleClient\(\);/);
      expect(text, `${f}: a body spread into a service-role write`).not.toMatch(/\.\.\.body/);
    }
  });

  it('the song PUT writes the very columns the song POST inserts', () => {
    const insert = /\.insert\(\{([\s\S]*?)\}\)/.exec(strip(read('app/api/admin/songs/route.ts')));
    expect(insert).not.toBeNull();
    const inserted = [...insert![1]!.matchAll(/^\s*(\w+):/gm)].map((m) => m[1]!).sort();
    const allowed = /SONG_WRITE_FIELDS = \[([\s\S]*?)\]/.exec(strip(read('app/api/admin/songs/song-fields.ts')));
    expect(allowed).not.toBeNull();
    expect([...allowed![1]!.matchAll(/'(\w+)'/g)].map((m) => m[1]!).sort()).toEqual(inserted);
    expect(strip(read('app/api/admin/songs/[id]/route.ts'))).toMatch(/\.update\(\{ \.\.\.pickSongFields\(body as Record<string, unknown>\), updated_at: /);
  });
});

// ADMIN-0 section 4 (O01 to O24, O26, O27, O29, O30) and the Verse power of section 5 (through roles.ts and curate.ts).
const OTHER_SITES: Array<[string, RegExp]> = [
  ['app/api/auth/me/route.ts', /is_admin: await adminPowerFor\(user\.id\)/],
  ['app/api/game/create/route.ts', ROUTE_GATE],
  ['app/api/qotd/publish/route.ts', CRON_GATE],
  ['app/api/cron/mv-snapshot/route.ts', CRON_GATE],
  ['app/api/cron/pulse-generate/route.ts', CRON_GATE],
  ['app/api/cron/spotify-snapshot/route.ts', CRON_GATE],
  ['app/api/cron/verse-refresh/route.ts', CRON_GATE],
  ['app/api/cron/verse-role-decay/route.ts', CRON_GATE],
  ['app/api/cron/editorial-publish/route.ts', /if \(!isCronAuthorized\(req\)\) return adminNotFound\(\);[\s\S]*isAdmin: isListedAdminId/],
  ['app/api/verse/banned-terms/route.ts', ROUTE_GATE],
  ['app/api/verse/can-edit/route.ts', /await adminPowerFor\(user\.id\)/],
  ['app/api/verse/membership/route.ts', /await adminPowerFor\(user\.id\)/],
  ['app/api/verse/pages/create/route.ts', /await adminPowerFor\(user\.id\)/],
  ['app/api/verse/pages/publish/route.ts', /await adminPowerFor\(user\.id\)/],
  ['app/api/verse/pages/rename/route.ts', /await adminPowerFor\(user\.id\)/],
  ['app/api/verse/pages/save/route.ts', /await adminPowerFor\(user\.id\)/],
  ['app/api/verse/pages/submit/route.ts', /await adminPowerFor\(user\.id\)/],
  ['app/api/verse/space-config/route.ts', /if \(!\(await adminPowerFor\(user\.id\)\)\) return adminNotFound\(\);/],
  ['app/api/verse/space-image/route.ts', /await adminPowerFor\(uid\)/],
  ['app/(site)/quiz/[id]/edit/page.tsx', /await adminPowerFor\(user\.id\)/],
  ['app/(site)/verse/[slug]/curate/page.tsx', /\(await requireAdmin\('check'\)\) !== null/],
  ['app/(site)/verse/[slug]/patrol/page.tsx', /\(await requireAdmin\('check'\)\) !== null/],
  ['app/(site)/verse/[slug]/wiki/[pageSlug]/edit/page.tsx', /await adminPowerFor\(userId\)/],
  ['app/(site)/verse/[slug]/wiki/new/page.tsx', /await adminPowerFor\(userId\)/],
  ['lib/verse/roles.ts', /if \(await adminPowerFor\(userId\)\) return 'space_admin';[\s\S]*if \(await adminPowerFor\(user\.id\)\) return true;[\s\S]*return \(await requireAdmin\('check'\)\) !== null;/],
  ['lib/verse/curate.ts', /if \(await adminPowerFor\(userId\)\) return true;[\s\S]*if \(await adminPowerFor\(userId\)\) return true;/],
];

describe('the other admin call sites of ADMIN-0 go through the guard', () => {
  it.each(OTHER_SITES)('%s', (f, re) => {
    const text = strip(read(f));
    expect(text).toMatch(re);
    expect(text).toMatch(/from '@\/lib\/admin\/guard'/);
  });

  it('the crons and the manual publish keep the cron secret next to requireAdmin, and refuse with the admin 404', () => {
    for (const [f, re] of OTHER_SITES.filter(([, r]) => r === CRON_GATE)) {
      const text = strip(read(f));
      expect(text, f).toMatch(re);
      expect(text, f).not.toMatch(/status: 401|'Unauthorized'/);
    }
  });
});

describe('no admin list outside the guard', () => {
  const sources = walk('').filter(code);

  it('lib/admin.ts is gone and nothing imports @/lib/admin', () => {
    expect(existsSync(join(SRC, 'lib/admin.ts'))).toBe(false);
    expect(sources.filter((f) => /from '@\/lib\/admin'/.test(read(f)))).toEqual([]);
  });

  it('no isAdmin(...) call outside lib/admin/guard.ts (an injected predicate `x.isAdmin(...)` of the editorial rules excepted)', () => {
    const found = sources.filter((f) => f !== 'lib/admin/guard.ts' && /(?<![\w.])isAdmin\s*\(/.test(strip(read(f))));
    expect(found).toEqual([]);
  });

  it('ADMIN_USER_IDS is read by lib/admin/list.ts only', () => {
    expect(sources.filter((f) => /process\.env\.ADMIN_USER_IDS|process\.env\[['"]ADMIN_USER_IDS/.test(strip(read(f))))).toEqual(['lib/admin/list.ts']);
  });

  it('ADMIN_MFA_ENROL_OPEN is read by lib/admin/list.ts only, and its reader is used by the guard and the middleware\'s narrowing only', () => {
    expect(sources.filter((f) => /ADMIN_MFA_ENROL_OPEN/.test(strip(read(f))) && !/process\.env\.ADMIN_MFA_ENROL_OPEN/.test(strip(read(f))))).toEqual([]);
    expect(sources.filter((f) => /process\.env\.ADMIN_MFA_ENROL_OPEN|process\.env\[['"]ADMIN_MFA_ENROL_OPEN/.test(strip(read(f))))).toEqual(['lib/admin/list.ts']);
    expect(sources.filter((f) => f !== 'lib/admin/list.ts' && /\badminEnrolOpen\b/.test(strip(read(f))))).toEqual(['lib/admin/guard.ts']);
  });

  // Owner decision of 2026-12-08 (ADS-READY-1 point 9): no admin ever sees an ad, second factor or not, because an admin's click on an ad is an invalid click
  // for Google. The two files that decide "no ad" may therefore READ the list, for that one answer only: the side ad eligibility route of kpopquiz.org and the
  // KpopCards ad exclusion (lib/cards/ads-exclude.ts, which the cards patch adds). Each one's use is pinned by the next test: an import and one call whose
  // true can only turn the ads off. The list still grants nothing anywhere.
  const AD_EXCLUSION: Record<string, RegExp> = {
    'app/api/ads/side-eligibility/route.ts': /^\s*return \{ admin: isListedAdminId\(u\.user\.id\), team: await isTeamAccountStrict\(u\.user\.id\) \};$/m,
    'lib/cards/ads-exclude.ts': /^\s*try \{ if \(isListedAdminId\(userId\)\) return true; \} catch \{ return true; \}$/m,
  };

  it('the list grants nothing: outside the guard only the publisher (a stored id), the middleware (a narrowing 404) and the two ad exclusions (no ad) use it', () => {
    const users = sources.filter((f) => !['lib/admin/guard.ts', 'lib/admin/list.ts', ...Object.keys(AD_EXCLUSION)].includes(f) && /\bisListedAdminId\b/.test(strip(read(f))));
    expect(users).toEqual(['app/api/cron/editorial-publish/route.ts']);
    const narrowing = sources.filter((f) => f !== 'lib/admin/list.ts' && /\bmayReachAdminPages\b/.test(strip(read(f))));
    expect(narrowing).toEqual(['lib/supabase/middleware.ts']);
  });

  it('the two ad exclusions read the list only to turn the ads off: one import from lib/admin/list.ts and the one pinned call, nothing else', () => {
    const present = Object.keys(AD_EXCLUSION).filter((f) => existsSync(join(SRC, f)));
    expect(present).toContain('app/api/ads/side-eligibility/route.ts');
    for (const f of present) {
      const text = strip(read(f));
      expect(text, f).toMatch(/^import \{ isListedAdminId \} from '@\/lib\/admin\/list';$/m);
      expect(text, f).toMatch(AD_EXCLUSION[f]!);
      expect([...text.matchAll(/\bisListedAdminId\b/g)].length, f).toBe(2);
      expect(text, f).not.toMatch(/\b(?:requireAdmin|mayReachAdminPages|adminEnrolOpen)\b|ADMIN_USER_IDS/);
    }
  });
});

// The guard comes first: an answer that depends on the Origin, given to someone the guard would refuse, tells a real route from a missing one.
const ORIGIN_CHECK = /\bsameOrigin\(|\bforbidden\(\)|\.get\(\s*['"](?:origin|referer|sec-fetch-site|sec-fetch-mode|sec-fetch-dest)['"]\s*\)/i;
const ANY_GUARD = /\brequireAdmin\(|\badminGate\(\)/;
const FUNCTION_START = /^(?:export )?(?:default )?(?:async )?function\b|^(?:export )?const \w+(?:: [^=\n]+)? = (?:async )?(?:\([^)\n]*\)|\w+)(?:: [^=\n]+)? =>/gm;
const IMAGE_ROUTES = ['delete-handler.ts', 'focal/route.ts', 'import/route.ts', 'non-free/route.ts', 'upload/route.ts'].map((f) => `${API_ADMIN}/images/${f}`);
const PHOTO_ROUTES = ['route.ts', 'assets/route.ts', 'fetch/route.ts'].map((f) => `${API_ADMIN}/photos/${f}`);

/** The source cut at the start of each top-level function, so an order is read inside one function. */
function functionsOf(text: string): string[] {
  const starts = [...text.matchAll(FUNCTION_START)].map((m) => m.index);
  return starts.map((s, i) => text.slice(s, starts[i + 1] ?? text.length));
}

/** The origin check of a function that runs with no admin guard before it, if any. */
function originBeforeGuard(fn: string): boolean {
  const origin = ORIGIN_CHECK.exec(fn);
  if (!origin) return false;
  const guard = ANY_GUARD.exec(fn);
  return !guard || origin.index < guard.index;
}

/** A function that calls the guard and answers something before it, other than the admin 404. */
function answersBeforeGuard(fn: string): boolean {
  const guard = /\bawait (?:requireAdmin|adminGate)\(/.exec(fn);
  if (!guard) return false;
  const before = fn.slice(0, guard.index).replace(/return adminNotFound\(\);/g, '').replace(/return \{ ok: false, res: (?:adminNotFound|notFound)\(\) \};/g, '');
  return /\breturn\b|\bthrow\b|new (?:Next)?Response\(|NextResponse\./.test(before);
}

describe('the admin guard runs before any origin check', () => {
  const adminCode = ADMIN_TREES.filter((f) => code(f) && f.startsWith(`${API_ADMIN}/`));

  it.each(adminCode)('%s: no origin check before the guard, and no origin check without one', (f) => {
    for (const fn of functionsOf(strip(read(f)))) expect(originBeforeGuard(fn), `${f}: ${fn.slice(0, 90)}`).toBe(false);
  });

  it.each([...adminCode, 'lib/entity-images/route-kit.ts', 'lib/editorial/admin-api.ts'])('%s: nothing but the admin 404 is answered before the guard', (f) => {
    for (const fn of functionsOf(strip(read(f)))) expect(answersBeforeGuard(fn), `${f}: ${fn.slice(0, 90)}`).toBe(false);
  });

  it('the image and photo routes, the MFA route and every other function that holds both run the guard first; only the six session doors do not', () => {
    for (const f of [...IMAGE_ROUTES, ...PHOTO_ROUTES]) expect(strip(read(f)), f).toMatch(/const gate = await adminGate\(\);\s*if \(!gate\.ok\) return gate\.res;\s*if \(!sameOrigin\(req\)\) return forbidden\(\);/);
    expect(strip(read(`${API_ADMIN}/${MFA_SEGMENT}/route.ts`))).toMatch(/const ctx = await requireAdmin\('mfa'\);\s*if \(!ctx\) return adminNotFound\(\);\s*if \(!sameOrigin\(req\)\) return adminNotFound\(\);/);
    const doors = OTHER_SITES.filter(([, r]) => r === CRON_GATE).map(([f]) => f).sort();
    const found = walk('').filter(code).filter((f) => functionsOf(strip(read(f))).some((fn) => ANY_GUARD.test(fn) && originBeforeGuard(fn)));
    expect(found.sort()).toEqual(doors);
    // Those six answer the admin 404 itself to a foreign origin, before the session is read (cron-door.test.ts): the same answer as the guard's.
    for (const f of doors) expect(strip(read(f)), f).not.toMatch(/\bforbidden\(\)/);
  });

  it('sameOrigin is called only from the routes above, never from a wrapper in a lib', () => {
    const callers = walk('').filter(code).filter((f) => f !== 'lib/entity-images/route-kit.ts' && /\bsameOrigin\(req\)/.test(strip(read(f))));
    const doors = OTHER_SITES.filter(([, r]) => r === CRON_GATE).map(([f]) => f);
    expect(callers.sort()).toEqual([...IMAGE_ROUTES, ...PHOTO_ROUTES, `${API_ADMIN}/${MFA_SEGMENT}/route.ts`, ...doors].sort());
  });
});

describe('the MFA paths and the redirect to /login', () => {
  it('the MFA segment is named only by the admin lock\'s own files (never robots, the sitemap, a link or a nav)', () => {
    const own = (f: string): boolean => f.startsWith('lib/admin/') || f.startsWith('components/admin/mfa/') || f.includes(`/admin/${MFA_SEGMENT}/`) || f.startsWith(`app/api/admin/${MFA_SEGMENT}/`);
    const named = walk('').filter(code).filter((f) => f.includes(MFA_SEGMENT) || read(f).includes(MFA_SEGMENT)).filter((f) => !own(f));
    expect(named).toEqual([]);
    // robots.ts keeps its own '/admin/' disallow of before (nothing added to it); it never names the MFA segment.
    for (const f of ['app/robots.ts', 'app/sitemap.ts']) expect(read(f), f).not.toContain(MFA_SEGMENT);
    const robotsTxt = join(SRC, '../public/robots.txt');
    if (existsSync(robotsTxt)) expect(readFileSync(robotsTxt, 'utf8')).not.toContain(MFA_SEGMENT);
  });

  it('the middleware no longer sends /admin to /login (it still refreshes its session)', () => {
    const mw = strip(read('lib/supabase/middleware.ts'));
    const list = /const PROTECTED_PATHS = \[([^\]]*)\]/.exec(mw);
    expect(list).not.toBeNull();
    expect(list![1]).not.toMatch(/admin/);
    expect(strip(read('middleware.ts'))).toMatch(/const PROTECTED_PATH_PREFIXES = \['\/onboarding', '\/settings', '\/admin'\];/);
  });
});
