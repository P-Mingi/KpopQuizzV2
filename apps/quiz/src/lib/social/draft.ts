// SOCIAL-1 S1c: the checks of an imported draft (one JSON file per post, docs/social/README.md "Format des brouillons"). Pure, safe in a
// client component: the import page runs them for the preview (dry run) on the files the owner picked, and the server runs them again,
// on "Confirmer l'import", against the bytes really stored in the bucket. Every refusal is a French sentence, one per problem.
//
// The draft JSON (schema 1), one file per post:
//   idempotency_key   [A-Za-z0-9._:-]{8,200}, the same draft imported twice is one row
//   platform          instagram | reddit | pinterest
//   account           Instagram handle, Reddit sub (without r/), or Pinterest board slug (lib/social/boards.ts)
//   format            instagram: carousel, image, story (reel refused: no video in SOCIAL-1); reddit: text_post, comments, image; pinterest: pin
//   pillar            p1 to p5
//   autopilot_level   0 (by hand) or 1 (one click); Reddit is always 0; 2 waits for SOCIAL-4
//   scheduled_at      ISO 8601 with its offset, in the next 90 days
//   caption           the caption or the body, at most 2200 characters (Pinterest: 500), at most 5 hashtags
//   title             Reddit text_post and image, Pinterest pin (at most 100): required; else optional, at most 300
//   media             [{ "file": "name.jpg", "alt": "what the picture shows" }], the files next to the JSON (or in the same zip)
//   link_url          optional (required for a Pin): https://kpopquiz.org/... (or bunnyverse.org, not for a Pin) with
//                     utm_source = the platform, utm_medium = social, utm_campaign = [a-z0-9_-] (a Pin: the board), utm_content optional
//   rule_reminder     optional, the sub's rule to keep in mind (Reddit kit), at most 300
//   guardian_verdict  { "verdict": "PASS", "at": "...", "notes": "..." }: anything but PASS is refused
// No em dash (U+2014) and no en dash (U+2013) anywhere in the text.
import { CAPTION_MAX, FORMATS_OF, hasLongDash, PILLARS, PLATFORMS, TITLE_MAX } from './contract';
import { linkablePath, quizSlugOfPath } from './link-target';
import { isBoard } from './boards';

import type { Format, Pillar, Platform } from './contract';
import type { ImageInfo } from './image-size';
import type { GuardianVerdict } from './rows';

export const IMPORT_MAX_BYTES = 25 * 1024 * 1024;
export const IMPORT_MAX_POSTS = 50;
/** One picture travels in one request to the server (a Vercel function takes 4.5 MB at most): 4 MB a file. */
export const FILE_MAX_BYTES = 4_000_000;
export const HASHTAG_MAX = 5;
export const PIN_SIZE = { width: 1000, height: 1500 } as const;
const DAY = 86_400_000;

const KEY = /^[A-Za-z0-9._:-]{8,200}$/;
const FILE = /^[A-Za-z0-9._-]{1,100}\.(jpe?g|png)$/i;
const IG_HANDLE = /^[A-Za-z0-9._]{1,30}$/;
const SUB = /^[A-Za-z0-9_]{2,21}$/;
const UTM_VALUE = /^[a-z0-9_-]{1,60}$/;
const LINK_HOSTS = ['kpopquiz.org', 'bunnyverse.org'];

export interface DraftMedia { readonly file: string; readonly alt: string }

/** What is known of a file of the import: its size and, when it is a JPEG or a PNG, its type and size in pixels. */
export interface MediaFact { readonly bytes: number; readonly info: ImageInfo | null }

export interface CheckedPost {
  readonly idempotency_key: string;
  readonly platform: Platform;
  readonly account: string;
  readonly format: Format;
  readonly pillar: Pillar;
  readonly autopilot_level: number;
  readonly scheduled_at: string;
  readonly caption: string;
  readonly title: string | null;
  readonly media: readonly DraftMedia[];
  readonly link_url: string | null;
  readonly guardian_verdict: GuardianVerdict;
}

export interface CheckedDraft {
  /** The file the draft came from. */
  readonly source: string;
  readonly key: string | null;
  readonly reasons: readonly string[];
  /** Null when a reason refuses it. */
  readonly post: CheckedPost | null;
}

/** The path of a draft's picture in the bucket social-media: chosen by the server, never by the browser. */
export const mediaPath = (key: string, index: number, file: string): string => `${key}/${index + 1}.${/\.png$/i.test(file) ? 'png' : 'jpg'}`;

/** The type a file name announces (its extension); the stored bytes must agree. */
export const mimeOfName = (file: string): ImageInfo['mime'] => (/\.png$/i.test(file) ? 'image/png' : 'image/jpeg');

export const FILE_NAME = FILE;

export const hashtagCount = (s: string): number => (s.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === 'string' ? v.replace(/\r\n/g, '\n') : null);

/** The link of a post, or the reason it is refused. */
export function checkLink(platform: Platform, account: string, raw: unknown): { url: string | null; reason: string | null } {
  if (raw === undefined || raw === null || raw === '') return platform === 'pinterest' ? { url: null, reason: 'Un Pin doit avoir un lien (link_url).' } : { url: null, reason: null };
  if (typeof raw !== 'string') return { url: null, reason: 'link_url doit être un texte.' };
  let u: URL;
  try { u = new URL(raw); } catch { return { url: null, reason: 'link_url n\'est pas une adresse valide.' }; }
  const hosts = platform === 'pinterest' ? ['kpopquiz.org'] : LINK_HOSTS;
  if (u.protocol !== 'https:' || !hosts.includes(u.hostname) || u.username || u.password || u.port || u.hash) {
    return { url: null, reason: `link_url doit pointer vers https://${hosts.join(' ou https://')} (sans www, sans #).` };
  }
  if (u.pathname.length > 1 && u.pathname.endsWith('/')) return { url: null, reason: 'link_url ne doit pas finir par une barre oblique.' };
  if (platform === 'pinterest' && !quizSlugOfPath(u.pathname)) return { url: null, reason: 'link_url : un Pin pointe vers une page de quiz, https://kpopquiz.org/q/<slug>.' };
  if (!linkablePath(u.pathname)) return { url: null, reason: `link_url : ${u.pathname} n'est pas une page publique indexable (admin, compte, API ou page en noindex).` };
  const p = u.searchParams;
  const keys = [...p.keys()];
  if (keys.some((k) => !['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].includes(k)) || new Set(keys).size !== keys.length) {
    return { url: null, reason: 'link_url : seuls utm_source, utm_medium, utm_campaign et utm_content sont admis, une fois chacun.' };
  }
  if (p.get('utm_source') !== platform) return { url: null, reason: `link_url : utm_source doit valoir ${platform}.` };
  if (p.get('utm_medium') !== 'social') return { url: null, reason: 'link_url : utm_medium doit valoir social.' };
  const campaign = p.get('utm_campaign') ?? '';
  if (!UTM_VALUE.test(campaign)) return { url: null, reason: 'link_url : utm_campaign manque ou contient autre chose que a-z, 0-9, _ et -.' };
  if (platform === 'pinterest' && campaign !== account) return { url: null, reason: 'link_url : pour un Pin, utm_campaign est le nom du tableau.' };
  if (p.has('utm_content') && !UTM_VALUE.test(p.get('utm_content') ?? '')) return { url: null, reason: 'link_url : utm_content contient autre chose que a-z, 0-9, _ et -.' };
  return { url: u.toString(), reason: null };
}

function mediaCount(platform: Platform, format: Format, level: number): [number, number] {
  if (platform === 'instagram') return format === 'carousel' ? [2, level === 0 ? 20 : 10] : [1, 1];
  if (platform === 'pinterest') return [1, 1];
  return format === 'image' ? [1, 1] : [0, 0];
}

/** The size and type rules of one picture, per platform and format. */
function checkPicture(platform: Platform, format: Format, file: string, fact: MediaFact | undefined): string[] {
  if (!fact) return [`${file} : fichier absent de l'import.`];
  const out: string[] = [];
  if (fact.bytes > FILE_MAX_BYTES) out.push(`${file} : trop lourd (4 Mo au plus par image).`);
  const info = fact.info;
  if (!info) return [...out, `${file} : ni JPEG ni PNG lisible.`];
  if (platform === 'instagram') {
    if (info.mime !== 'image/jpeg') out.push(`${file} : Instagram demande du JPEG.`);
    const r = info.width / info.height;
    if (info.width < 320 || info.width > 1440) out.push(`${file} : largeur ${info.width} px, Instagram veut 320 à 1440 px.`);
    if (format === 'story' ? r < 0.5 || r > 0.6 : r < 0.8 || r > 1.91) out.push(`${file} : format ${info.width}x${info.height} hors des proportions ${format === 'story' ? 'de Story (9:16)' : 'du feed (4:5 à 1.91:1)'}.`);
  }
  if (platform === 'pinterest' && (info.width !== PIN_SIZE.width || info.height !== PIN_SIZE.height)) {
    out.push(`${file} : ${info.width}x${info.height}, un Pin fait ${PIN_SIZE.width}x${PIN_SIZE.height}.`);
  }
  return out;
}

/** Checks one draft. `facts` answers for the files of the import by name; `now` is the clock (the server's on commit). */
export function checkDraft(raw: unknown, source: string, facts: (file: string) => MediaFact | undefined, now: Date): CheckedDraft {
  const reasons: string[] = [];
  if (!isObj(raw)) return { source, key: null, reasons: ['Ce fichier n\'est pas un objet JSON.'], post: null };
  const key = typeof raw.idempotency_key === 'string' && KEY.test(raw.idempotency_key) ? raw.idempotency_key : null;
  if (!key) reasons.push('idempotency_key manque ou ne suit pas [A-Za-z0-9._:-], 8 à 200 caractères.');

  const gv = raw.guardian_verdict;
  if (!isObj(gv) || gv.verdict !== 'PASS') {
    const notes = isObj(gv) && typeof gv.notes === 'string' ? ` (${gv.notes.slice(0, 200)})` : '';
    reasons.push(`Pas de PASS du gardien${notes} : refusé.`);
  }

  const platform = PLATFORMS.find((p) => p === raw.platform) ?? null;
  if (!platform) reasons.push('platform doit valoir instagram, reddit ou pinterest.');
  const format = platform ? (FORMATS_OF[platform].find((f) => f === raw.format) ?? null) : null;
  if (raw.format === 'reel') reasons.push('Reel : pas de vidéo dans l\'import de SOCIAL-1.');
  else if (platform && !format) reasons.push(`format invalide pour ${platform} (${FORMATS_OF[platform].filter((f) => f !== 'reel').join(', ')}).`);
  const pillar = PILLARS.find((p) => p === raw.pillar) ?? null;
  if (!pillar) reasons.push('pillar doit valoir p1 à p5.');

  const account = typeof raw.account === 'string' ? raw.account.trim().replace(/^r\//, '') : '';
  if (platform === 'instagram' && !IG_HANDLE.test(account)) reasons.push('account : identifiant Instagram invalide.');
  if (platform === 'reddit' && !SUB.test(account)) reasons.push('account : nom de sub Reddit invalide (sans r/).');
  if (platform === 'pinterest' && !isBoard(account)) reasons.push('account : ce tableau Pinterest n\'a pas de flux (liste fermée de lib/social/boards.ts).');

  const level = raw.autopilot_level === undefined ? (platform === 'reddit' ? 0 : 1) : raw.autopilot_level;
  if (level !== 0 && level !== 1) reasons.push(level === 2 ? 'Niveau 2 (autopilote) pas encore ouvert (SOCIAL-4).' : 'autopilot_level doit valoir 0 ou 1.');
  if (platform === 'reddit' && level !== 0) reasons.push('Reddit se poste toujours à la main : autopilot_level 0.');

  const at = typeof raw.scheduled_at === 'string' && /(Z|[+-]\d{2}:\d{2})$/.test(raw.scheduled_at) ? new Date(raw.scheduled_at) : null;
  if (!at || Number.isNaN(at.getTime())) reasons.push('scheduled_at doit être une date ISO avec son fuseau (Z ou +01:00).');
  else if (at.getTime() < now.getTime()) reasons.push('scheduled_at est déjà passé.');
  else if (at.getTime() > now.getTime() + 90 * DAY) reasons.push('scheduled_at est à plus de 90 jours.');

  const caption = text(raw.caption) ?? '';
  if (raw.caption !== undefined && text(raw.caption) === null) reasons.push('caption doit être un texte.');
  const capMax = platform === 'pinterest' ? 500 : CAPTION_MAX;
  if (caption.length > capMax) reasons.push(`caption : ${caption.length} caractères, ${capMax} au plus.`);
  if (hashtagCount(caption) > HASHTAG_MAX) reasons.push(`caption : ${hashtagCount(caption)} hashtags, ${HASHTAG_MAX} au plus.`);
  if (platform !== 'reddit' && caption.trim() === '') reasons.push('caption vide.');

  const title = text(raw.title)?.trim() || null;
  const needsTitle = platform === 'pinterest' || (platform === 'reddit' && (format === 'text_post' || format === 'image'));
  if (needsTitle && !title) reasons.push('title manque.');
  const titleMax = platform === 'pinterest' ? 100 : TITLE_MAX;
  if (title && title.length > titleMax) reasons.push(`title : ${title.length} caractères, ${titleMax} au plus.`);
  if (platform === 'reddit' && format === 'text_post' && caption.trim() === '' && !title) reasons.push('Post Reddit vide.');

  const rule = text(raw.rule_reminder)?.trim() || null;
  if (rule && rule.length > 300) reasons.push('rule_reminder : 300 caractères au plus.');
  const notes = isObj(gv) && typeof gv.notes === 'string' ? gv.notes : null;

  const media: DraftMedia[] = [];
  if (raw.media !== undefined && !Array.isArray(raw.media)) reasons.push('media doit être une liste.');
  for (const [i, m] of (Array.isArray(raw.media) ? raw.media : []).entries()) {
    const file = isObj(m) && typeof m.file === 'string' ? m.file : '';
    const alt = isObj(m) && typeof m.alt === 'string' ? m.alt.trim() : '';
    if (!FILE.test(file)) { reasons.push(`media ${i + 1} : nom de fichier invalide (lettres, chiffres, . _ -, en .jpg, .jpeg ou .png).`); continue; }
    if (alt.length === 0 || alt.length > 500) reasons.push(`media ${i + 1} : alt manque ou dépasse 500 caractères.`);
    if (hasLongDash(alt)) reasons.push(`media ${i + 1} : tiret long ou moyen dans l'alt.`);
    if (media.some((x) => x.file === file)) reasons.push(`media ${i + 1} : ${file} deux fois.`);
    if (platform && format) reasons.push(...checkPicture(platform, format, file, facts(file)));
    media.push({ file, alt });
  }
  if (platform && format) {
    const [min, max] = mediaCount(platform, format, level === 0 ? 0 : 1);
    if (media.length < min || media.length > max) reasons.push(min === max ? `${min} image${min > 1 ? 's' : ''} pour ce format, ${media.length} reçue${media.length > 1 ? 's' : ''}.` : `${min} à ${max} images pour ce format, ${media.length} reçues.`);
  }

  const link = platform ? checkLink(platform, account, raw.link_url) : { url: null, reason: null };
  if (link.reason) reasons.push(link.reason);

  if ([caption, title, rule, notes].some(hasLongDash)) reasons.push('Tiret long (U+2014) ou moyen (U+2013) dans le texte : remplacez-le.');

  if (reasons.length > 0 || !key || !platform || !format || !pillar || !at) return { source, key, reasons, post: null };
  const verdict: GuardianVerdict = {
    verdict: 'PASS',
    ...(isObj(gv) && typeof gv.at === 'string' ? { at: gv.at.slice(0, 40) } : {}),
    ...(notes ? { notes: notes.slice(0, 1000) } : {}),
    ...(rule ? { rule_reminder: rule } : {}),
  };
  return {
    source, key, reasons,
    post: { idempotency_key: key, platform, account, format, pillar, autopilot_level: level as number, scheduled_at: at.toISOString(), caption, title, media, link_url: link.url, guardian_verdict: verdict },
  };
}

/** Checks a whole import: each draft, plus the import's own limits (number of posts, total size, a key twice, a file used twice). */
export function checkImport(drafts: ReadonlyArray<{ source: string; json: unknown }>, facts: (file: string) => MediaFact | undefined, totalBytes: number, now: Date): { checked: CheckedDraft[]; problem: string | null } {
  if (drafts.length === 0) return { checked: [], problem: 'Aucun brouillon JSON dans l\'import.' };
  if (drafts.length > IMPORT_MAX_POSTS) return { checked: [], problem: `Trop de brouillons (${IMPORT_MAX_POSTS} au plus par import).` };
  if (totalBytes > IMPORT_MAX_BYTES) return { checked: [], problem: 'Import trop gros (25 Mo au plus).' };
  const checked = drafts.map((d) => checkDraft(d.json, d.source, facts, now));
  const seenKeys = new Map<string, number>();
  const seenFiles = new Map<string, number>();
  for (const c of checked) {
    if (c.key) seenKeys.set(c.key, (seenKeys.get(c.key) ?? 0) + 1);
    for (const m of c.post?.media ?? []) seenFiles.set(m.file, (seenFiles.get(m.file) ?? 0) + 1);
  }
  return {
    problem: null,
    checked: checked.map((c) => {
      const extra: string[] = [];
      if (c.key && (seenKeys.get(c.key) ?? 0) > 1) extra.push('idempotency_key présente dans deux brouillons de cet import.');
      for (const m of c.post?.media ?? []) if ((seenFiles.get(m.file) ?? 0) > 1) extra.push(`${m.file} sert à deux brouillons.`);
      return extra.length === 0 ? c : { ...c, reasons: [...c.reasons, ...extra], post: null };
    }),
  };
}
