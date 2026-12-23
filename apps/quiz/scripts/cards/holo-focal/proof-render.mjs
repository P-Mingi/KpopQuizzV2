// CARDS-C1b proof harness: the real CardFront markup and the real card CSS of the Holo edition, in headless Chrome, before and after a focal point.
// Build: esbuild proof-server.mts (node, cjs) and proof-client.mts (browser, iife) with --jsx=automatic --loader:.css=empty --alias:@=src; then
//   PROOF_SERVER_CJS=server.cjs PROOF_CLIENT_JS=client.js node proof-render.mjs <pairs.json> <out dir>
// pairs: [{ num, name, src (absolute path of the card file), b: [fx, fy], a: [fx, fy] }]. One PNG per pair: before on the left, after on the right.
// usage: node render.mjs <pairs.json> <outdir> ; pairs: [{num,name,src,b:[fx,fy],a:[fx,fy]}]  -> <outdir>/<num>.html + .png (Chrome headless)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const H = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.resolve(H, '../../../src/styles/cards') + '/';
const css = ['cards-tokens', 'kpopcards', 'cards-face-tex', 'cards-face', 'cards-photo', 'cards-rhythm'].map((f) => readFileSync(SRC + f + '.css', 'utf8')).join('\n');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [pairsFile, outDir, mode = 'pair'] = process.argv.slice(2);
const pairs = JSON.parse(readFileSync(pairsFile, 'utf8'));
mkdirSync(outDir, { recursive: true });
const frag = (list, tag) => {
  const cfgFile = `${outDir}/.cfg-${tag}.json`, out = `${outDir}/.frag-${tag}.html`;
  writeFileSync(cfgFile, JSON.stringify({ cards: list, out }));
  execFileSync('node', [`${process.env.PROOF_SERVER_CJS}`, cfgFile]);
  return readFileSync(out, 'utf8').replaceAll('loading="lazy"', 'loading="eager"').replaceAll('decoding="async"', 'decoding="sync"');
};
const shoot = (html, name, w, h) => {
  const f = `${outDir}/${name}.html`;
  writeFileSync(f, html);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2', `--window-size=${w},${h}`, '--virtual-time-budget=4000', `--screenshot=${outDir}/${name}.png`, `file://${f}`], { stdio: 'ignore' });
};
const page = (body, cols) => `<!doctype html><meta charset=utf-8><style>${css}
body{margin:0;background:#1a1d29;font:12px system-ui;color:#ddd}.row{display:grid;grid-template-columns:repeat(${cols},300px);gap:16px;padding:16px;align-items:start}figure{margin:0}figcaption{text-align:center;padding:4px}.cell{max-width:300px}.bvc{min-height:0!important;overflow:visible!important}</style>
<body><div class=row>${body}</div><script>${readFileSync(process.env.PROOF_CLIENT_JS, 'utf8')}</script><script>window.addEventListener('load',()=>{window.bake();setTimeout(()=>window.bake(),300)})</script></body>`;
if (mode === 'pair') {
  for (const p of pairs) {
    const mk = (k) => ({ num: p.num, name: p.name, src: 'file://' + p.src, fx: p[k][0], fy: p[k][1] });
    const b = frag([mk('b')], 'b').replace('</figcaption>', ' (before)</figcaption>'), a = frag([mk('a')], 'a').replace('</figcaption>', ' (after)</figcaption>');
    shoot(page(b + a, 2), p.num, 660, 520);
  }
}
