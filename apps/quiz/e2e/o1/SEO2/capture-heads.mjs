// Run O1, lot SEO-2B (SEO2): reads the served HTML of a list of paths from a local server and prints, for each, the head a crawler reads: <title>, meta description,
// the H1 text, og:title, og:description, the canonical and the meta robots. JSON lines on stdout. It only reads a local server (127.0.0.1).
//   node e2e/o1/SEO2/capture-heads.mjs http://127.0.0.1:3124 /illit-quiz /cortis-quiz ...
const [base, ...paths] = process.argv.slice(2);
if (!base || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) {
  console.error('usage: capture-heads.mjs http://127.0.0.1:<port> <path...> (a local server only)');
  process.exit(2);
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;|&#160;/g, ' ');
const text = (html) => decode(html.replace(/<!--.*?-->/gs, '').replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const attr = (tag, name) => { const m = new RegExp(`${name}="([^"]*)"`).exec(tag); return m ? decode(m[1]) : null; };
function meta(html, key, val) {
  for (const m of html.matchAll(/<meta\b[^>]*>/g)) if (attr(m[0], key) === val) return attr(m[0], 'content');
  return null;
}

for (const p of paths) {
  const res = await fetch(`${base}${p}`, { redirect: 'manual', headers: { 'user-agent': 'KpopQuizSeoLane/1.0 (editorial research)' } });
  const html = await res.text();
  const head = html.slice(0, html.indexOf('</head>') > 0 ? html.indexOf('</head>') : html.length);
  const h1s = [...html.matchAll(/<h1\b[^>]*>(.*?)<\/h1>/gs)].map((m) => text(m[1]));
  const canonical = [...head.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]).find((t) => attr(t, 'rel') === 'canonical');
  const firstH1 = html.search(/<h1\b/);
  const h2BeforeH1 = firstH1 > 0 ? (html.slice(0, firstH1).match(/<h2\b/g) ?? []).length : null;
  console.log(JSON.stringify({
    path: p,
    status: res.status,
    title: (/<title>(.*?)<\/title>/s.exec(head) ?? [])[1] ? decode(/<title>(.*?)<\/title>/s.exec(head)[1]) : null,
    description: meta(head, 'name', 'description'),
    h1: h1s.length === 1 ? h1s[0] : h1s,
    ogTitle: meta(head, 'property', 'og:title'),
    ogDescription: meta(head, 'property', 'og:description'),
    canonical: canonical ? attr(canonical, 'href') : null,
    robots: meta(head, 'name', 'robots'),
    h2BeforeH1,
  }));
}
