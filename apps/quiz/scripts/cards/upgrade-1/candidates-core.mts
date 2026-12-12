// CARDS-UPGRADE-1 lane F: the pure part of the candidate lists of licensed photos (KATSEYE, BABYMONSTER, ENHYPEN, TWICE, BLACKPINK,
// Stray Kids, ATEEZ, TXT). No file, no network, no clock: the Commons answers and the repository data are passed in.
//
// It reuses the lot 3 and lot 6 rules as they are (photo-checks.ts: licence, author, deletion request, file type, open licence review;
// harvest-checks.ts: the personality rights warning, the 18 rule reading of lot 6's locked flag; rules.ts: the credit line).
//
// The 18 rule, unchanged, without any birth date: a member is "adult" only when lot 6's data says so (the subject is not locked: adult today
// on two agreeing sources, or no minor in any reading). A candidate photo is kept only when the member was adult on the photo date too, and
// that is proved from the member's own photos the game already holds (a photo that passed the age rule on a date shows the member was 18 or
// older on that date, so any later date is safe; a group photo is not used, it says nothing of a member who joined later). No proof, or a
// date too early, or no readable day: out.
// Nothing here names, derives or stores a birth date.
import { artistOf, cropOf, deletionFlag, dayOf, licenceOk, sameOccasion, sourceChecks, type Candidate, type CommonsInfo } from '../../../src/lib/cards/photo-checks';
import { PERSONALITY_RIGHTS } from '../../../src/lib/cards/harvest-checks';
import { creditLine } from '../../../src/lib/cards/rules';

export const TARGET_GROUPS = ['katseye', 'babymonster', 'enhypen', 'twice', 'blackpink', 'stray-kids', 'ateez', 'txt'] as const;
/** CORTIS and ILLIT stay without photo cards while their members are minors (spec, section F). */
export const NO_PHOTO_GROUPS = ['cortis', 'illit'] as const;
export const MAX_LIVE_PHOTOS = 6;
/** The 1x width of the 640 px window Full Art asks for: a smaller window gives a blurry card. */
export const MIN_WINDOW = 320;

export type AdultStatus = 'adult' | 'excluded by the age rule';

// ---- the repository data, as far as this lane reads it ----

export interface SubjectRow { slug: string; name: string; kind: 'idol' | 'group'; qid: string | null; group: string | null }
export interface DataPhoto { page: string; sha1: string | null; file?: string | null; status: string; date: string; date_precision?: string; age?: { ok: boolean } }
export interface DataSubject { slug: string; name?: string; kind: 'idol' | 'group'; locked?: boolean; group?: string | null; photos: DataPhoto[] }
export interface RepoData {
  /** lot6/subjects.json */
  subjects: SubjectRow[];
  /** lot6/photos.json, lot 3's photos.json and lot8/photos.json, each as its `subjects` array */
  lot6: DataSubject[]; lot3: DataSubject[]; lot8: DataSubject[];
}

export interface Member {
  slug: string; name: string; group: string; groupName: string; qid: string; adult: boolean;
  /** PRIVATE to the run, never written: the first day a photo of the game proves this member was an adult. */
  proofDay: string | null;
}

export const groupNameOf = (subjects: SubjectRow[], group: string): string => subjects.find((s) => s.kind === 'group' && s.slug === group)?.name ?? group;

const pageKey = (page: string): string => {
  try { return decodeURIComponent(page).replace(/ /g, '_'); } catch { return page.replace(/ /g, '_'); }
};

/** The first day of a stored photo date (month and year precisions start on their first day). */
function dayStart(date: string): string | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(date);
  return m ? `${m[1]}-${m[2]}-${m[3] ?? '01'}` : null;
}

/** The earliest day a photo of the game proves an adult, for a member: the member's own photos that passed the age rule only. A group photo proves
 *  the lineup of its day, not a member who joined later (review R3-7), so it never counts. */
export function adultProofDay(data: RepoData, slug: string): string | null {
  const days: string[] = [];
  for (const file of [data.lot3, data.lot6, data.lot8]) {
    for (const s of file) {
      if (s.slug !== slug) continue;
      for (const p of s.photos) {
        if (p.age?.ok !== true || p.status === 'pending') continue; // a pending photo's verdict is the same rule, but only photos the game holds count
        const d = dayStart(p.date);
        if (d) days.push(d);
      }
    }
  }
  return days.sort()[0] ?? null;
}

export function rosterOf(data: RepoData): Member[] {
  const lockedBy = new Map(data.lot6.map((s) => [s.slug, s.locked === true]));
  return data.subjects
    .filter((s) => s.kind === 'idol' && s.group && (TARGET_GROUPS as readonly string[]).includes(s.group))
    .map((s) => {
      const group = s.group as string;
      // adult only when lot 6 computed the subject as not locked; a subject lot 6 does not know is excluded
      const adult = lockedBy.has(s.slug) && lockedBy.get(s.slug) === false && !!s.qid;
      return {
        slug: s.slug, name: s.name, group, groupName: groupNameOf(data.subjects, group), qid: s.qid ?? '', adult,
        proofDay: adult ? adultProofDay(data, s.slug) : null,
      };
    })
    .sort((a, b) => TARGET_GROUPS.indexOf(a.group as never) - TARGET_GROUPS.indexOf(b.group as never) || a.name.localeCompare(b.name));
}

export interface Held { live: number; pending: number; pages: Set<string>; sha1: Set<string> }
/** What the game already holds for one member, and every page and picture the catalog data uses (any subject): a file is one photo of one subject. */
export function heldOf(data: RepoData, slug: string): Held {
  const h: Held = { live: 0, pending: 0, pages: new Set(), sha1: new Set() };
  const own = new Map<string, boolean>(); // page -> live (a photo of lot 3 comes again in lot 6: one photo counted once)
  for (const file of [data.lot3, data.lot6, data.lot8]) {
    for (const s of file) {
      for (const p of s.photos) {
        if (p.status === 'out') continue;
        h.pages.add(pageKey(p.page));
        if (p.sha1) h.sha1.add(p.sha1);
        if (s.slug === slug) own.set(pageKey(p.page), (own.get(pageKey(p.page)) ?? false) || p.status !== 'pending');
      }
    }
  }
  for (const live of own.values()) { if (live) h.live++; else h.pending++; }
  return h;
}

// ---- dates ----

const MONTHS: Record<string, string> = { january: '01', february: '02', march: '03', april: '04', may: '05', june: '06', july: '07', august: '08', september: '09', october: '10', november: '11', december: '12' };
const MON3 = new Map(Object.entries(MONTHS).map(([k, v]) => [k.slice(0, 3), v]));

export type PhotoDate = { day: string; precision: 'day' | 'month' | 'year' };
/** The date of a file as Commons states it (ISO, "12 June 2025" or "June 12, 2025"); null when no day, month or year can be read. */
export function readDate(text: string | null): PhotoDate | null {
  const iso = dayOf(text);
  if (iso) return { day: iso.precision === 'day' ? iso.date : `${iso.date}-01`, precision: iso.precision };
  if (!text) return null;
  const plain = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const dmy = /\b(\d{1,2})(?:st|nd|rd|th)? ([A-Za-z]{3,9})\.? (\d{4})\b/.exec(plain);
  const mdy = /\b([A-Za-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/.exec(plain);
  const my = /\b([A-Za-z]{3,9})\.? (\d{4})\b/.exec(plain);
  const mm = (w: string): string | undefined => MON3.get(w.toLowerCase().slice(0, 3));
  const ok = (y: string, m: string, d: string): boolean => {
    const t = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    return t.getUTCFullYear() === Number(y) && t.getUTCMonth() === Number(m) - 1 && t.getUTCDate() === Number(d);
  };
  if (dmy && mm(dmy[2]!) && ok(dmy[3]!, mm(dmy[2]!)!, dmy[1]!)) return { day: `${dmy[3]}-${mm(dmy[2]!)}-${dmy[1]!.padStart(2, '0')}`, precision: 'day' };
  if (mdy && mm(mdy[1]!) && ok(mdy[3]!, mm(mdy[1]!)!, mdy[2]!)) return { day: `${mdy[3]}-${mm(mdy[1]!)}-${mdy[2]!.padStart(2, '0')}`, precision: 'day' };
  if ((dmy && mm(dmy[2]!)) || (mdy && mm(mdy[1]!))) return null; // a day that does not exist
  if (my && mm(my[1]!)) return { day: `${my[2]}-${mm(my[1]!)}-01`, precision: 'month' };
  const y = /^\s*(\d{4})\s*$/.exec(plain);
  return y ? { day: `${y[1]}-01-01`, precision: 'year' } : null;
}

// ---- one file ----

export type Verdict = 'candidate' | 'candidate_review' | 'out';
export interface Row {
  member: string; member_name: string; group: string;
  file: string; page: string; url: string | null; width: number; height: number; sha1: string | null;
  author: string; author_url: string | null; licence: string; licence_url: string; share_alike: boolean;
  credit_line: string;
  date: string | null; date_precision: 'day' | 'month' | 'year' | null;
  window_width: number; small_2x: boolean;
  verdict: Verdict;
  /** why it is out (every reason) */
  reasons: string[];
  /** why the owner must look before approving (candidates only) */
  look: string[];
  in_catalog: boolean;
  /** 1 = the largest candidate of the member; only candidates have a rank */
  rank: number | null;
  fits_free_slots: boolean | null;
}

export interface ClassifyCtx {
  member: Member; today: string; held: Held;
  /** title -> how many roster members' categories list it (2 or more: not a solo photo) */
  listedUnder: Map<string, number>;
}

const NOT_A_PHOTO = /(^|[ _(-])(logo|wordmark|signature|album cover|cover art|poster|screenshot|infobox|discography|flag|map|icon)([ _).,-]|$)/i;
const LATER = (a: string, b: string): boolean => a > b;

export function classifyFile(title: string, info: CommonsInfo | undefined, ctx: ClassifyCtx): Row {
  const file = title.replace(/^File:/, '');
  const reasons: string[] = [];
  const review: string[] = [];
  const page = `https://commons.wikimedia.org/wiki/${title.replace(/ /g, '_')}`;
  const p = {
    source: 'commons' as const, file, url: '', width: 0, height: 0, sha1: null as string | null, author: '', author_url: null as string | null,
    licence: '', licence_url: '', share_alike: false, page, date: '', date_precision: 'day' as 'day' | 'month', news_only: false,
  };
  const d = readDate(info?.dateOriginal ?? null);
  p.date = d ? (d.precision === 'day' ? d.day : d.day.slice(0, 7)) : '';
  p.date_precision = d?.precision === 'month' ? 'month' : 'day';
  const c = { source: 'commons', page, file, width: 0, height: 0, date: p.date, event: null, stage: false, focal: { x: 50, y: 30 }, quality: 3 } as Candidate;
  // the lot 3 / lot 6 source checks as they are: file present, author named, licence allowed, no deletion request, jpeg/png/webp, open licence review
  sourceChecks(p, c, info, 'idol', reasons, review);
  if (info?.templates.some((t) => PERSONALITY_RIGHTS.test(t))) review.push('Commons shows a personality rights warning on the file');
  if (NOT_A_PHOTO.test(file)) reasons.push('the title says it is not a photo of a person (logo, cover, poster, screenshot, map...)');

  // the age on the photo date
  if (!ctx.member.adult) reasons.push('excluded by the age rule');
  if (!d) reasons.push('no readable photo date on Commons');
  else if (d.precision === 'year') reasons.push('the photo date is known to the year only');
  else if (d.day > ctx.today) reasons.push('the photo date is after today');
  else if (ctx.member.adult && !ctx.member.proofDay) reasons.push('age on the photo date not proven by the data of the game');
  else if (ctx.member.adult && ctx.member.proofDay && LATER(ctx.member.proofDay, d.day)) reasons.push('age on the photo date not proven (earlier than any photo the game holds)');

  // one solo photo of one subject
  const n = ctx.listedUnder.get(title) ?? 1;
  if (n >= 2) reasons.push(`listed under ${n} members of these groups: not a solo photo`);
  const pk = pageKey(page);
  const inCatalog = ctx.held.pages.has(pk) || (p.sha1 !== null && ctx.held.sha1.has(p.sha1));
  if (inCatalog) reasons.push('already in the catalog data of the game');

  const crop = cropOf('idol', p.width, p.height);
  if (info && !info.missing && info.url && crop.window_width < MIN_WINDOW) reasons.push(`too small for a card (a ${crop.window_width} px window)`);

  const a = artistOf(info?.artist ?? null);
  const row: Row = {
    member: ctx.member.slug, member_name: ctx.member.name, group: ctx.member.group, file, page,
    url: p.url || null, width: p.width, height: p.height, sha1: p.sha1,
    author: p.author || a.name || '', author_url: p.author_url, licence: p.licence, licence_url: p.licence_url, share_alike: p.share_alike,
    credit_line: '', date: d ? (d.precision === 'day' ? d.day : d.day.slice(0, 7)) : null, date_precision: d?.precision ?? null,
    window_width: crop.window_width, small_2x: crop.small_2x === true,
    verdict: reasons.length ? 'out' : review.length ? 'candidate_review' : 'candidate',
    reasons, look: reasons.length ? [] : review, in_catalog: inCatalog, rank: null, fits_free_slots: null,
  };
  if (row.verdict !== 'out') {
    // the people count and the "seems under 18" look need a thumbnail, which this lane may not fetch: every candidate needs the owner's look
    row.look = ['the number of people in the frame and their apparent age need a look (no thumbnail was fetched)', ...review];
  }
  return row;
}

/** Within one member: the same occasion keeps the largest file; the rest are out. Then ranks (largest first) and the free slots. */
export function settleMember(rows: Row[], held: Held): Row[] {
  const area = (r: Row): number => r.width * r.height;
  const live = rows.filter((r) => r.verdict !== 'out').sort((a, b) => area(b) - area(a) || a.file.localeCompare(b.file));
  const kept: Row[] = [];
  for (const r of live) {
    const same = kept.find((k) => k.date && r.date && sameOccasion({ date: k.date, event: null, sha1: k.sha1 }, { date: r.date, event: null, sha1: r.sha1 }));
    if (same) {
      r.verdict = 'out'; r.reasons.push(`same photo occasion as a larger candidate (${same.date})`); r.look = [];
    } else kept.push(r);
  }
  const free = Math.max(0, MAX_LIVE_PHOTOS - held.live - held.pending);
  kept.forEach((r, i) => { r.rank = i + 1; r.fits_free_slots = i < free; });
  return rows;
}

// ---- counts and summary ----

export interface MemberReport {
  slug: string; name: string; status: AdultStatus; commons_category: string | null;
  held_live: number; held_pending: number; free_slots: number;
  files_read: number; candidates: number; candidates_review: number; out: number; within_free_slots: number; new_cards_possible: number;
  out_by_reason: Record<string, number>;
}

export const reasonKey = (r: string): string =>
  r.replace(/\(\d+ px window\)/, '(small window)').replace(/\(\d{4}-\d{2}(-\d{2})?\)/, '(date)').replace(/listed under \d+/, 'listed under several').replace(/\(.*\)$/, '').replace(/^on Commons: .*/, 'on Commons: deletion or missing permission').trim();

export function reportOf(m: Member, category: string | null, rows: Row[], held: Held): MemberReport {
  const cand = rows.filter((r) => r.verdict === 'candidate');
  const rev = rows.filter((r) => r.verdict === 'candidate_review');
  const out = rows.filter((r) => r.verdict === 'out');
  const by: Record<string, number> = {};
  for (const r of out) for (const x of new Set(r.reasons.map(reasonKey))) by[x] = (by[x] ?? 0) + 1;
  const free = Math.max(0, MAX_LIVE_PHOTOS - held.live - held.pending);
  const within = rows.filter((r) => r.fits_free_slots === true).length;
  return {
    slug: m.slug, name: m.name, status: m.adult ? 'adult' : 'excluded by the age rule', commons_category: category,
    held_live: held.live, held_pending: held.pending, free_slots: free,
    files_read: rows.length, candidates: cand.length, candidates_review: rev.length, out: out.length, within_free_slots: within,
    new_cards_possible: Math.min(within, free), out_by_reason: Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1])),
  };
}

/** JSON with no em dash, en dash or ellipsis in the source text: the data is the same once parsed (Commons titles and authors can hold them). */
export const publicJson = (v: unknown): string =>
  `${JSON.stringify(v, null, 1).replace(/[\u2013\u2014\u2026]/g, (c) => (c === '\u2013' ? '\\u2013' : c === '\u2014' ? '\\u2014' : '\\u2026'))}\n`;

export { creditLine, licenceOk, deletionFlag };
