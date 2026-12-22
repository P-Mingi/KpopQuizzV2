// AUTOMOD-1 piece 2: homoglyphs. A small hand-written map from look-alike characters to the Latin letter they imitate.
// Not the Unicode confusables.txt (no download): the common Cyrillic, Greek, small capital, enclosed and Latin extension
// letters, which is what attackers type. Pure data and two helpers, no import: lib/verse/banned-match.ts reads it too.
//
// Two kinds of entry:
//   SYMBOL letters   (enclosed, squared, small capitals, Latin extensions) can only be a disguised letter: always mapped;
//   LOOKALIKES       (Cyrillic and Greek letters) are real letters of real words: mapped only inside a word that already
//                    has a Latin letter ("іnstа") or that is written with look-alikes only ("сoсo"), so Russian or Greek
//                    words made of other letters stay as they are.
// Fullwidth, mathematical alphanumerics and the circled letters are already NFKC's: kept here only for what NFKC leaves.

const LATIN = 'abcdefghijklmnopqrstuvwxyz';

function range(from: number, letters: string = LATIN): Array<[number, string]> {
  return [...letters].map((c, i) => [from + i, c]);
}

/** Code point -> Latin letter, for characters that are never anything but a letter in disguise. */
const SYMBOL_LETTERS: ReadonlyMap<number, string> = new Map<number, string>([
  ...range(0x249c), // parenthesised small letters (NFKC would give "(a)")
  ...range(0x24b6), // circled capitals
  ...range(0x24d0), // circled small
  ...range(0x1f110), // parenthesised capitals
  ...range(0x1f130), // squared capitals
  ...range(0x1f150), // negative circled capitals
  ...range(0x1f170), // negative squared capitals
  // Small capitals and phonetic look-alikes.
  ...[...'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ'].map((c, i): [number, string] => [c.codePointAt(0)!, LATIN[i]!]),
  [0x0131, 'i'], // dotless i
  [0x0269, 'i'],
  [0x0251, 'a'],
  [0x0261, 'g'],
  [0x0237, 'j'],
  [0x0299, 'b'],
  [0x1d04, 'c'],
  [0xa7af, 'q'],
  [0x0280, 'r'],
  [0x1d0b, 'k'],
]);

/** Cyrillic and Greek look-alikes, in lower case (the caller lower-cases first). */
const LOOKALIKES: Readonly<Record<string, string>> = {
  // Cyrillic
  а: 'a', е: 'e', ё: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ї: 'i', ј: 'j', ѕ: 's', ԁ: 'd', һ: 'h', ӏ: 'l',
  к: 'k', м: 'm', т: 't', н: 'h', в: 'b', п: 'n', ԛ: 'q', ԝ: 'w', ѵ: 'v', ґ: 'r', є: 'e',
  // Greek
  α: 'a', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', γ: 'y', η: 'n', μ: 'u', ω: 'w', ϲ: 'c', ϳ: 'j',
  // Latin letters carried by other scripts
  ɑ: 'a', ɡ: 'g',
};

/** The Latin letter a code point is a disguise for when it can only be a disguise, else undefined. */
export function symbolLetter(cp: number): string | undefined {
  return SYMBOL_LETTERS.get(cp);
}

/** A regional indicator letter (the halves of a flag emoji) as a Latin letter. */
export function regionalLetter(cp: number): string | undefined {
  return cp >= 0x1f1e6 && cp <= 0x1f1ff ? LATIN[cp - 0x1f1e6] : undefined;
}

const HAS_LATIN = /[a-z]/;

/** Fold the Cyrillic and Greek look-alikes of one lower-case word, when the word has a Latin letter or is written with
 *  look-alikes only. Every mapped character is one character, so offsets stay valid. */
export function foldLookalikes(word: string): string {
  let hasLookalike = false;
  let onlyLookalikes = true;
  for (const c of word) {
    if (LOOKALIKES[c] !== undefined) hasLookalike = true;
    else if (!/[0-9_]/.test(c)) onlyLookalikes = false;
  }
  if (!hasLookalike) return word;
  if (!onlyLookalikes && !HAS_LATIN.test(word)) return word;
  let out = '';
  for (const c of word) out += LOOKALIKES[c] ?? c;
  return out;
}

/** The unconditional map (the `skeleton` view): every look-alike read as its Latin letter. */
export function skeletonOf(c: string): string {
  return LOOKALIKES[c] ?? c;
}
