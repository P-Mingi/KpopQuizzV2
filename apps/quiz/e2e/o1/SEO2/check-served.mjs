// Run O1, lot SEO-2B part 2 (SEO2): reads saved HTML files of a local production server (fixture rows, head-fixture.mjs) and prints, per page, the checks of the
// content items: JSON-LD blocks parsed, visible dashes, the hub lead (words, equal to the CollectionPage description, its source links), the event lines, the songs
// section, the place of the games section, the home answer block, the /trivia answer and its JSON-LD, the sourced trivia hub link, the awards calendar.
//   node e2e/o1/SEO2/check-served.mjs <dir of .html files>

import fs from 'node:fs';
const dir = process.argv[2];
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;|&#160;/g, ' ');
const text = (h) => decode(h.replace(/<!--.*?-->/gs, '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const words = (s) => s.split(/\s+/).filter(Boolean).length;
const out = [];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.html')).sort()) {
  const html = fs.readFileSync(`${dir}/${f}`, 'utf8');
  const body = html.slice(html.indexOf('<body'));
  // JSON-LD: every block parses
  const blocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  let parsed = 0; const bad = [];
  const ld = [];
  for (const b of blocks) { try { ld.push(JSON.parse(b)); parsed++; } catch (e) { bad.push(String(e).slice(0, 80)); } }
  const vis = text(body.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' '));
  const dashes = (vis.match(/[\u2013\u2014\u2026]/g) ?? []).length;
  const row = { page: f, ldBlocks: blocks.length, ldParsed: parsed, ldBad: bad, visibleDashes: dashes };
  const pick = (re) => { const m = re.exec(body); return m ? text(m[1]) : null; };
  // the hub lead and its description
  const lead = pick(/<p class="p3-lead">([\s\S]*?)<\/p>/);
  if (lead) {
    const leadNoSrc = text((/<p class="p3-lead">([\s\S]*?)<\/p>/.exec(body)[1]).replace(/<span class="p3-src">[\s\S]*?<\/span>\.?<\/span>|<span class="p3-src">[\s\S]*?\.<\/span>/g, ''));
    const cp = ld.find((x) => x['@type'] === 'CollectionPage');
    row.lead = lead; row.leadWords = words(leadNoSrc); row.leadEqualsLd = cp ? cp.description === leadNoSrc : null;
    row.leadSources = [...(/<p class="p3-lead">([\s\S]*?)<\/p>/.exec(body)[1]).matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
  }
  const events = [...body.matchAll(/<p class="p3-event">([\s\S]*?)<\/p>/g)].map((m) => text(m[1]));
  if (events.length) row.events = events;
  const songs = pick(/<section class="ux-sec p3-songs"[^>]*>([\s\S]*?)<\/section>/);
  if (songs) row.songs = songs.slice(0, 160);
  const games = body.indexOf('id="games"'); const ways = body.indexOf('data-testid="hub-ways"');
  if (games > 0) row.gamesBeforeWays = ways < 0 ? 'no ways' : games < ways;
  const answer = pick(/<p class="p1-answer-t">([\s\S]*?)<\/p>/);
  if (answer) { row.homeAnswer = answer; row.homeAnswerWords = words(answer); row.homeH2 = pick(/<h2 id="p1-answer-h"[^>]*>([\s\S]*?)<\/h2>/); }
  const triviaIntro = pick(/<p class="trivia-hub-intro">([\s\S]*?)<\/p>/);
  if (triviaIntro) { const cp = ld.find((x) => x['@type'] === 'CollectionPage'); row.triviaAnswer = triviaIntro; row.triviaWords = words(triviaIntro); row.triviaEqualsLd = cp?.description === triviaIntro && cp?.name === pick(/<h1[^>]*>([\s\S]*?)<\/h1>/); }
  const stHub = pick(/<p class="st-hub-link">([\s\S]*?)<\/p>/);
  if (stHub) { const q = ld.find((x) => x['@type'] === 'Quiz'); const ab = pick(/<p class="st-answer-block">([\s\S]*?)<\/p>/); row.triviaHubLink = stHub; row.stAnswerWords = words(ab); row.stAnswerEqualsLd = q?.description === ab; }
  const cal = body.indexOf('<table class="kg-table">');
  if (cal > 0 && f.startsWith('kpop-awards')) { const cp = ld.find((x) => x['@type'] === 'CollectionPage'); const lead2 = pick(/<p class="p3-lead">([\s\S]*?)<\/p>/); row.calendarRows = (body.slice(cal, body.indexOf('</table>', cal)).match(/<tr>/g) ?? []).length - 1; row.awardsLeadEqualsLd = cp?.description === lead2; row.awardsLeadWords = words(lead2); row.dateModified = cp?.dateModified; row.updated = pick(/(Updated <b>[^<]*<\/b>)/); }
  const title = (/<title>(.*?)<\/title>/s.exec(html) ?? [])[1]; row.title = title ? decode(title) : null; row.titleLen = row.title?.length;
  const desc = (/<meta name="description" content="([^"]*)"/.exec(html) ?? [])[1]; row.description = desc ? decode(desc) : null; row.descLen = row.description?.length;
  row.h1 = [...body.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => text(m[1]));
  out.push(row);
}
console.log(JSON.stringify(out, null, 1));
