// CHANTIER-1 lot T1: the production build of each site fails, before next build, when a variable it cannot live without is missing or wrong.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { gateOn } from '../private-launch/config';

import { indexingOpenFor, parseLaunchDate } from './indexing';
import { guardFlagOn, guardLaunchDate, guardSiteId, KPOP_ORIGIN, prodEnvGuard, prodEnvGuardReport, PROJECT_SITE, SITE_ID_ENV, WAIVE_ENV } from './prod-env-guard';
import { flagOn, resolveSiteId } from './registry';

import type { GuardEnv } from './prod-env-guard';

const TODAY = '2026-12-20';
const PROD = { VERCEL: '1', VERCEL_ENV: 'production' };
const KPOP: GuardEnv = { ...PROD, VERCEL_PROJECT_NAME: 'kpopquiz', NEXT_PUBLIC_UX_V1: '1', NEXT_PUBLIC_UX_V12: '1', NEXT_PUBLIC_SITE_URL: KPOP_ORIGIN };
const HUB: GuardEnv = { ...PROD, VERCEL_PROJECT_NAME: 'fandomverse', NEXT_PUBLIC_SITE_ID: 'hub', NET_INDEXING: '1', NET_CARDS: '1', PRIVATE_LAUNCH: '0', NET_LAUNCH_DATE: '2026-11-07' };
const ANIME: GuardEnv = { ...PROD, VERCEL_PROJECT_NAME: 'otakuquiz', NEXT_PUBLIC_SITE_ID: 'anime', NET_INDEXING: '1' };
const names = (env: GuardEnv, today = TODAY): string[] => prodEnvGuard(env, today).problems.map((p) => p.name);
const without = (env: GuardEnv, key: string): GuardEnv => Object.fromEntries(Object.entries(env).filter(([k]) => k !== key));

describe('where the guard checks nothing', () => {
  it.each([
    ['a local build', {}],
    ['a preview on Vercel', { VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_PROJECT_NAME: 'kpopquiz' }],
    ['a development build on Vercel', { VERCEL: '1', VERCEL_ENV: 'development' }],
    ['VERCEL_ENV=production outside Vercel (CI, a parity build)', { VERCEL_ENV: 'production' }],
    ['a production build of a project that has no rule', { ...PROD, VERCEL_PROJECT_NAME: 'gamersquiz' }],
  ] as [string, GuardEnv][])('%s', (_label, env) => {
    const r = prodEnvGuard(env, TODAY);
    expect(r.applies).toBe(false);
    expect(r.problems).toEqual([]);
    expect(r.checked).toEqual([]);
  });
});

describe('kpop production', () => {
  it('passes with the two flags on and the site address', () => {
    const r = prodEnvGuard(KPOP, TODAY);
    expect(r).toMatchObject({ applies: true, site: 'kpop', problems: [], waived: [] });
    expect(r.checked).toEqual(['NEXT_PUBLIC_UX_V1', 'NEXT_PUBLIC_UX_V12', 'NEXT_PUBLIC_SITE_URL']);
  });
  it('true is on, as the route list reads it', () => {
    expect(names({ ...KPOP, NEXT_PUBLIC_UX_V1: 'true', NEXT_PUBLIC_UX_V12: 'true' })).toEqual([]);
  });
  it.each(['NEXT_PUBLIC_UX_V1', 'NEXT_PUBLIC_UX_V12', 'NEXT_PUBLIC_SITE_URL'])('fails when %s is missing', (key) => {
    expect(names(without(KPOP, key))).toEqual([key]);
  });
  it.each(['0', 'false', '', 'yes', 'on', 'TRUE', '2'])('fails when a flag is "%s"', (v) => {
    expect(names({ ...KPOP, NEXT_PUBLIC_UX_V1: v })).toEqual(['NEXT_PUBLIC_UX_V1']);
    expect(names({ ...KPOP, NEXT_PUBLIC_UX_V12: v })).toEqual(['NEXT_PUBLIC_UX_V12']);
  });
  it.each([
    'https://www.kpopquiz.org', 'http://kpopquiz.org', 'https://kpopquiz.org:8443', 'https://kpopquiz.org/en', 'https://kpopquiz.org/?a=1',
    'https://kpopquiz.org.evil.example', 'https://user@kpopquiz.org', 'kpopquiz.org', 'http://localhost:3021', 'https://kpopquiz-git-main.vercel.app', '   ',
  ])('fails when the site address is "%s"', (v) => {
    expect(names({ ...KPOP, NEXT_PUBLIC_SITE_URL: v })).toEqual(['NEXT_PUBLIC_SITE_URL']);
  });
  // The sign-in links add a path to the value as it is written (sign-in-sheet.tsx, login-body.tsx, quiz-card.tsx): a final slash gives
  // //auth/callback, a space gives an address that is not one. So the value is compared character for character.
  it.each([
    'https://kpopquiz.org/', ' https://kpopquiz.org', 'https://kpopquiz.org ', 'https://kpopquiz.org\n', 'https://kpopquiz.org:443',
    'HTTPS://kpopquiz.org', 'https://KPOPQUIZ.org', 'https:kpopquiz.org', 'https://kpopquiz.org#', 'https://kpopquiz.org?',
  ])('the site address is compared character for character: "%s" fails', (v) => {
    expect(names({ ...KPOP, NEXT_PUBLIC_SITE_URL: v })).toEqual(['NEXT_PUBLIC_SITE_URL']);
  });
  // The application reads a flag with no trim (lib/site/registry.ts flagOn): "1 " is off there, so it is off here.
  it.each([' 1', '1 ', '1\n', ' true ', 'true\n', '\t1'])('a flag with a space around is off, as the application reads it: "%s"', (v) => {
    expect(names({ ...KPOP, NEXT_PUBLIC_UX_V1: v })).toEqual(['NEXT_PUBLIC_UX_V1']);
    expect(names({ ...KPOP, NEXT_PUBLIC_UX_V12: v })).toEqual(['NEXT_PUBLIC_UX_V12']);
    expect(names({ ...HUB, NET_INDEXING: v })).toEqual(['NET_INDEXING']);
    expect(names({ ...HUB, NET_CARDS: v })).toEqual(['NET_CARDS']);
    expect(names({ ...ANIME, NET_INDEXING: v })).toEqual(['NET_INDEXING']);
  });
  it('the project name is not needed: a production build with no site id is kpop', () => {
    expect(names(without(KPOP, 'VERCEL_PROJECT_NAME'))).toEqual([]);
    expect(names(without(without(KPOP, 'VERCEL_PROJECT_NAME'), 'NEXT_PUBLIC_UX_V12'))).toEqual(['NEXT_PUBLIC_UX_V12']);
  });
  it('the variables of the other sites are not asked of kpop', () => {
    expect(names({ ...KPOP, NET_INDEXING: '0', NET_CARDS: '0' })).toEqual([]);
  });
});

describe('hub production', () => {
  it('passes with the four variables', () => {
    const r = prodEnvGuard(HUB, TODAY);
    expect(r).toMatchObject({ applies: true, site: 'hub', problems: [] });
    expect(r.checked).toEqual(['NET_INDEXING', 'NET_CARDS', 'PRIVATE_LAUNCH', 'NET_LAUNCH_DATE']);
  });
  it.each(['NET_INDEXING', 'NET_CARDS', 'PRIVATE_LAUNCH'])('fails when %s is missing', (key) => {
    expect(names(without(HUB, key))).toEqual([key]);
  });
  it('fails when the launch date is missing or not a real date', () => {
    expect(names(without(HUB, 'NET_LAUNCH_DATE'))).toEqual(['NET_LAUNCH_DATE']);
    expect(names({ ...HUB, NET_LAUNCH_DATE: '2026-02-30' })).toEqual(['NET_LAUNCH_DATE']);
    expect(names({ ...HUB, NET_LAUNCH_DATE: '07/11/2026' })).toEqual(['NET_LAUNCH_DATE']);
  });
  it('NET_INDEXING off is allowed only before the launch day', () => {
    expect(names({ ...HUB, NET_INDEXING: '0', NET_LAUNCH_DATE: '2026-12-21' })).toEqual([]);
    expect(names({ ...HUB, NET_INDEXING: '0', NET_LAUNCH_DATE: '2026-12-20' })).toEqual(['NET_INDEXING']);
    expect(names({ ...HUB, NET_INDEXING: '0', NET_LAUNCH_DATE: '2026-11-07' })).toEqual(['NET_INDEXING']);
  });
  it('PRIVATE_LAUNCH only has to be set: open or closed is the owner\'s choice', () => {
    expect(names({ ...HUB, PRIVATE_LAUNCH: '1' })).toEqual([]);
    expect(names({ ...HUB, PRIVATE_LAUNCH: 'off' })).toEqual([]);
    expect(names({ ...HUB, PRIVATE_LAUNCH: '  ' })).toEqual(['PRIVATE_LAUNCH']);
  });
  it('every problem is listed at once', () => {
    expect(names({ ...PROD, VERCEL_PROJECT_NAME: 'fandomverse', NEXT_PUBLIC_SITE_ID: 'hub' })).toEqual(['NET_INDEXING', 'NET_CARDS', 'PRIVATE_LAUNCH', 'NET_LAUNCH_DATE']);
  });
});

describe('anime production', () => {
  it('passes with NET_INDEXING on, and asks nothing else', () => {
    const r = prodEnvGuard(ANIME, TODAY);
    expect(r).toMatchObject({ applies: true, site: 'anime', problems: [] });
    expect(r.checked).toEqual(['NET_INDEXING']);
  });
  it('fails when NET_INDEXING is missing or off', () => {
    expect(names(without(ANIME, 'NET_INDEXING'))).toEqual(['NET_INDEXING']);
    expect(names({ ...ANIME, NET_INDEXING: 'false' })).toEqual(['NET_INDEXING']);
  });
  it('a launch day still ahead allows a closed site', () => {
    expect(names({ ...ANIME, NET_INDEXING: '0', NET_LAUNCH_DATE: '2027-01-15' })).toEqual([]);
  });
});

describe('the project and the site must agree', () => {
  const out = (env: GuardEnv): string => prodEnvGuardReport(env, TODAY).lines.map((l) => `${l.level}: ${l.text}`).join('\n');
  it('fandomverse with no site id would build kpop: refused, and the rules checked are the ones of fandomverse', () => {
    const env = { ...PROD, VERCEL_PROJECT_NAME: 'fandomverse', NEXT_PUBLIC_UX_V1: '1', NEXT_PUBLIC_UX_V12: '1', NEXT_PUBLIC_SITE_URL: KPOP_ORIGIN };
    const r = prodEnvGuard(env, TODAY);
    expect(r).toMatchObject({ applies: true, site: 'hub', project: 'fandomverse' });
    expect(r.problems.map((p) => p.name)).toEqual([SITE_ID_ENV, 'NET_INDEXING', 'NET_CARDS', 'PRIVATE_LAUNCH', 'NET_LAUNCH_DATE']);
    expect(out(env)).toContain('Production environment of the Vercel project fandomverse:');
    expect(out(env)).toContain(`error:   ${SITE_ID_ENV} must be hub on this project`);
    expect(out(env)).not.toContain('kpopquiz');
    expect(out(env)).not.toContain('NEXT_PUBLIC_UX_V1');
  });
  it('otakuquiz set to build the hub: refused under the name of otakuquiz', () => {
    const env = { ...ANIME, NEXT_PUBLIC_SITE_ID: 'hub', NET_CARDS: '1', PRIVATE_LAUNCH: '0', NET_LAUNCH_DATE: '2026-11-07' };
    expect(names(env)).toEqual([SITE_ID_ENV]);
    expect(out(env)).toContain('Production environment of the Vercel project otakuquiz:');
    expect(out(env)).not.toContain('fandomverse');
  });
  it('kpopquiz building another site: refused, and the rules checked are the ones of kpopquiz', () => {
    const env = { ...HUB, VERCEL_PROJECT_NAME: 'kpopquiz' };
    expect(prodEnvGuard(env, TODAY)).toMatchObject({ site: 'kpop', project: 'kpopquiz' });
    expect(names(env)).toEqual([SITE_ID_ENV, 'NEXT_PUBLIC_UX_V1', 'NEXT_PUBLIC_UX_V12', 'NEXT_PUBLIC_SITE_URL']);
    expect(out(env)).toContain('Production environment of the Vercel project kpopquiz:');
    expect(out(env)).not.toContain('fandomverse');
  });
  it('a wrong site is never waived, and a waiver never turns a wrong site into an OK', () => {
    const env = { ...HUB, VERCEL_PROJECT_NAME: 'kpopquiz', NEXT_PUBLIC_UX_V1: '1', NEXT_PUBLIC_UX_V12: '1', NEXT_PUBLIC_SITE_URL: KPOP_ORIGIN, [WAIVE_ENV]: `${SITE_ID_ENV},SITE_ID` };
    expect(names(env)).toEqual([SITE_ID_ENV]);
    expect(prodEnvGuardReport(env, TODAY).exit).toBe(1);
  });
  it('the project name is read whatever its case, and the server alias SITE_ID counts too', () => {
    expect(prodEnvGuard({ ...KPOP, VERCEL_PROJECT_NAME: 'KpopQuiz' }, TODAY)).toMatchObject({ applies: true, site: 'kpop', project: 'kpopquiz', problems: [] });
    expect(names({ ...without(HUB, 'NEXT_PUBLIC_SITE_ID'), SITE_ID: 'hub' })).toEqual([]);
  });
  // lib/site/registry.ts throws on these two while it loads, and its message carries the value. The guard reports them instead, by name.
  it.each([
    ['a site id the application does not know', { NEXT_PUBLIC_SITE_ID: 'value-kept-private-games' }],
    ['two site ids that disagree', { NEXT_PUBLIC_SITE_ID: 'hub', SITE_ID: 'value-kept-private-alias' }],
  ] as [string, GuardEnv][])('%s: a failure by name, never a throw, never the value', (_label, ids) => {
    for (const base of [PROD, { ...PROD, VERCEL_PROJECT_NAME: 'fandomverse', NET_INDEXING: '1', NET_CARDS: '1', PRIVATE_LAUNCH: '0', NET_LAUNCH_DATE: '2026-11-07' }]) {
      const env = { ...base, ...ids };
      expect(() => resolveSiteId(env as Parameters<typeof resolveSiteId>[0])).toThrow();
      expect(names(env)).toEqual([SITE_ID_ENV]);
      expect(prodEnvGuardReport(env, TODAY).exit).toBe(1);
      expect(out(env)).not.toContain('value-kept-private');
    }
    expect(out({ ...PROD, VERCEL_PROJECT_NAME: 'fandomverse', ...ids })).toContain('Vercel project fandomverse');
  });
  it('a project with no rule here is not named in the log', () => {
    const env = { ...PROD, VERCEL_PROJECT_NAME: 'value-kept-private-project' };
    expect(prodEnvGuardReport(env, TODAY)).toEqual({ exit: 0, lines: [{ level: 'log', text: 'prod-env-guard: nothing to check (a Vercel project that has no rule here)' }] });
  });
  it('the three projects are the ones the ignore-build script names', () => {
    const script = readFileSync(path.resolve(__dirname, '../../../scripts/vercel-ignore-build.sh'), 'utf8');
    for (const [project, site] of Object.entries(PROJECT_SITE)) expect(script).toContain(`${site}) named="$named ${project}"`);
  });
});

describe('the waiver', () => {
  it('silences the named rules only, and they are reported as waived', () => {
    const r = prodEnvGuard({ ...HUB, NET_INDEXING: '0', NET_CARDS: '0', [WAIVE_ENV]: 'NET_INDEXING' }, TODAY);
    expect(r.problems.map((p) => p.name)).toEqual(['NET_CARDS']);
    expect(r.waived.map((p) => p.name)).toEqual(['NET_INDEXING']);
  });
  it('a name that is no rule of the site waives nothing and is reported', () => {
    const r = prodEnvGuard({ ...ANIME, NET_INDEXING: '0', [WAIVE_ENV]: 'NET_INDEXNG, NET_CARDS' }, TODAY);
    expect(r.problems.map((p) => p.name)).toEqual(['NET_INDEXING']);
    expect(r.unknownWaivers).toBe(2);
  });
  it('empty or absent: nothing is waived', () => {
    expect(names({ ...ANIME, NET_INDEXING: '0', [WAIVE_ENV]: ' , ' })).toEqual(['NET_INDEXING']);
  });
  it.each(['*', 'ALL', 'net_indexing', 'NET_*', '"NET_INDEXING"', 'NET_INDEXING;NET_CARDS'])('only an exact name waives: "%s" waives nothing', (w) => {
    expect(names({ ...ANIME, NET_INDEXING: '0', [WAIVE_ENV]: w })).toEqual(['NET_INDEXING']);
  });
});

describe('the guard reads the variables as the site does', () => {
  it('NET_INDEXING: what the guard accepts is what opens the site', () => {
    for (const v of ['1', 'true', '0', 'false', '', 'yes', 'TRUE', undefined]) {
      const env = v === undefined ? without(ANIME, 'NET_INDEXING') : { ...ANIME, NET_INDEXING: v };
      expect(names(env).length === 0).toBe(indexingOpenFor('anime', v));
    }
  });
  it('the three readers of the guard are the ones of the application', () => {
    for (const v of ['1', 'true', '0', 'false', '', ' 1', '1 ', '1\n', ' true ', 'TRUE', 'yes', 'on', undefined]) expect(guardFlagOn(v)).toBe(flagOn(v));
    for (const v of ['2026-11-07', ' 2026-11-07 ', '2026-02-30', '2026-13-01', '07/11/2026', '2026-1-7', '', 'soon', undefined]) expect(guardLaunchDate(v)).toBe(parseLaunchDate(v));
    for (const env of [{}, { NEXT_PUBLIC_SITE_ID: 'hub' }, { SITE_ID: 'anime' }, { NEXT_PUBLIC_SITE_ID: ' kpop ' }, { NEXT_PUBLIC_SITE_ID: 'hub', SITE_ID: 'hub' }]) expect(guardSiteId(env)).toBe(resolveSiteId(env));
    expect(guardSiteId({ NEXT_PUBLIC_SITE_ID: 'games' })).toBe('unknown');
    expect(guardSiteId({ NEXT_PUBLIC_SITE_ID: 'hub', SITE_ID: 'anime' })).toBe('disagree');
  });
  it('the guard module loads nothing at run time (lib/site/registry.ts throws, and prints the site id, while it loads)', () => {
    const src = readFileSync(path.resolve(__dirname, 'prod-env-guard.ts'), 'utf8');
    expect([...src.matchAll(/^import .*$/gm)].map((m) => m[0])).toEqual(["import type { SiteId } from './types';"]);
  });
  it('PRIVATE_LAUNCH: the one state the guard refuses is the one that closes a production build without a word', () => {
    expect(gateOn(undefined, true)).toBe(true);
    expect(gateOn('', true)).toBe(true);
    expect(gateOn('0', true)).toBe(false);
  });
  it('no message carries a value', () => {
    const secretish = 'https://value-that-must-not-be-printed.example';
    const r = prodEnvGuard({ ...KPOP, NEXT_PUBLIC_SITE_URL: secretish, NEXT_PUBLIC_UX_V1: 'value-v1' }, TODAY);
    expect(r.problems).toHaveLength(2);
    for (const p of r.problems) { expect(p.message).not.toContain('value-'); expect(p.message).not.toContain(secretish); }
  });
});

describe('the build runs it', () => {
  const APP = path.resolve(__dirname, '../../..');
  it('before next build, after the other checks', () => {
    const pkg = JSON.parse(readFileSync(path.join(APP, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts['guard:prod-env']).toBe('tsx scripts/prod-env-guard.mts');
    const steps = (pkg.scripts.build ?? '').split(' && ');
    expect(steps).toContain('npm run guard:prod-env');
    expect(steps.indexOf('npm run guard:prod-env')).toBeLessThan(steps.indexOf('next build'));
    for (const kept of ['npm run check:routes', 'npm run check:verse-tokens', 'npm run check:env', 'next build', 'npm run check:trace']) expect(steps).toContain(kept);
  });
  it('the script prints the report of the module and exits with its code, nothing else', () => {
    const src = readFileSync(path.join(APP, 'scripts/prod-env-guard.mts'), 'utf8');
    expect(src).toContain("import { prodEnvGuardReport } from '../src/lib/site/prod-env-guard';");
    expect(src).toContain('prodEnvGuardReport(process.env, new Date().toISOString().slice(0, 10))');
    expect(src).toContain('process.exit(report.exit);');
  });
  const text = (env: GuardEnv): string => prodEnvGuardReport(env, TODAY).lines.map((l) => `${l.level}: ${l.text}`).join('\n');
  it('outside production: exit 0 and one line', () => {
    expect(prodEnvGuardReport({}, TODAY)).toEqual({ exit: 0, lines: [{ level: 'log', text: 'prod-env-guard: nothing to check (not a production build on Vercel)' }] });
  });
  it('production with a problem: exit 1, every name, no value', () => {
    const env = { ...KPOP, NEXT_PUBLIC_UX_V12: undefined, NEXT_PUBLIC_SITE_URL: 'https://www.kpopquiz.org' };
    expect(prodEnvGuardReport(env, TODAY).exit).toBe(1);
    expect(text(env)).toContain('error:   NEXT_PUBLIC_UX_V12 must be 1 (exactly, no space)');
    expect(text(env)).toContain('error:   NEXT_PUBLIC_SITE_URL must be exactly https://kpopquiz.org');
    expect(text(env)).not.toContain('www.kpopquiz.org');
  });
  // Owner, 2026-12-20: several of these variables are stored as Secret on Vercel (their value cannot be read back in the dashboard),
  // so the failure must say which variable of which project to fix, and must never print what the variable holds.
  it.each([
    ['kpopquiz', { ...KPOP, NEXT_PUBLIC_UX_V1: 'value-kept-private-1' }, ['NEXT_PUBLIC_UX_V1']],
    ['otakuquiz', { ...ANIME, NET_INDEXING: 'value-kept-private-2' }, ['NET_INDEXING']],
    ['fandomverse', { ...HUB, NET_INDEXING: 'value-kept-private-3', NET_CARDS: 'value-kept-private-4', PRIVATE_LAUNCH: '', NET_LAUNCH_DATE: 'value-kept-private-5' }, ['NET_INDEXING', 'NET_CARDS', 'PRIVATE_LAUNCH', 'NET_LAUNCH_DATE']],
  ] as const)('a failure on %s names the project and each variable, and prints no value', (project, env, names) => {
    const report = prodEnvGuardReport(env, TODAY);
    expect(report.exit).toBe(1);
    expect(text(env)).toContain(`Production environment of the Vercel project ${project}:`);
    for (const name of names) expect(text(env)).toContain(`error:   ${name} must be`);
    expect(text(env)).not.toContain('value-kept-private');
  });
  it('production with all set: exit 0 and the names checked', () => {
    expect(prodEnvGuardReport(ANIME, TODAY)).toEqual({ exit: 0, lines: [{ level: 'log', text: 'prod-env-guard: OK, production build of the anime site (Vercel project otakuquiz): NET_INDEXING' }] });
  });
  it('a waiver is printed as a warning and the build goes on', () => {
    const waived = { ...ANIME, NET_INDEXING: '0', [WAIVE_ENV]: 'NET_INDEXING' };
    expect(prodEnvGuardReport(waived, TODAY).exit).toBe(0);
    expect(text(waived)).toContain('warn: prod-env-guard: WAIVED by PROD_ENV_GUARD_WAIVE: NET_INDEXING');
  });
  // The waiver is a variable like the others: whatever was pasted in it, a name with a typo or a key, is counted and never printed.
  it.each(['https://pasted-by-mistake.example/secret', 'a-pasted-key-ABCDEFGHIJKLMNOPQRSTUVWX0123456789', 'NET_INDEXNG', 'abc,def'])('a waiver that names no rule is counted, never printed: "%s"', (w) => {
    const env = { ...ANIME, [WAIVE_ENV]: w };
    expect(prodEnvGuardReport(env, TODAY).exit).toBe(0);
    for (const part of w.split(',')) expect(text(env)).not.toContain(part);
    expect(text(env)).toContain(`${w.split(',').length} name(s) in PROD_ENV_GUARD_WAIVE match no rule of this site: they waive nothing`);
  });
  it('NET_INDEXING off before a launch day still ahead is accepted, and said in the log', () => {
    const env = { ...ANIME, NET_INDEXING: '0', NET_LAUNCH_DATE: '9999-12-31' };
    expect(prodEnvGuardReport(env, TODAY).exit).toBe(0);
    expect(text(env)).toContain('warn: prod-env-guard: NET_INDEXING is off and accepted: NET_LAUNCH_DATE is a day still ahead');
    expect(text(env)).not.toContain('9999');
  });
  // The whole point of the two laws: for every variable the guard reads, nothing it holds reaches the log, in any branch.
  it('no variable the guard reads has its content printed, whatever the others hold', () => {
    const READ = ['VERCEL_PROJECT_NAME', 'NEXT_PUBLIC_SITE_ID', 'SITE_ID', 'NEXT_PUBLIC_UX_V1', 'NEXT_PUBLIC_UX_V12', 'NEXT_PUBLIC_SITE_URL', 'NET_INDEXING', 'NET_CARDS', 'PRIVATE_LAUNCH', 'NET_LAUNCH_DATE', WAIVE_ENV];
    const src = readFileSync(path.resolve(__dirname, 'prod-env-guard.ts'), 'utf8');
    // Every way the module reads the environment: env.NAME, env[WAIVE_ENV], and mustBeOn('NAME', ...) which reads env[name]. A new way must be added here.
    expect(src.match(/env\[/g)).toHaveLength(2);
    const used = [...new Set([...src.matchAll(/env\.([A-Z][A-Z0-9_]+)|env\[(WAIVE_ENV)\]|mustBeOn\('([A-Z0-9_]+)'/g)].map((m) => m[1] ?? m[3] ?? WAIVE_ENV))].filter((n) => n !== 'VERCEL' && n !== 'VERCEL_ENV');
    expect(used.sort()).toEqual([...READ].sort());
    for (const base of [KPOP, HUB, ANIME, PROD, { ...PROD, VERCEL_PROJECT_NAME: 'fandomverse' }]) {
      for (const name of READ) {
        const marker = `MARK${name.replace(/_/g, '')}zz`;
        const printed = text({ ...base, [name]: marker });
        expect(printed, `${name} on ${JSON.stringify(Object.keys(base))}`).not.toContain(marker);
        expect(printed.toLowerCase()).not.toContain(marker.toLowerCase());
      }
    }
  });
});
