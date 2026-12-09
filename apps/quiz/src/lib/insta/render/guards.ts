// Lot INSTA-1, lane B: what a render payload may never carry.
//  - Birth: no key that names a birth date, a birth year, an age or "born", at any depth (decision 2 and 4 of the lot; the owner's rule of 7 December).
//  - The answer of the day: no key that names it (Kpopdle).
//  - A URL for a picture: only a data URI built after the rights gate, never a link.
// The renderer calls assertCleanPayload() before it draws anything.
import type { DleInput, SlotInput } from './types';

export class RenderRefused extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'RenderRefused';
    this.code = code;
  }
}

const EXACT_FORBIDDEN = new Set(['age', 'ages', 'birthyear', 'birthdate', 'birthday', 'born', 'dob', 'dateofbirth', 'yob', 'yearsold', 'answerofday', 'todayanswer', 'todaysidol', 'solution']);

const norm = (k: string): string => k.toLowerCase().replace(/[^a-z]/g, '');

export function forbiddenKey(key: string): boolean {
  const n = norm(key);
  if (EXACT_FORBIDDEN.has(n)) return true;
  return /^(birth|born)/.test(n) || /(birthdate|birthyear|dateofbirth|birthday)/.test(n);
}

/** Walks the payload; throws RenderRefused('forbidden_field') on the first refused key. */
export function assertCleanPayload(value: unknown, path = ''): void {
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertCleanPayload(v, `${path}[${i}]`));
    return;
  }
  for (const [k, v] of Object.entries(value)) {
    if (forbiddenKey(k)) throw new RenderRefused('forbidden_field', `payload field ${path}${k} is not allowed in a render`);
    assertCleanPayload(v, `${path}${k}.`);
  }
}

const URL_LIKE = /^(https?:|\/\/|\/|file:|ftp:)/i;

/** A picture is a data URI (built after the rights gate). Never a link, never a path. */
export function assertDataUri(uri: string, what: string): void {
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(uri) || URL_LIKE.test(uri)) {
    throw new RenderRefused('render_input_url', `${what} must be a data URI from the rights gate, not a link`);
  }
}

export function assertSlot(slot: SlotInput): void {
  if (slot.mode === 'photo') {
    assertDataUri(slot.photo.dataUri, 'photo');
    if (!slot.photo.credit || slot.photo.credit.trim() === '') throw new RenderRefused('credit_missing', 'a photo in a slot needs its credit line');
  }
}

/** Kpopdle: never on a day the idol is under 18 or of unknown age; nothing but the five allowed hints. */
export function assertDle(input: DleInput): void {
  if (input.idolIsMinor !== false) throw new RenderRefused('dle_minor_day', 'no Kpopdle post when the idol of the day is under 18 or the age is unknown');
  const allowed = new Set(['generation', 'debutYear', 'agency', 'position', 'groupSize']);
  for (const k of Object.keys(input.hints)) if (!allowed.has(k)) throw new RenderRefused('dle_hint_not_allowed', `hint ${k} is not an allowed Kpopdle hint`);
}

/** The text a card prints must not carry the forbidden marks (em dash, en dash, ellipsis, emoji): English player text, plain punctuation. */
export const FORBIDDEN_TEXT = /[\u2014\u2013\u2026]|\.\.\.|\p{Extended_Pictographic}|\u{FE0F}/u;
export function assertPlainText(text: string, what: string): void {
  if (FORBIDDEN_TEXT.test(text)) throw new RenderRefused('forbidden_text', `${what} carries an em dash, en dash, ellipsis or emoji`);
}
