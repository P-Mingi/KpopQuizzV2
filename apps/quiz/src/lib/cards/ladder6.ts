// Bunnyverse Cards, lot CARDS-LADDER-6 (phase 1): the pure rules of the census, the order of the subjects (decision D1), the plan of the live
// photos nobody uses, the checks of a pending photo and of a harvested file, and the choice of the files to look at. No file, no network, no
// database, no clock: scripts/cards/ladder6-*.mts pass the data in (the export of production of 2026-12-10, out of git).
// No birth date is read, kept or written here: the age rule runs in the scripts, in memory, and only its verdict (pass or fail on the photo
// date) comes in.
import { artistOf, deletionFlag, dayOf, licenceOk, reviewOpen as reviewOpenOf, shareAlike } from './photo-checks';
import { planSubject, type PlanPhoto, type Rarity } from './photocheck-plan';

export const RARITIES: Rarity[] = ['C', 'U', 'R', 'SR', 'UR', 'L'];

export interface L6Entity {
  id: string; kind: 'idol' | 'group'; name: string; group_id: string | null; qid: string | null; active: boolean; age_lock: boolean;
  lock_reasons: Record<string, string>; sort_key: string;
}
export interface L6Card { card_no: number; num: string; entity_id: string; rarity: Rarity; part: number; in_packs: boolean; photo_id: number | null }
export interface L6Pano { pano_no: number; entity_id: string; rarity: Rarity; photo_id: number | null; parts: number }
export interface L6Photo {
  id: number; entity_id: string; slot: number; status: string; sha1: string | null; source_page: string; source_width: number; source_height: number;
  parts: number | null; stage: boolean; quality: number | null; event_date: string | null; event_name: string | null; review_note: string | null;
  focal_x: number; focal_y: number;
}
export interface L6Export { photos: L6Photo[]; catalog: L6Card[]; panoramas: L6Pano[] }
export interface L6Order { plays_by_group: Record<string, number>; wishlist_by_card: Record<string, number> }

export const isLive = (p: { status: string }): boolean => p.status === 'auto' || p.status === 'approved';
export const slugOf = (id: string): string => id.slice(id.indexOf(':') + 1);

/** The editions of an idol in the packs (a person has one card per edition). */
export function editionsInPacks(cards: L6Card[], entity: string): Rarity[] {
  return RARITIES.filter((r) => cards.some((c) => c.entity_id === entity && c.rarity === r && c.in_packs));
}

export interface Subject {
  entity: string; kind: 'idol' | 'group'; group: string | null;
  /** Rarities to fill: an idol the ones not in the packs; a group only its Gold (UR). */
  missing: Rarity[];
  /** Of these, the ones that already have a BV1 number out of the packs. */
  numbered: Rarity[];
  hasCards: boolean; cardCount: number; wishers: number; plays: number; active: boolean;
}

/** The subjects of the lot: every idol outside age_lock with fewer than six editions in the packs, and every group outside age_lock without
 *  a Gold (UR) in the packs. */
export function subjectsOf(entities: L6Entity[], cards: L6Card[]): Subject[] {
  const out: Subject[] = [];
  for (const e of entities) {
    if (e.age_lock) continue;
    // ORCH decision 2 (2026-12-10): an inactive group stays inactive and out of the SQL (activating it also opens its focus pack in 104)
    if (e.kind === 'group' && !e.active) continue;
    const mine = cards.filter((c) => c.entity_id === e.id);
    const packs = editionsInPacks(mine, e.id);
    const missing = e.kind === 'idol' ? RARITIES.filter((r) => !packs.includes(r)) : packs.includes('UR') ? [] : (['UR'] as Rarity[]);
    if (missing.length === 0) continue;
    out.push({
      entity: e.id, kind: e.kind, group: e.kind === 'group' ? e.id : e.group_id, missing,
      numbered: missing.filter((r) => mine.some((c) => c.rarity === r)), hasCards: mine.length > 0, cardCount: mine.length, wishers: 0, plays: 0, active: e.active,
    });
  }
  return out;
}

/** Decision D1. Biggest first: the 90-day plays of the group of the subject (a solo idol: its own slug; general-kpop is not a subject), then
 *  the wishlist for ties and for the subjects with no plays. Inside a group the idols come first (more existing cards, then more wishers,
 *  then name), then the group's Gold. Returns the subjects in work order, with plays and wishers filled in. */
export function orderSubjects(subjects: Subject[], entities: L6Entity[], cards: L6Card[], order: L6Order): Subject[] {
  const byId = new Map(entities.map((e) => [e.id, e]));
  const wished = (entity: string): number => cards.filter((c) => c.entity_id === entity).reduce((n, c) => n + (order.wishlist_by_card[String(c.card_no)] ?? 0), 0);
  const playsOf = (s: Subject): number => order.plays_by_group[slugOf(s.group ?? s.entity)] ?? 0;
  const withData = subjects.map((s) => ({ ...s, plays: playsOf(s), wishers: wished(s.entity) }));
  // a group's rank is its plays, then the wishers of every card of the group and of its members
  const groupWish = new Map<string, number>();
  for (const e of entities) {
    const g = e.kind === 'group' ? e.id : e.group_id ?? e.id;
    groupWish.set(g, (groupWish.get(g) ?? 0) + wished(e.id));
  }
  const gkey = (s: Subject): string => s.group ?? s.entity;
  return withData.sort((a, b) => {
    if (a.plays !== b.plays) return b.plays - a.plays;
    const ga = groupWish.get(gkey(a)) ?? 0, gb = groupWish.get(gkey(b)) ?? 0;
    if (ga !== gb) return gb - ga;
    if (gkey(a) !== gkey(b)) return gkey(a) < gkey(b) ? -1 : 1;
    if (a.kind !== b.kind) return a.kind === 'idol' ? -1 : 1;
    if (a.cardCount !== b.cardCount) return b.cardCount - a.cardCount;
    if (a.wishers !== b.wishers) return b.wishers - a.wishers;
    return (byId.get(a.entity)!.sort_key ?? a.entity) < (byId.get(b.entity)!.sort_key ?? b.entity) ? -1 : 1;
  });
}

/** The live photos no card and no panorama uses. */
export function unusedLivePhotos(exp: L6Export): L6Photo[] {
  const used = new Set<number>();
  for (const c of exp.catalog) if (c.photo_id !== null) used.add(c.photo_id);
  for (const z of exp.panoramas) if (z.photo_id !== null) used.add(z.photo_id);
  return exp.photos.filter((p) => isLive(p) && !used.has(p.id));
}

/** Best looking first, as the photo check of 119 ranked them: quality (5 best), then an on-stage photo before an off-stage one, then the
 *  older id. */
export function rankLive(photos: L6Photo[]): L6Photo[] {
  return photos.filter(isLive).sort((a, b) => (b.quality ?? 0) - (a.quality ?? 0) || Number(b.stage) - Number(a.stage) || a.id - b.id);
}

/** The window of a person's card, or of a group photo in `parts` cards: the width in pixels of ONE card of the widest window (the rule of
 *  card-geometry.mjs: 5.5:8.5 a person, parts times 5.5:8.5 a group). */
export function cardWidth(kind: 'idol' | 'group', w: number, h: number, parts = 1): number {
  const n = kind === 'group' ? parts : 1;
  const cw = Math.floor(Math.min(w, (h * n * 5.5) / 8.5));
  return Math.floor(cw / n);
}
export const FLOOR_PX = 280;
export const WINDOW_PX = 300;
export const FULL_ART_PX = 640;

export type SizeVerdict = 'ok' | 'floor' | 'small';
/** A card window at least 300 px wide passes; 280 to 299 passes at the floor (look 3 at best); under 280 is out. */
export function sizeVerdict(px: number): SizeVerdict {
  return px >= WINDOW_PX ? 'ok' : px >= FLOOR_PX ? 'floor' : 'small';
}

/** Step 1 (B2.1): the plan of the live photos of a subject on the editions it is missing. An idol without cards has the six editions to fill
 *  (a person has one card per edition); the rule is planSubject of 119 unchanged. */
export function planExisting(kind: 'idol' | 'group', pool: L6Photo[], editions: Rarity[]): { assign: Partial<Record<Rarity, number>>; dropped: Rarity[]; conflicts: string[] } {
  const ranked = rankLive(pool);
  const plan: PlanPhoto[] = ranked.map((p) => {
    const parts = kind === 'group' ? (p.parts ?? 2) : 1;
    return { id: p.id, parts, fullOk: cardWidth(kind, p.source_width, p.source_height, parts) >= FULL_ART_PX, stage: p.stage };
  });
  // a group edition has as many cards as its photo has parts: the editions to fill take the parts of the photos available
  const eds = editions.map((r) => ({ rarity: r, cards: kind === 'idol' ? 1 : (plan[0]?.parts ?? 2) }));
  const r = planSubject(eds, plan, {});
  return { assign: r.assign, dropped: r.dropped, conflicts: r.conflicts };
}

/* ---------- step 2 (B2.2): a pending photo ---------- */

export interface PendingVerdict { id: number; entity: string; verdict: 'auto' | 'review' | 'fail'; reasons: string[]; doubts: string[] }
export interface PendingFacts {
  photo: L6Photo;
  /** Commons today: the file exists, its licence is free with a named author, no deletion request, an image file, the licence review is closed. */
  commons: { found: boolean; licenceOk: boolean; authorNamed: boolean; deletion: string | null; imageFile: boolean; reviewOpen: boolean; sha1: string | null } | null;
  /** The age rule on the photo date: true pass, false fail, null not decidable (no qid, no birth date). Nothing else about the person comes in. */
  agePass: boolean | null;
  /** Another photo (any status, any subject) with the same page or sha1. */
  duplicateOf: number | null;
  /** A live photo of the subject taken the same day, or at the same named event the same day. */
  sameDayAs: number | null;
  /** The verdict of the eyes of November (REFILL), when the photo was looked at: a refusal for the composition stands. */
  novemberEyes: string | null;
}

/** The lot 6 note says a person in the frame is not identified, or the number of people is not stated: the rule of 119 never accepts it. */
export const UNIDENTIFIED = /not identified|people in the frame is not stated/i;

export function checkPending(f: PendingFacts): PendingVerdict {
  const reasons: string[] = [];
  const doubts: string[] = [];
  const p = f.photo;
  const note = p.review_note ?? '';
  if (/a person in the frame is not identified/i.test(note)) reasons.push('its lot 6 note says a person in the frame is not identified');
  if (f.novemberEyes && /^REPLACE/.test(f.novemberEyes)) {
    // the composition verdict of November stands, except a refusal that was only the open licence review (checked again below)
    if (!/licence review is still open/i.test(f.novemberEyes) && !/not identified/i.test(f.novemberEyes)) reasons.push(`refused by the eyes of November: ${f.novemberEyes.replace(/^REPLACE:?\s*/, '')}`);
  }
  if (!f.commons || !f.commons.found) reasons.push('the file is not on Commons');
  else {
    if (!f.commons.licenceOk) reasons.push('licence not free today');
    if (!f.commons.authorNamed) reasons.push('no author named');
    if (f.commons.deletion) reasons.push(`on Commons: ${f.commons.deletion}`);
    if (!f.commons.imageFile) reasons.push('not an image file');
    if (f.commons.reviewOpen) reasons.push('the licence review is still open on Commons');
    if (f.commons.sha1 && p.sha1 && f.commons.sha1 !== p.sha1) doubts.push('the Commons file changed since it was stored (sha1 differs)');
  }
  if (f.agePass === false) reasons.push('age rule: fails on the photo date');
  else if (f.agePass === null) reasons.push('age rule: cannot be decided');
  if (f.duplicateOf !== null) reasons.push(`the same photo (page or sha1) is photo ${f.duplicateOf}`);
  if (f.sameDayAs !== null) reasons.push(`sameday: the same day as live photo ${f.sameDayAs}`);
  const sv = sizeVerdict(cardWidth('idol', p.source_width, p.source_height));
  if (sv === 'small') reasons.push(`card window under ${FLOOR_PX} px`);
  else if (sv === 'floor') doubts.push(`card window ${cardWidth('idol', p.source_width, p.source_height)} px, at the ${FLOOR_PX} px floor`);
  if (!p.event_date) reasons.push('no day date');
  const verdict = reasons.length ? 'fail' : doubts.length ? 'review' : 'auto';
  return { id: p.id, entity: p.entity_id, verdict, reasons, doubts };
}

/* ---------- step 3 (B2.3): a harvested file ---------- */

export const KDH = /k-?pop[ _]+demon[ _]+hunters|demon[ _]+hunters|huntr\/?x|saja[ _]+boys/i;
export const LOGO = /\blogo\b|wordmark|watermark|\bposter\b|album[ _]cover|cover[ _]art|\bbanner\b|\bsvg\b|fan ?art|\bmerch/i;
export const POSED = /photo ?call|press (conference|meet|event)|fan ?sign|red carpet|premiere|fashion ?week|portrait|interview|photoshoot|photo shoot|pictorial|\bevent\b|launching|showcase/i;
export const STAGEY = /concert|\bstage\b|perform|\btour\b|festival|music bank|inkigayo|music core|show!|awards?|mama\b|kcon|fancon|encore|live\b/i;
export const CROWD = /\band\b|\bwith\b|&|\bfeat|\bduo\b|\btrio\b|\bcrowd\b|audience|fans\b|\bmembers\b|\bgroup\b/i;

export interface HarvestFile {
  title: string; page: string; url: string; thumb: string | null; w: number; h: number; sha1: string; mime: string | null;
  desc: string; cats: string[]; via: string; author: string | null; author_url: string | null; licence: string | null; licence_url: string | null;
  share_alike: boolean; date: string | null; still: boolean; deletion: string | null; reviewOpen: boolean; personality: boolean; disagree?: boolean;
}

export interface Facts {
  /** Photos already in the game, any status (page, sha1). */
  knownPages: Set<string>; knownSha1: Set<string>;
  /** Live photos of the subject: day and event name. */
  liveDays: Array<{ day: string; event: string | null }>;
  /** Pages the lots 3 and 6 left out for the minors rule, and the November eyes' REPLACE verdicts (page set). */
  leftOut: Set<string>; refused: Set<string>;
  /** CARDS-LADDER-6 identity check (2026-12-11): the names of the subject (Wikidata labels and aliases, the Hangul name, the card name) and of the
   *  other people of its group. Absent: no identity check (a group, or the tests of the older rules). */
  names?: string[]; others?: string[];
}

/** Who a file names: the subject, other people of its group, both, or nobody. */
export type Identity = 'named' | 'named-with-others' | 'others' | 'none';

const norm = (s: string): string => ` ${s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
/** True when the text holds the name as a whole word. A name of fewer than 3 Latin letters (K, EJ, Jo) must also match in its own case. */
export function namesIn(text: string, name: string): boolean {
  const n = norm(name);
  if (n.trim().length === 0) return false;
  if (!norm(text).includes(n)) return false;
  if (/^[A-Za-z]{1,2}$/.test(name.trim())) return new RegExp(`(^|[^\\p{L}\\p{N}])${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u').test(text);
  return true;
}

/** The identity of a file for a subject, read from its title, description and categories only. A name the subject shares with another person of the
 *  group counts for the subject (the subject's own names are tried first). */
export function identityOf(f: { title: string; desc: string; cats: string[] }, names: string[], others: string[]): Identity {
  const text = `${f.title} ${f.desc} ${f.cats.join(' ')}`;
  const own = names.some((n) => namesIn(text, n));
  const ownSet = new Set(names.map((n) => norm(n)));
  const other = others.filter((n) => !ownSet.has(norm(n))).some((n) => namesIn(text, n));
  return own ? (other ? 'named-with-others' : 'named') : other ? 'others' : 'none';
}

export interface Screen { ok: boolean; reasons: string[]; doubts: string[]; floor: boolean; posed: boolean; stagey: boolean; crowdy: boolean; score: number }

/** The automatic checks of REFILL, applied to one file of one subject. The age rule is NOT here: it is run last, per subject, on the files
 *  that pass these (no photo is downloaded before its subject passes the age rule on its date). */
export function screenFile(kind: 'idol' | 'group', f: HarvestFile, facts: Facts, parts = 2): Screen {
  const reasons: string[] = [];
  const text = `${f.title} ${f.desc} ${f.cats.join(' ')}`;
  if (!licenceOk(f.licence)) reasons.push(`licence not allowed (${f.licence ?? 'none'})`);
  if (!f.author) reasons.push('no author named');
  if (f.deletion) reasons.push(`on Commons: ${f.deletion}`);
  if (f.reviewOpen) reasons.push('the licence review is still open on Commons');
  if (!/^image\/(jpeg|png|webp)$/.test(f.mime ?? '')) reasons.push(`file type ${f.mime ?? 'unknown'}`);
  if (f.disagree) reasons.push('the file date and the date in the title disagree');
  else if (!f.date) reasons.push('no day date');
  const doubts: string[] = [];
  if (f.personality) doubts.push('Commons shows a personality rights warning');
  if (f.still) doubts.push('a video still: the age rule is read 90 days before the upload date');
  if (KDH.test(text)) reasons.push('KPop Demon Hunters');
  if (LOGO.test(f.title) || /^Category:.*\blogos?\b/im.test(f.cats.join('\n'))) reasons.push('logo, poster or cover');
  if (facts.knownPages.has(f.page) || facts.knownSha1.has(f.sha1)) reasons.push('already in the game');
  if (kind === 'idol' && facts.names) {
    const id = identityOf(f, facts.names, facts.others ?? []);
    if (id === 'others') reasons.push('not the subject: the file names another person of the group');
    else if (id === 'none') reasons.push('the subject is not named in the title, description or categories');
    else if (id === 'named-with-others') doubts.push('the file names other people as well: the window must show one person');
  }
  if (facts.leftOut.has(f.page)) reasons.push('left out by lot 3 or lot 6 (minors rule)');
  if (facts.refused.has(f.page)) reasons.push('refused by the eyes of November');
  if (f.date && facts.liveDays.some((l) => l.day === f.date)) reasons.push(`the same day as a live photo of the subject (${f.date})`);
  const cw = cardWidth(kind, f.w, f.h, kind === 'group' ? parts : 1);
  const sv = sizeVerdict(cw);
  if (sv === 'small') reasons.push(`too small (a card ${cw} px wide)`);
  if (sv === 'floor') doubts.push(`a card ${cw} px wide, at the ${FLOOR_PX} px floor (look 3 at best)`);
  const posed = POSED.test(text), stagey = STAGEY.test(text), crowdy = CROWD.test(f.title) && kind === 'idol';
  const score = Math.min(cw, 1500) / 1500 + (posed ? 1 : 0) + (stagey ? 0.6 : 0) - (crowdy ? 1 : 0) - (f.still ? 0.5 : 0) - (sv === 'floor' ? 0.5 : 0);
  return { ok: reasons.length === 0, reasons, doubts, floor: sv === 'floor', posed, stagey, crowdy, score };
}

/** The files to look at for one subject: the best scores, never two on the same day, never two from the same event name, as many as
 *  `want`. */
export function pickToView<T extends { date: string | null; title: string; score: number }>(rows: T[], want: number): T[] {
  const out: T[] = [];
  const days = new Set<string>();
  for (const r of [...rows].sort((a, b) => b.score - a.score || (b.date ?? '').localeCompare(a.date ?? ''))) {
    if (out.length >= want) break;
    if (r.date && days.has(r.date)) continue;
    if (r.date) days.add(r.date);
    out.push(r);
  }
  return out;
}

/** How many files to look at for a subject missing `n` editions: REFILL's eyes refused about two files in three. */
export const wantToView = (n: number): number => Math.min(2 * n + 2, 14);

/** The key of a candidate in the verdict file: the first twelve hexadecimal digits of its Commons sha1. */
export const keyOf = (sha1: string): string => `n-${sha1.slice(0, 12)}`;

/* ---------- the raw Commons answer to a HarvestFile ---------- */

export interface RawFile {
  title: string; page: string; url: string; thumb: string | null; tw: number; th: number; w: number; h: number; sha1: string; mime: string | null;
  artist: string | null; licence: string | null; licenceUrl: string | null; dateOriginal: string | null; desc: string; cats: string[]; tpls: string[]; via: string;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const pad = (n: number): string => String(n).padStart(2, '0');
function validDay(y: number, m: number, d: number): string | null {
  if (y < 2005 || y > 2030 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** The day a title or a description names: 2024-05-03, 20240503, 03.05.2024, 3 May 2024, May 3, 2024, 03052024, or a 240503 prefix (yymmdd).
 *  A text that names two different days gives none. */
export function textDay(text: string): string | null {
  const found = new Set<string>();
  const t = text.replace(/_/g, ' ');
  for (const m of t.matchAll(/(?<!\d)(20\d{2})[-./ ]?(\d{2})[-./ ]?(\d{2})(?!\d)/g)) { const d = validDay(+m[1]!, +m[2]!, +m[3]!); if (d) found.add(d); }
  for (const m of t.matchAll(/(?<!\d)(\d{1,2})[-./ ](\d{1,2})[-./ ](20\d{2})(?!\d)/g)) { const d = validDay(+m[3]!, +m[2]!, +m[1]!); if (d) found.add(d); }
  for (const m of t.matchAll(/(?<!\d)(\d{2})(\d{2})(20\d{2})(?!\d)/g)) { const d = validDay(+m[3]!, +m[2]!, +m[1]!); if (d) found.add(d); }
  for (const m of t.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s*,?\s+(20\d{2})\b/gi)) { const d = validDay(+m[3]!, MONTHS.indexOf(m[2]!.toLowerCase()) + 1, +m[1]!); if (d) found.add(d); }
  for (const m of t.matchAll(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?\s*,?\s+(20\d{2})\b/gi)) { const d = validDay(+m[3]!, MONTHS.indexOf(m[1]!.toLowerCase()) + 1, +m[2]!); if (d) found.add(d); }
  const six = /^\s*(?:File:)?(\d{2})(\d{2})(\d{2})(?!\d)/.exec(t);
  if (six) { const d = validDay(2000 + +six[1]!, +six[2]!, +six[3]!); if (d) found.add(d); }
  return found.size === 1 ? [...found][0]! : null;
}

/** The day of a file as REFILL read it: the file's own date and the date the title names must agree when both are days; one is enough. A
 *  description's day is used when neither says. */
export function fileDay(raw: Pick<RawFile, 'title' | 'dateOriginal' | 'desc'>): { date: string | null; disagree: boolean } {
  const f = dayOf(raw.dateOriginal);
  const fileD = f && f.precision === 'day' ? f.date : null;
  const titleD = textDay(raw.title.replace(/^File:/, ''));
  if (fileD && titleD && fileD !== titleD) return { date: null, disagree: true };
  return { date: fileD ?? titleD ?? textDay(raw.desc), disagree: false };
}

export function toHarvestFile(raw: RawFile): HarvestFile & { disagree: boolean } {
  const a = artistOf(raw.artist);
  const d = fileDay(raw);
  const text = `${raw.title} ${raw.desc} ${raw.cats.join(' ')}`;
  return {
    title: raw.title, page: raw.page, url: raw.url, thumb: raw.thumb, w: raw.w, h: raw.h, sha1: raw.sha1, mime: raw.mime, desc: raw.desc, cats: raw.cats, via: raw.via,
    author: a.name, author_url: a.url, licence: raw.licence, licence_url: raw.licenceUrl, share_alike: !!raw.licence && shareAlike(raw.licence), date: d.date,
    still: /\bscreenshot\b|\bstill\b|\byoutube\b|\bvideo\b|\bwebm\b/i.test(text), deletion: deletionFlag(raw.cats, raw.tpls), reviewOpen: reviewOpenOf(raw.cats),
    personality: raw.tpls.some((t) => /^Template:Personality[ _]rights/i.test(t)), disagree: d.disagree,
  };
}
