// UX-2: counts the links inside <main> of the kpop home, on the server HTML of state 1 (scripts removed, no localStorage).
// Run against a dev server: node --experimental-strip-types scripts/ux-2/count-home-links.mts [http://localhost:3172]
const base = process.argv[2] ?? 'http://localhost:3172';
const html = await (await fetch(`${base}/`)).text();
const main = (/<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? '').replace(/<script[\s\S]*?<\/script>/g, '');
const hrefs = [...main.matchAll(/<a\s[^>]*?href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const internal = hrefs.filter((h) => h.startsWith('/') || h.startsWith('https://kpopquiz.org'));
const external = hrefs.filter((h) => !internal.includes(h));
const uniq = (a: string[]) => new Set(a).size;
const groupHubs = internal.filter((h) => /^\/[a-z0-9-]+-quiz(\?|$)/.test(h));
const quizzes = internal.filter((h) => h.startsWith('/q/'));
const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
console.log(JSON.stringify({
  anchors: hrefs.length, internal: internal.length, internalUnique: uniq(internal), external: external.length,
  groupHubsUnique: uniq(groupHubs), quizLinks: quizzes.length, quizLinksUnique: uniq(quizzes), h1,
}));
