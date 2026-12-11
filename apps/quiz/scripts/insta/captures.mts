// Lot INSTA-1, integration: the owner's captures.
//   cd apps/quiz && ../../node_modules/.bin/tsx scripts/insta/captures.mts --css <dir of the built css of the kpop app> [--out <dir>]
//
// 1. The panel: the components of components/admin/insta (and the helpers of lib/insta) are rendered with INVENTED data to static HTML (renderToStaticMarkup),
//    written next to the built CSS of the kpop app, opened by Playwright from file:// at 390 and 1280 px with reduced motion, and checked with axe
//    (the way e2e/ux-v1/helpers/a11y.ts runAxe does: serious and critical only). NO auth bypass, NO change to the admin guard: the real pages are never opened.
// 2. The slide templates: every template of lane B is drawn by the real renderer (the board comparison with its prototype is scripts/insta/render-compare.mts, run first with the same --out).
// 3. index.html: the panel captures, the axe result, and each template next to its prototype board.
// Chromium: O1_CHROMIUM or PLAYWRIGHT_CHROMIUM_PATH, else the newest headless shell of ~/Library/Caches/ms-playwright.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { chromium } from '@playwright/test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';

import { CaptionEditor } from '../../src/components/admin/insta/CaptionEditor';
import { Banner } from '../../src/components/admin/insta/Banner';
import { PanelNav } from '../../src/components/admin/insta/PanelNav';
import { UploadForm } from '../../src/components/admin/insta/UploadForm';
import { WeekCalendar } from '../../src/components/admin/insta/WeekCalendar';
import { buildWeek, tokenStatus } from '../../src/components/admin/insta/week';
import { frameToStory } from '../../src/lib/insta/compose/story-frame';
import { renderJpeg, renderPng } from '../../src/lib/insta/render/render';
import { SAMPLES } from '../../src/lib/insta/render/samples';

const args = process.argv.slice(2);
const arg = (k: string, d: string | null): string | null => { const i = args.indexOf(k); return i >= 0 ? (args[i + 1] ?? d) : d; };
const OUT = resolve(arg('--out', '/Users/louis/IT/Dev/projects/KpopQuizzV2/Claude outputs/insta-captures') as string);
const CSS_DIR = arg('--css', null);
const WORK = resolve(arg('--work', join(OUT, '_panel-html')) as string);

function browserPath(): string | undefined {
  const env = process.env.O1_CHROMIUM ?? process.env.PLAYWRIGHT_CHROMIUM_PATH;
  if (env) return env;
  const root = join(homedir(), 'Library', 'Caches', 'ms-playwright');
  if (!existsSync(root)) return undefined;
  for (const d of readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().reverse()) {
    for (const sub of readdirSync(join(root, d))) { const p = join(root, d, sub, 'chrome-headless-shell'); if (existsSync(p)) return p; }
  }
  return undefined;
}

/** axe-core, resolved the way e2e/ux-v1/helpers/a11y.ts does (installed with eslint-config-next). */
function axePath(): string {
  const cfg = realpathSync(join(process.cwd(), 'node_modules/eslint-config-next'));
  const plugin = createRequire(join(cfg, 'index.js')).resolve('eslint-plugin-jsx-a11y');
  return createRequire(plugin).resolve('axe-core');
}

// ---------- invented data ----------

const NOW = new Date('2026-12-14T10:00:00.000Z');
const WEEK = new Date('2026-12-14T00:00:00.000Z');
const slots = [
  { id: 1, weekday: 1, time_utc: '12:00', lane: 'feed' as const, post_type: 'article' as const, label: null, enabled: true },
  { id: 2, weekday: 2, time_utc: '12:00', lane: 'feed' as const, post_type: 'quiz' as const, label: null, enabled: true },
  { id: 3, weekday: 3, time_utc: '12:00', lane: 'feed' as const, post_type: 'kpopdle' as const, label: null, enabled: true },
  { id: 4, weekday: 1, time_utc: '05:00', lane: 'story' as const, post_type: 'kpopdle' as const, label: null, enabled: true },
  { id: 5, weekday: 2, time_utc: '16:00', lane: 'story' as const, post_type: 'debate' as const, label: null, enabled: true },
];
const card = (id: number, title: string, type: 'quiz' | 'kpopdle' | 'article' | 'debate', status: 'draft' | 'to_approve' | 'scheduled' | 'published' | 'failed', lane: 'feed' | 'story', at: string | null, manual = false) => ({ id, title, type, status, lane, at, manual });
const cards = [
  card(11, 'Quiz LUMINA, 5 questions', 'quiz', 'scheduled', 'feed', '2026-12-15T12:00:00.000Z'),
  card(12, 'Kpopdle #214', 'kpopdle', 'to_approve', 'feed', '2026-12-16T12:00:00.000Z'),
  card(13, 'Article sans titre', 'article', 'draft', 'feed', '2026-12-14T12:00:00.000Z', true),
  card(14, 'Débat : pré-sortie ou album', 'debate', 'draft', 'story', '2026-12-15T16:00:00.000Z', true),
  card(15, 'Indice Kpopdle', 'kpopdle', 'failed', 'story', '2026-12-14T05:00:00.000Z'),
];
const tray = [card(16, 'Quiz ORBIT9, 5 questions', 'quiz', 'draft', 'feed', null)];
const days = buildWeek(WEEK, slots, cards.filter((c) => c.at !== null) as never);

const shell = (over: Record<string, unknown> = {}) => ({
  live: true, problem: null, settings: null, mode: 'api', dry: true, paused: false, token: tokenStatus('2026-11-10', true, NOW), aiOn: true, aiSpend: 0.02, aiCap: 5, handle: 'invented_account',
  quota: { used: 3, total: 50 }, followers: 120, now: NOW, ...over,
});

// ---------- the panel, as static HTML ----------

async function panelPages(): Promise<Array<{ id: string; title: string; body: string }>> {
  const { PathnameContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
  const wrap = (node: unknown): ReturnType<typeof h> => h(AppRouterContext.Provider, { value: router as never }, node as never);
  const page = (inner: unknown[]): string => renderToStaticMarkup(wrap(
    h(PathnameContext.Provider, { value: '/admin/insta' }, h('div', { className: 'mx-auto flex max-w-[1100px] flex-col gap-4 p-4 pb-12', 'data-insta-panel': '' },
      h('header', { className: 'flex flex-col gap-2' }, h('h1', { className: 'text-2xl font-bold text-primary' }, 'Instagram kpopVerse'), h(Banner, { shell: shell() as never }), h(PanelNav)),
      h('main', { className: 'flex flex-col gap-4' }, ...inner)))),
  );
  const calendar = page([h(WeekCalendar, { days, tray, prevWeek: '2026-12-07', nextWeek: '2026-12-21', thisWeek: '2026-12-14', rangeLabel: '14 au 20 décembre 2026' })]);
  const fiche = page([
    h('section', { className: 'rounded-xl border border-default bg-surface p-4' },
      h('h2', { className: 'mb-3 text-lg font-bold text-primary' }, 'Contenu et légende'),
      h(CaptionEditor, { initial: 'Invented quiz night for the fans #kpopquiz #kpop #quiz #fans #lumina #extra' }),
      h(UploadForm)),
  ]);
  const alerts = renderToStaticMarkup(
    h(PathnameContext.Provider, { value: '/admin/insta' }, h('div', { className: 'mx-auto flex max-w-[1100px] flex-col gap-4 p-4' },
      h(Banner, { shell: shell({ paused: true, dry: false, token: tokenStatus('2026-10-10', true, NOW) }) as never }),
      h(Banner, { shell: shell({ token: tokenStatus('2026-10-26', true, NOW), mode: 'kit' }) as never }))),
  );
  return [
    { id: 'calendrier', title: 'Calendrier (vue semaine)', body: calendar },
    { id: 'fiche', title: 'Légende et téléversement', body: fiche },
    { id: 'bandeau', title: 'Bandeau : pause, jeton en danger, jeton à renouveler', body: alerts },
  ];
}

// ---------- templates ----------

const PHOTO_PNG = async (): Promise<string> => {
  const buf = await sharp({ create: { width: 936, height: 800, channels: 3, background: { r: 240, g: 160, b: 190 } } })
    .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="936" height="800"><circle cx="468" cy="330" r="190" fill="#7a2650"/><rect x="238" y="560" width="460" height="300" rx="150" fill="#7a2650"/></svg>'), top: 0, left: 0 }]).jpeg().toBuffer();
  return `data:image/jpeg;base64,${buf.toString('base64')}`;
};

async function templates(): Promise<Array<{ id: string; label: string; file: string }>> {
  const dir = join(OUT, 'templates');
  mkdirSync(dir, { recursive: true });
  const out: Array<{ id: string; label: string; file: string }> = [];
  const put = async (id: string, label: string, png: Buffer): Promise<void> => { writeFileSync(join(dir, `${id}.png`), png); out.push({ id, label, file: `templates/${id}.png` }); };
  await put('quiz-answers', 'Quiz, diapo des réponses (sans planche : à valider par le propriétaire)', await renderPng(SAMPLES.quizAnswers));
  await put('dle-story', 'Kpopdle, Story (sans planche : à valider par le propriétaire)', await renderPng(SAMPLES.dleStory));
  const photo = await PHOTO_PNG();
  const bday = SAMPLES.birthday as { template: 'birthday'; input: Record<string, unknown> };
  await put('birthday-photo', 'Anniversaire bday-2, version photo (photo inventée, crédit)', await renderPng({ template: 'birthday', input: { ...bday.input, slot: { mode: 'photo', photo: { dataUri: photo, credit: 'Photo: Invented Author, CC BY, via Wikimedia Commons' } } } } as never));
  await put('birthday-text', 'Anniversaire bday-2, version texte', await renderPng({ template: 'birthday', input: { ...bday.input, slot: { mode: 'none' } } } as never));
  const story = await frameToStory(await renderJpeg({ template: 'birthday', input: { ...bday.input, slot: { mode: 'none' } } } as never));
  await put('birthday-story', 'Anniversaire en Story (la carte centrée sur 1080x1920)', await sharp(story).png().toBuffer());
  return out;
}

// ---------- the report page ----------

interface Finding { id: string; impact: string; help: string; nodes: string[] }

async function main(): Promise<void> {
  if (!CSS_DIR) throw new Error('--css <dir of the built css> is required');
  mkdirSync(OUT, { recursive: true });
  mkdirSync(WORK, { recursive: true });
  const css = readdirSync(CSS_DIR).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(CSS_DIR, f), 'utf8')).join('\n');
  if (css.length < 1000) throw new Error('the built css looks empty');
  const cssFile = join(WORK, 'kpop.css');
  writeFileSync(cssFile, css);

  const pages = await panelPages();
  for (const p of pages) {
    writeFileSync(join(WORK, `${p.id}.html`), `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${p.title}</title><link rel="stylesheet" href="kpop.css"></head><body class="bg-page text-primary"><div id="root">${p.body}</div></body></html>`);
  }

  const browser = await chromium.launch(browserPath() ? { executablePath: browserPath() } : {});
  const axeFile = axePath();
  const axe: Record<string, Finding[]> = {};
  const shots: Array<{ id: string; title: string; width: number; file: string; findings: number }> = [];
  for (const width of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
    for (const p of pages) {
      const page = await ctx.newPage();
      await page.goto(pathToFileURL(join(WORK, `${p.id}.html`)).href);
      await page.addScriptTag({ path: axeFile });
      const findings = await page.evaluate(async () => {
        const w = window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; impact: string | null; help: string; nodes: { target: string[] }[] }[] }> } };
        const r = await w.axe.run(document, { resultTypes: ['violations'] });
        return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => ({ id: v.id, impact: String(v.impact), help: v.help, nodes: v.nodes.slice(0, 5).map((n) => n.target.join(' ')) }));
      });
      axe[`${p.id}@${width}`] = findings;
      const file = `panel/${p.id}-${width}.png`;
      mkdirSync(join(OUT, 'panel'), { recursive: true });
      await page.screenshot({ path: join(OUT, file), fullPage: true });
      shots.push({ id: p.id, title: p.title, width, file, findings: findings.length });
      await page.close();
    }
    await ctx.close();
  }
  await browser.close();
  writeFileSync(join(OUT, 'axe.json'), `${JSON.stringify({ rule: 'serious and critical only, axe-core as in e2e/ux-v1/helpers/a11y.ts runAxe', pages: axe }, null, 2)}\n`);

  const tpl = await templates();
  type Cmp = { id: string; board: string; percent: number; pass: boolean; worstBlockPercent?: number };
  const results: Cmp[] = existsSync(join(OUT, 'results.json')) ? (JSON.parse(readFileSync(join(OUT, 'results.json'), 'utf8')) as { results: Cmp[] }).results : [];
  const files = readdirSync(OUT);
  const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const total = Object.values(axe).reduce((n, f) => n + f.length, 0);
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>INSTA-1, captures</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:24px;max-width:1500px;color:#1d1d1f}h1,h2{margin:1.2em 0 .4em}img{max-width:100%;height:auto;border:1px solid #ccc}figure{margin:0 0 24px}figcaption{font-size:14px;color:#444;margin-bottom:6px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px;text-align:left}.grid{display:flex;flex-wrap:wrap;gap:16px}.grid figure{max-width:520px}</style></head><body>
<h1>INSTA-1, captures de la lot d'intégration</h1>
<p>Données inventées. Aucun contournement du verrou admin : les composants du panneau sont rendus en HTML statique, puis ouverts depuis file:// avec le CSS construit de l'app kpop (390 et 1280 px, mouvement réduit).</p>
<h2>Accessibilité (axe, graves et critiques seulement)</h2>
<p>Total : <strong>${total}</strong> violation(s).</p>
<table><tr><th>Page</th><th>Largeur</th><th>Violations</th></tr>${shots.map((s) => `<tr><td>${esc(s.title)}</td><td>${s.width}</td><td>${s.findings}</td></tr>`).join('')}</table>
<p>Détail : <a href="axe.json">axe.json</a>.</p>
<h2>Panneau</h2>
<div class="grid">${shots.map((s) => `<figure><figcaption>${esc(s.title)}, ${s.width} px</figcaption><img src="${s.file}" alt="${esc(s.title)} à ${s.width} pixels" loading="lazy"></figure>`).join('')}</div>
<h2>Gabarits contre leur planche</h2>
<p>Chaque image : planche du prototype | gabarit | différence. Seuil fixe imprimé par render-compare.mts.</p>
<table><tr><th>Gabarit</th><th>Planche</th><th>Écart</th><th>Pire bloc de 120 px</th><th>Seuil</th></tr>${results.map((r) => `<tr><td>${esc(r.id)}</td><td>${esc(r.board)}</td><td>${r.percent}%</td><td>${r.worstBlockPercent ?? ''}%</td><td>${r.pass ? 'sous le seuil' : 'AU-DESSUS'}</td></tr>`).join('')}</table>
<p>Deux seuils : 2 % des pixels sur l'image entière, et 20 % dans aucun bloc de 120 px (un texte qui passe à la ligne autrement fait peu sur l'image entière mais beaucoup dans son bloc). Les polices sont les mêmes des deux côtés : Caveat, Gaegu et Fraunces d'origine (fichiers OFL de @fontsource), Unbounded 700 et Inter 700 pour les graisses qui manquent.</p>
<div class="grid">${results.map((r) => `<figure><figcaption>${esc(r.id)} (${esc(r.board)}) : ${r.percent}%</figcaption><img src="${r.id}.png" alt="${esc(r.id)} à côté de sa planche ${esc(r.board)}" loading="lazy"></figure>`).join('')}</div>
<h2>Gabarits sans planche validée, et variantes</h2>
<div class="grid">${[...files.filter((f) => f.endsWith('.template.png') && !results.some((r) => `${r.id}.template.png` === f)).map((f) => ({ label: f.replace('.template.png', ''), file: f })), ...tpl].map((t) => `<figure><figcaption>${esc(t.label)}</figcaption><img src="${t.file}" alt="${esc(t.label)}" loading="lazy"></figure>`).join('')}</div>
</body></html>`;
  writeFileSync(join(OUT, 'index.html'), html);
  console.log(JSON.stringify({ out: OUT, axeViolations: total, panelShots: shots.length, templates: tpl.length, compared: results.length }, null, 2));
}

main().catch((e) => { console.error(e instanceof Error ? e.stack : e); process.exit(1); });
