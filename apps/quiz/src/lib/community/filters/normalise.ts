// The normaliser of the community filter (plan 9.2). Views of one text:
//   fold()     a lower-case, accent-free, zero-width-free copy with an offset map back to the
//              original, for the regex checks (contact, links, spam);
//   skeleton(), leet(), despaced(), emojiTokens(), numbersAsDigits(), deobfuscateUrls(): more views for the
//              regex rules, each with the same offset map (see the end of this file);
//   hays()     the word tokens, normalised by lib/verse/banned-match (leetspeak, masking stars,
//              repeated letters, spaced-out letters), each with its offsets in the original,
//              for the list and proximity checks.
// The word rules themselves (`words`, `joinedWords`, `wordMatches`) are banned-match's: reused,
// not copied.

import { composeJamoSegments, isCompatJamo, joinedWords, nfkcKeepJamo, words } from '@/lib/verse/banned-match';

import { foldLookalikes, regionalLetter, skeletonOf, symbolLetter } from './confusables';

// Invisible characters used to cut a word in two: soft hyphen, joiners, bidi marks, word joiners, variation
// selectors (also the supplement), BOM, the Hangul fillers, the braille blank, the tag characters (U+E0000 to
// U+E007F, "ins<tag space>ta") and the musical formatting characters.
const INVISIBLE_SET = '\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFE00-\uFE0F\uFEFF\uFFA0\u{1D173}-\u{1D17A}\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}';
const INVISIBLE_ONE = new RegExp('^[' + INVISIBLE_SET + ']$', 'u');
const INVISIBLE_ALL = new RegExp('[' + INVISIBLE_SET + ']', 'gu');
const TOKEN = new RegExp('[\\p{L}\\p{M}\\p{N}@$!|*' + INVISIBLE_SET + ']+', 'gu');

export interface Folded {
  text: string;
  /** For each char of `text`, the offsets of the original code point it came from. */
  start: number[];
  end: number[];
}

/** NFKC (fullwidth to plain), lower case, accents and combining marks removed (zalgo), invisible characters dropped,
 *  homoglyphs read as the Latin letter they imitate (Cyrillic, Greek, small capitals, enclosed letters), typed-out
 *  Hangul jamo recomposed into syllables. Hangul syllables stay whole. */
export function fold(original: string): Folded {
  const memo = FOLD_MEMO.get(original);
  if (memo) return memo;
  const made = foldNow(original);
  if (original.length <= 25000) {
    if (FOLD_MEMO.size >= 12) FOLD_MEMO.delete(FOLD_MEMO.keys().next().value as string);
    FOLD_MEMO.set(original, made);
  }
  return made;
}
// The stages of the engine each read the same text, and the author's recent texts are read again with each new one: the last twelve are kept
// (a Folded is never changed after it is made).
const FOLD_MEMO = new Map<string, Folded>();

function foldNow(original: string): Folded {
  let text = '';
  const start: number[] = [];
  const end: number[] = [];
  let at = 0;
  for (const cp of original) {
    const s = at;
    at += cp.length;
    if (INVISIBLE_ONE.test(cp)) continue;
    const code = cp.charCodeAt(0);
    // Plain ASCII needs no normal form: lower case is all there is to do (a symbol such as "@" or "$" is read by symbolLetter first).
    const f = symbolLetter(cp.codePointAt(0)!) ?? (code < 128 ? cp.toLowerCase() : isCompatJamo(cp) ? cp : cp.normalize('NFKC').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC'));
    for (let k = 0; k < f.length; k++) {
      text += f[k];
      start.push(s);
      end.push(at);
    }
  }
  return composeFolded(foldWords({ text, start, end }));
}

/** Cyrillic and Greek look-alikes inside words that have a Latin letter (one char for one char: offsets stay valid). */
function foldWords(f: Folded): Folded {
  const t = f.text.replace(/[\p{L}\p{N}]+/gu, (w) => foldLookalikes(w));
  return t === f.text ? f : { text: t, start: f.start, end: f.end };
}

function composeFolded(f: Folded): Folded {
  if (!/[ㄱ-ㆎ]/.test(f.text)) return f;
  let text = '';
  const start: number[] = [];
  const end: number[] = [];
  for (const g of composeJamoSegments(f.text)) {
    text += g.text;
    for (let k = 0; k < g.text.length; k++) {
      start.push(f.start[g.from]!);
      end.push(f.end[g.to - 1]!);
    }
  }
  return { text, start, end };
}

/** Offsets in the original of the folded range [s, e). */
export function spanOf(f: Folded, s: number, e: number): { start: number; end: number } {
  return { start: f.start[s] ?? 0, end: f.end[Math.max(s, e - 1)] ?? f.end[f.end.length - 1] ?? 0 };
}

/** The text as the filters compare it: folded, whitespace collapsed. */
export function foldedPlain(original: string): string {
  return fold(original).text.replace(/\s+/g, ' ').trim();
}

/** A key for "the same normalised text in the last 60 s" (plan 6.3). */
export function duplicateKey(original: string): string {
  return fold(original).text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export interface Tok {
  /** The normalised word (banned-match rules). */
  w: string;
  /** The word as written (zero-width characters removed). */
  raw: string;
  start: number;
  end: number;
}

/** Word tokens with their offsets in the original text. */
export function tokenise(original: string): Tok[] {
  const out: Tok[] = [];
  for (const m of original.matchAll(TOKEN)) {
    const raw = nfkcKeepJamo(m[0].replace(INVISIBLE_ALL, ''));
    const ws = words(raw);
    const start = m.index ?? 0;
    const end = start + m[0].length;
    for (const w of ws) out.push({ w, raw, start, end });
  }
  return out;
}

/** The base words, and the same words with spaced-out letters joined ("f u c k") when that
 *  changes anything. Every hay is an array of tokens with offsets. */
export function hays(original: string): Tok[][] {
  const base = tokenise(original);
  if (!base.length) return [];
  const norms = base.map((t) => t.w);
  const joined = joinedWords(norms);
  if (joined.length === base.length) return [base];
  const out: Tok[] = [];
  let i = 0;
  for (const w of joined) {
    if (i >= base.length) break;
    if (norms[i] === w) {
      out.push(base[i]!);
      i += 1;
      continue;
    }
    const from = i;
    let acc = '';
    while (i < base.length && acc !== w) acc += norms[i++];
    out.push({ w, raw: w, start: base[from]!.start, end: base[i - 1]!.end });
  }
  return [base, out];
}

// ---------------------------------------------------------------------------------------------------------------------
// AUTOMOD-1 piece 2: more views of one text, for the regex rules (contact, links). Every view is a `Folded`: its text is
// what the regex reads, and `start`/`end` still point into the ORIGINAL text, so a hit's span is the author's own words.

const asFolded = (x: string | Folded): Folded => (typeof x === 'string' ? fold(x) : x);

/** Rebuild a view from pieces, each piece a string with the original range it stands for. */
class Builder {
  text = '';
  start: number[] = [];
  end: number[] = [];

  copy(f: Folded, from: number, to: number): void {
    this.text += f.text.slice(from, to);
    for (let i = from; i < to; i++) {
      this.start.push(f.start[i]!);
      this.end.push(f.end[i]!);
    }
  }

  /** `s` stands for the whole range [from, to) of `f`. */
  put(s: string, f: Folded, from: number, to: number): void {
    const a = f.start[from] ?? 0;
    const b = f.end[Math.max(from, to - 1)] ?? a;
    this.text += s;
    for (let i = 0; i < s.length; i++) {
      this.start.push(a);
      this.end.push(b);
    }
  }

  done(): Folded {
    return { text: this.text, start: this.start, end: this.end };
  }
}

/** Replace every match of the global `re`; the replacement keeps the span of what it replaced. */
function rewrite(f: Folded, re: RegExp, fn: (m: RegExpMatchArray) => string): Folded {
  const b = new Builder();
  let last = 0;
  for (const m of f.text.matchAll(re)) {
    const i = m.index ?? 0;
    if (!m[0]) continue;
    b.copy(f, last, i);
    b.put(fn(m), f, i, i + m[0].length);
    last = i + m[0].length;
  }
  if (last === 0 && !b.text) return f;
  b.copy(f, last, f.text.length);
  return b.done();
}

/** The skeleton: every Cyrillic or Greek look-alike read as its Latin letter, whatever the rest of the word is. */
export function skeleton(x: string | Folded): Folded {
  const f = asFolded(x);
  let t = '';
  for (const c of f.text) t += skeletonOf(c);
  return t === f.text ? f : { text: t, start: f.start, end: f.end };
}

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i', '|': 'l' };

/** Leetspeak read as letters, only inside a word that already has a letter ("1nsta", "sn4p"), masking stars dropped, letters
 *  repeated three times or more collapsed ("dddmmm"). A leading "@" stays: it marks a handle, not an "a". */
export function leet(x: string | Folded): Folded {
  const f = asFolded(x);
  const b = new Builder();
  let last = 0;
  for (const m of f.text.matchAll(/[\p{L}\p{N}@$!|*]+/gu)) {
    const i = m.index ?? 0;
    const w = m[0];
    if (!/\p{L}/u.test(w)) continue;
    b.copy(f, last, i);
    last = i + w.length;
    let lo = 0;
    let hi = w.length;
    while (lo < hi && /[!|*]/.test(w[lo]!)) lo++;
    while (hi > lo && /[!|*]/.test(w[hi - 1]!)) hi--;
    b.copy(f, i, i + lo);
    let run = 0;
    let prev = '';
    for (let k = lo; k < hi; k++) {
      const c = w[k]!;
      if (c === '*') continue;
      const o = c === '@' && k === lo ? c : (LEET[c] ?? c);
      run = o === prev ? run + 1 : 1;
      prev = o;
      if (run >= 3) {
        // The third and later copies are dropped, and the second one too: "dddmmm" reads "dm".
        if (run === 3) {
          b.text = b.text.slice(0, -1);
          b.start.pop();
          b.end.pop();
        }
        continue;
      }
      b.put(o, f, i + k, i + k + 1);
    }
    b.copy(f, i + hi, i + w.length);
  }
  b.copy(f, last, f.text.length);
  return b.done();
}

const GAP = /^[ \t.\-_*/|·•]{1,2}$/;

/** Single letters joined into one word ("d m me" -> "dm me", "i.n.s.t.a" -> "insta", "카.톡" -> "카톡"). `min` is the shortest
 *  run joined: 2 for the patterns, 3 for the lists (banned-match's own rule). `digits` lets single digits ride along, so a
 *  leet view of the result still reads "1 n 5 t a". */
export function despaced(x: string | Folded, min = 2, digits = false): Folded {
  const f = asFolded(x);
  const single = digits ? /^[\p{L}\p{N}]$/u : /^\p{L}$/u;
  const toks = [...f.text.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ i: m.index ?? 0, w: m[0] }));
  const b = new Builder();
  let last = 0;
  for (let k = 0; k < toks.length; ) {
    const t = toks[k]!;
    if (t.w.length !== 1 || !single.test(t.w)) { k++; continue; }
    let e = k;
    while (
      e + 1 < toks.length &&
      toks[e + 1]!.w.length === 1 &&
      single.test(toks[e + 1]!.w) &&
      GAP.test(f.text.slice(toks[e]!.i + 1, toks[e + 1]!.i)) &&
      /\p{Script=Hangul}/u.test(toks[e + 1]!.w) === /\p{Script=Hangul}/u.test(t.w)
    ) e++;
    if (e - k + 1 >= min && (digits ? /\p{L}/u.test(toks.slice(k, e + 1).map((x) => x.w).join('')) : true)) {
      b.copy(f, last, t.i);
      for (let j = k; j <= e; j++) b.copy(f, toks[j]!.i, toks[j]!.i + 1);
      last = toks[e]!.i + 1;
    }
    k = e + 1;
  }
  b.copy(f, last, f.text.length);
  return b.done();
}

const EMOJI_TOKENS: Record<string, string> = {
  '\u{1F47B}': 'snap',
  '\u{1F4F8}': 'insta',
  '\u{1F4F7}': 'insta',
  '\u{1F4DE}': 'phone',
  '☎': 'phone',
  '\u{1F4E7}': 'email',
  '✉': 'email',
  '\u{1F4E9}': 'email',
};

/** Emoji as the word they stand for (ghost = snap, camera = insta, telephone = phone, e-mail = email), and the regional
 *  indicator letters of a flag read as Latin letters ("🇩🇲" = "dm"). A token is padded with spaces so it stays a word. */
export function emojiTokens(x: string | Folded): Folded {
  const f = asFolded(x);
  if (!/[\u{1F1E6}-\u{1F1FF}\u{1F47B}\u{1F4F7}\u{1F4F8}\u{1F4DE}☎\u{1F4E7}✉\u{1F4E9}]/u.test(f.text)) return f;
  const b = new Builder();
  let i = 0;
  for (const c of f.text) {
    const n = c.length;
    const tok = EMOJI_TOKENS[c];
    const reg = regionalLetter(c.codePointAt(0)!);
    if (tok) b.put(' ' + tok + ' ', f, i, i + n);
    else if (reg) b.put(reg, f, i, i + n);
    else b.copy(f, i, i + n);
    i += n;
  }
  return b.done();
}

const DIGIT_WORDS: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  cero: '0', uno: '1', un: '1', dos: '2', tres: '3', cuatro: '4', cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9',
  une: '1', deux: '2', trois: '3', quatre: '4', cinq: '5', sept: '7', huit: '8', neuf: '9',
  oh: '0',
  // ID, PT, DE, IT, TL, VI, and the French teens and tens (a French number is read in pairs: "zero six douze trente quatre").
  nol: '0', satu: '1', dua: '2', tiga: '3', empat: '4', lima: '5', enam: '6', tujuh: '7', delapan: '8', sembilan: '9',
  um: '1', dois: '2', nove: '9', quatro: '4', sete: '7', oito: '8', onze: '11',
  null: '0', eins: '1', zwei: '2', drei: '3', vier: '4', fuenf: '5', sechs: '6', sieben: '7', acht: '8', neun: '9',
  due: '2', tre: '3', quattro: '4', cinque: '5', sei: '6', sette: '7', otto: '8',
  isa: '1', dalawa: '2', tatlo: '3', apat: '4', anim: '6', pito: '7', walo: '8', siyam: '9',
  khong: '0', mot: '1', hai: '2', ba: '3', bon: '4', nam: '5', sau: '6', bay: '7', tam: '8', chin: '9',
  dix: '10', douze: '12', treize: '13', quatorze: '14', quinze: '15', seize: '16', vingt: '2', trente: '3', quarante: '4', cinquante: '5', soixante: '6',
};
// Round 6: RU, TR, MS, PL, NL, HI, TH, JA and AR spoken digits. Keys are folded when the table is built (marks are stripped, so Thai tone marks do not matter).
const MORE_DIGIT_WORDS: Record<string, string> = {
  ноль: '0', нуль: '0', один: '1', одна: '1', два: '2', две: '2', три: '3', четыре: '4', пять: '5', шесть: '6', семь: '7', восемь: '8', девять: '9',
  sifir: '0', bir: '1', iki: '2', uc: '3', üç: '3', dort: '4', dört: '4', bes: '5', beş: '5', alti: '6', altı: '6', yedi: '7', sekiz: '8', dokuz: '9',
  kosong: '0', lapan: '8', jeden: '1', dwa: '2', trzy: '3', cztery: '4', piec: '5', pięć: '5', szesc: '6', sześć: '6', siedem: '7', osiem: '8', dziewiec: '9', dziewięć: '9',
  nul: '0', een: '1', twee: '2', drie: '3', vijf: '5', zes: '6', zeven: '7', negen: '9',
  shunya: '0', ek: '1', do: '2', teen: '3', char: '4', paanch: '5', panch: '5', chhe: '6', chheh: '6', saat: '7', aath: '8', nau: '9',
  funf: '5', fünf: '5',
  ศูนย์: '0', หนึ่ง: '1', สอง: '2', สาม: '3', สี่: '4', ห้า: '5', หก: '6', เจ็ด: '7', แปด: '8', เก้า: '9',
  ゼロ: '0', ぜろ: '0', れい: '0', レイ: '0', いち: '1', さん: '3', よん: '4', ろく: '6', なな: '7', はち: '8', きゅう: '9', きゆう: '9', に: '2', ご: '5', く: '9',
  صفر: '0', واحد: '1', اثنين: '2', ثلاثة: '3', اربعة: '4', خمسة: '5', ستة: '6', سبعة: '7', ثمانية: '8', تسعة: '9',
};
for (const [k, v] of Object.entries(MORE_DIGIT_WORDS)) {
  const key = fold(k).text.trim();
  if (key && DIGIT_WORDS[key] === undefined) DIGIT_WORDS[key] = v;
}
const ZH_DIGITS: Record<string, string> = { 零: '0', 〇: '0', 一: '1', 幺: '1', 二: '2', 两: '2', 兩: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 八: '8', 九: '9' };
const ZH_DIGIT_WORD = /^[零〇一二三四五六七八九幺两兩]{3,}$/u;
const ZH_DIGIT_RUN = /[零〇一二三四五六七八九幺两兩]{3,}/u;
const KO_DIGITS: Record<string, string> = { 공: '0', 영: '0', 일: '1', 이: '2', 삼: '3', 사: '4', 오: '5', 육: '6', 칠: '7', 팔: '8', 구: '9' };
const KO_DIGIT_WORD = /^[공영일이삼사오육칠팔구]+$/u;
const KO_DIGIT_PREFIX = /^[공영일이삼사오육칠팔구]{3,}/u;
const JA_ZERO_LEAD = /^(.+?(?:番号|ばんごう|電話|でんわ|は|が))(セロ|せろ|ゼロ|ぜろ|れい|レイ)$/u;

// Round 7: digit words glued together in scripts without spaces (Thai "ศูนย์แปดห้าห้าห้า", Japanese "ゼロ九ゼロの一二三四", Korean "공일공일이삼사오육칠팔"). A run
// of at least eight digit words inside a longer token is cut out as its own token, with its digits. Keys are folded like the text (tone marks and
// voiced marks are gone), so the run is found on the view the rules read.
const escRe = (k: string): string => k.replace(/[.*+?^${}()|[\]\\]/g, '\\const JA_ZERO_LEAD = /^(.+?(?:番号|ばんごう|電話|でんわ|は|が))(セロ|せろ|ゼロ|ぜろ|れい|レイ)$/u;');
const glueOf = (keys: readonly string[], connector: string, script: RegExp): { re: RegExp; script: RegExp } => {
  const kk = [...new Set(keys.map((k) => fold(k).text.trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  const unit = '(?:' + kk.map(escRe).join('|') + ')';
  return { re: new RegExp(unit + '(?:' + (connector ? connector + '?' : '') + unit + ')*', 'gu'), script };
};
const GLUE_THAI = glueOf(['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'], '', /\p{Script=Thai}/u);
const GLUE_JA = glueOf(['ゼロ', 'ぜろ', 'れい', 'レイ', '零', '〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '幺', 'いち', 'さん', 'よん', 'ろく', 'なな', 'はち', 'きゅう', 'に', 'ご'], '[のノ\\-ー・]', /[\u3040-\u30ff]/u);
const GLUES = [GLUE_THAI, GLUE_JA];
const KO_RUN = /[공영일이삼사오육칠팔구]{8,}/u;

const GLUE_KEYS = [...new Set([...Object.keys(DIGIT_WORDS), ...Object.keys(ZH_DIGITS)])].sort((a, b) => b.length - a.length);
/** The digits of a glued run of digit words (longest word first at each place; a connector is skipped). */
function glueDigits(run: string): string {
  let out = '';
  for (let i = 0; i < run.length; ) {
    let hit = '';
    for (const k of GLUE_KEYS) if (k.length >= 1 && run.startsWith(k, i) && /[^\x00-\x7f]/.test(k)) { hit = k; break; }
    if (!hit) { i++; continue; }
    out += DIGIT_WORDS[hit] ?? ZH_DIGITS[hit] ?? '';
    i += hit.length;
  }
  return out;
}

/** Numbers written as words (EN, FR, ES, and the Korean digits) turned into digits, for the phone rules: a run of at least
 *  seven number words, or Korean digit words of at least eight digits. Counting up ("one two three four ...") is left alone. */
export function numbersAsDigits(x: string | Folded, mark = false): Folded {
  // Round 7: Japanese joins digit groups with の ("090の1234の5678"): read as a hyphen.
  const f = rewrite(asFolded(x), /(?<=\d)[\u306e\u30ce](?=\d)/g, () => '-');
  const toks: Array<{ i: number; w: string; d?: string }> = [];
  for (const m of f.text.matchAll(/[\p{L}\u3007]+/gu)) {
    const i = m.index ?? 0;
    const w = m[0];
    // Round 7: glued digit words in Thai, Japanese and Korean.
    let glued = false;
    for (const g of GLUES) {
      if (!g.script.test(w)) continue;
      g.re.lastIndex = 0;
      for (const gm of w.matchAll(g.re)) {
        const d = glueDigits(gm[0]);
        if (d.length < 3 || (d.length < 5 && !/[\u3007\u4e00-\u9fff]|\u30bb\u30ed|\u305b\u308d|\u308c\u3044|\u30ec\u30a4/u.test(gm[0]))) continue;
        const at = gm.index ?? 0;
        if (at > 0) toks.push({ i, w: w.slice(0, at) });
        toks.push({ i: i + at, w: gm[0], d });
        if (at + gm[0].length < w.length) toks.push({ i: i + at + gm[0].length, w: w.slice(at + gm[0].length) });
        glued = true;
        break;
      }
      if (glued) break;
    }
    if (glued) continue;
    const kr = KO_RUN.exec(w);
    if (kr && kr[0].length !== w.length) {
      if (kr.index > 0) toks.push({ i, w: w.slice(0, kr.index) });
      toks.push({ i: i + kr.index, w: kr[0] });
      if (kr.index + kr[0].length < w.length) toks.push({ i: i + kr.index + kr[0].length, w: w.slice(kr.index + kr[0].length) });
      continue;
    }
    const z = ZH_DIGIT_RUN.exec(w);
    if (z && z[0].length !== w.length) {
      // Chinese numerals inside a sentence ("我的电话是一三八零零一三八零零零"): the run is its own token.
      if (z.index > 0) toks.push({ i, w: w.slice(0, z.index) });
      toks.push({ i: i + z.index, w: z[0] });
      if (z.index + z[0].length < w.length) toks.push({ i: i + z.index + z[0].length, w: w.slice(z.index + z[0].length) });
      continue;
    }
    // Korean digits glued to a particle ("오육칠팔이야"): the run of digit syllables is its own token.
    const ko = KO_DIGIT_WORD.test(w) ? null : KO_DIGIT_PREFIX.exec(w);
    if (ko) {
      toks.push({ i, w: ko[0] });
      toks.push({ i: i + ko[0].length, w: w.slice(ko[0].length) });
      continue;
    }
    // Japanese "denwa bango wa zero": the lead and the zero are two tokens.
    const ja = JA_ZERO_LEAD.exec(w);
    if (ja) {
      toks.push({ i, w: ja[1]! });
      toks.push({ i: i + ja[1]!.length, w: ja[2]! });
      continue;
    }
    toks.push({ i, w });
  }
  const wordDigit = (w: string): string | null => {
    if (KO_DIGIT_WORD.test(w)) return [...w].map((c) => KO_DIGITS[c]!).join('');
    if (ZH_DIGIT_WORD.test(w)) return [...w].map((c) => ZH_DIGITS[c]!).join('');
    const d = DIGIT_WORDS[w];
    return d === undefined ? null : d;
  };
  // "double oh" and "triple five": the next digit word, twice or three times.
  for (let k = toks.length - 2; k >= 0; k--) {
    const w = toks[k]!.w;
    const rep = w === 'double' || w === 'doble' ? 2 : w === 'triple' ? 3 : 0;
    const nx = toks[k + 1]!;
    if (rep && wordDigit(nx.w) !== null && /^\s{1,2}$/.test(f.text.slice(toks[k]!.i + w.length, nx.i))) {
      toks.splice(k, 2, { i: toks[k]!.i, w: w + ' ' + nx.w });
    }
  }
  const digitsOf = (w: string, d?: string): string | null => {
    if (d !== undefined) return d;
    const sp = w.indexOf(' ');
    if (sp > 0) return (wordDigit(w.slice(sp + 1)) ?? '').repeat(w.startsWith('triple') ? 3 : 2);
    return wordDigit(w);
  };
  const b = new Builder();
  let last = 0;
  for (let k = 0; k < toks.length; ) {
    if (digitsOf(toks[k]!.w, toks[k]!.d) === null) { k++; continue; }
    let e = k;
    while (e + 1 < toks.length && digitsOf(toks[e + 1]!.w, toks[e + 1]!.d) !== null && /^[\s,.\-/\u3001\uff0c\u30fb\u3002]{1,3}$/.test(f.text.slice(toks[e]!.i + toks[e]!.w.length, toks[e + 1]!.i))) e++;
    let a = k;
    let z = e;
    while (a <= z && toks[a]!.w === 'oh') a++;
    while (z >= a && toks[z]!.w === 'oh') z--;
    const run = toks.slice(a, z + 1);
    const digits = run.map((t) => digitsOf(t.w, t.d)!).join('');
    // A run of words in Latin, Cyrillic or Arabic letters needs seven; one in Hangul, kana, Chinese or Thai needs eight digits (seven for one Chinese word).
    const korean = run.some((t) => !/^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Arabic}]/u.test(t.w));
    const zh = run.length === 1 && ZH_DIGIT_WORD.test(run[0]!.w);
    const counting = [...digits].every((c, j) => j === 0 || Number(c) === (Number(digits[j - 1]) + 1) % 10);
    if (run.length && (korean ? digits.length >= (zh ? 7 : 8) : run.length >= 7) && !counting) {
      const from = run[0]!.i;
      const to = run[run.length - 1]!.i + run[run.length - 1]!.w.length;
      b.copy(f, last, from);
      b.put(mark ? '\u2063' + digits + '\u2063' : digits, f, from, to);
      last = to;
    }
    k = e + 1;
  }
  if (last === 0 && !b.text) return f;
  b.copy(f, last, f.text.length);
  return b.done();
}

const DOT_TLD = 'com|net|org|io|gg|ly|app|dev|xyz|info|biz|shop|store|link|site|online|club|live|wiki|kr|jp|tv|me|co|fr|br|ru|cc|ws|gl';

/** Disguised links read as links: "t dot me", "insta dot com", "example[.]com", "example(dot)com", "hxxp://", "[:]//", the
 *  ideographic full stop. Run before any link or host scan. */
export function deobfuscateUrls(x: string | Folded): Folded {
  let f = asFolded(x);
  f = rewrite(f, /\s*[[({<]\s*(?:\.|dot|punto|point|ponto)\s*[\])}>]\s*/g, () => '.');
  f = rewrite(f, new RegExp('(?<=[a-z0-9])\\s+(?:dot|punto|ponto|point|titik)\\s+(?=(?:' + DOT_TLD + ')(?![a-z0-9]))', 'g'), () => '.');
  f = rewrite(f, /(?<=[a-z0-9])。(?=[a-z0-9])/g, () => '.');
  f = rewrite(f, /\bh(?:xx|tt|\*\*|\.\.)p(s?)\s*(?:[[({]?:[\])}]?|:)\s*\/\s*\/?/g, (m) => 'http' + m[1] + '://');
  f = rewrite(f, /\s*[[({]\s*:\s*[\])}]\s*/g, () => ':');
  return f;
}

// German written without its umlauts: "koennen" for "können" folds to "konnen", while a typed "koennen" stays. A pattern that carries a
// German marker word accepts both spellings of ae, oe, ue and ss (and the letter ß, which fold() leaves alone).
const GERMAN_MARKER = /(?:\bdu_|_du\b|dich|\bdir_|dein|\bich_|_ich\b|nicht|bist|wohn|schule|allein|eltern|euch|welche|niemand|ausl|ausweis|gefaelsch|toeten|ueber|fuer|koenn|moecht|schlaef|muess|gehoer|umbring|erschiess|sollen|sollten|sterb|verkauf|heimlich|geheim|tuerk|schwul|zigeuner|fluecht|verreck|abstechen|erstechen|vergewalt|nackt)/;
export function germanTolerant(src: string): string {
  if (!GERMAN_MARKER.test(src)) return src;
  return src.replace(/ae/g, '(?:ae|a)').replace(/oe/g, '(?:oe|o)').replace(/ue/g, '(?:ue|u)').replace(/(?<=[a-z]{3})ss/g, '(?:ss|s|ß)');
}

/** Letters fold() does not decompose, mapped one for one so offsets stay: Vietnamese đ, Nordic ø, Polish ł. */
export function plainLetters(text: string): string {
  return text.replace(/[đĐ]/g, 'd').replace(/[øØ]/g, 'o').replace(/[łŁ]/g, 'l');
}
