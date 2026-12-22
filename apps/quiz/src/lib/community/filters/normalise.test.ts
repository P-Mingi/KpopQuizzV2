import { describe, expect, it } from 'vitest';

import { deobfuscateUrls, despaced, emojiTokens, fold, leet, numbersAsDigits, skeleton, tokenise } from './normalise';

/** The original text under the view's range [s, e). */
const under = (original: string, v: ReturnType<typeof fold>, s: number, e: number): string => original.slice(v.start[s], v.end[e - 1]);

describe('fold: homoglyphs, invisible characters, jamo', () => {
  it('reads Cyrillic and Greek look-alikes inside a Latin word', () => {
    expect(fold('іnstа: jae').text).toBe('insta: jae');
    expect(fold('ιg: jae_new').text).toBe('ig: jae_new');
    expect(fold('рор').text).toBe('pop'); // a word of look-alikes only
  });

  it('leaves a real Russian or Greek word alone', () => {
    expect(fold('привет').text).toBe('привет');
    expect(fold('καλημέρα').text).toBe('καλημερα');
  });

  it('reads small capitals, enclosed and negative squared letters', () => {
    expect(fold('ᴅᴍ me').text).toBe('dm me');
    expect(fold('ⓓⓜ me').text).toBe('dm me');
    expect(fold('\u{1F173}\u{1F17C} me').text).toBe('dm me');
    expect(fold('⒟⒨').text).toBe('dm'); // parenthesised letters
    expect(fold('ＤＭ me').text).toBe('dm me'); // fullwidth, NFKC's own
  });

  it('drops the invisible characters, the braille blank and the tag characters', () => {
    expect(fold('d⠀m me').text).toBe('dm me');
    expect(fold('ins\u{E0020}ta').text).toBe('insta');
    expect(fold('in​sta️').text).toBe('insta');
    expect(fold('a\u{E0100}b').text).toBe('ab');
  });

  it('recomposes typed-out Hangul jamo into syllables, offsets intact', () => {
    const t = '\u314B\u314F\u314C\u3157\u3131 id';
    const f = fold(t);
    expect(f.text).toBe('\uCE74\uD1A1 id');
    expect(under(t, f, 0, 2)).toBe('\u314B\u314F\u314C\u3157\u3131');
  });

  it('keeps a lone jamo as it is', () => {
    expect(fold('ㅅㅂ').text).toBe('ㅅㅂ');
    expect(fold('ㅇㅇ ㄱㄱ').text).toBe('ㅇㅇ ㄱㄱ');
  });

  it('keeps the offsets into the original', () => {
    const t = 'ADD​ ME!';
    const f = fold(t);
    expect(f.text).toBe('add me!');
    expect(under(t, f, 0, 3)).toBe('ADD​'.slice(0, 3));
    expect(f.end[f.text.indexOf('m')]).toBe(t.indexOf('M') + 1);
  });
});

describe('skeleton and leet views', () => {
  it('skeleton reads a Cyrillic letter even in a word with no Latin letter, fold does not', () => {
    expect(fold('\u043F\u0440\u0438\u0432\u0435\u0442').text).toBe('\u043F\u0440\u0438\u0432\u0435\u0442');
    expect(skeleton('\u043F\u0440\u0438\u0432\u0435\u0442').text).toBe('np\u0438bet');
  });

  it('leet reads digits and symbols as letters only inside a word with a letter', () => {
    expect(leet('1nsta: jae').text).toBe('insta: jae');
    expect(leet('sn4p jaenew').text).toBe('snap jaenew');
    expect(leet('010 1234').text).toBe('010 1234');
    expect(leet('insta 2024').text).toBe('insta 2024');
    expect(leet('wow!').text).toBe('wow!');
  });

  it('leet drops masking stars and collapses long repeats, and keeps a leading @', () => {
    expect(leet('d*m me').text).toBe('dm me');
    expect(leet('Dddmmm meee').text).toBe('dm me');
    expect(leet('ig @jae_new').text).toBe('ig @jae_new');
  });

  it('leet keeps offsets', () => {
    const t = 'x 1nsta y';
    const f = leet(t);
    const i = f.text.indexOf('insta');
    expect(under(t, f, i, i + 5)).toBe('1nsta');
  });
});

describe('despaced view', () => {
  it('joins single letters from two', () => {
    expect(despaced('d m me').text).toBe('dm me');
    expect(despaced('i.n.s.t.a: jae').text).toBe('insta: jae');
    expect(despaced('카.톡 jae').text).toBe('카톡 jae');
  });

  it('a word of two letters or more is not touched, and the offsets point to the letters', () => {
    expect(despaced('ab cd').text).toBe('ab cd');
    expect(despaced('so I m ok, we go').text).toBe('so im ok, we go');
    const t = 'ok d  m me';
    const f = despaced(t);
    expect(f.text).toBe('ok dm me');
    expect(under(t, f, 3, 5)).toBe('d  m');
  });

  it('can let digits ride along for the leet view', () => {
    expect(leet(despaced('1 n 5 t a', 2, true)).text).toBe('insta');
  });
});

describe('emoji tokens and numbers as words', () => {
  it('reads the ghost, the camera, the telephone and the envelope', () => {
    expect(emojiTokens('\u{1F47B}: jaenew').text).toContain('snap');
    expect(emojiTokens('\u{1F4F8} jae_new').text).toContain('insta');
    expect(emojiTokens('\u{1F4DE} me').text).toContain('phone');
    expect(emojiTokens('\u{1F4E7} me').text).toContain('email');
  });

  it('reads regional indicators as letters', () => {
    expect(emojiTokens('\u{1F1E9}\u{1F1F2} me').text).toBe('dm me');
  });

  it('numbers written as words become digits', () => {
    expect(numbersAsDigits('zero eight one two three four five six seven eight').text).toBe('0812345678');
    expect(numbersAsDigits('zero six un deux quatre cinq six sept huit').text).toBe('061245678');
    expect(numbersAsDigits('cero ocho uno dos tres cuatro cinco seis siete').text).toBe('081234567');
    expect(numbersAsDigits('\uACF5\uC77C\uACF5 \uC77C\uC774\uC0BC\uC0AC \uC624\uC721\uCE60\uD314 ok').text).toBe('01012345678 ok');
  });

  it('leaves a short run and counting alone', () => {
    expect(numbersAsDigits('one two three').text).toBe('one two three');
    expect(numbersAsDigits('one two three four five six seven eight nine').text).toBe('one two three four five six seven eight nine');
    expect(numbersAsDigits('일이 사랑').text).toBe('일이 사랑');
  });
});

describe('deobfuscateUrls', () => {
  it('reads "dot", brackets and hxxp', () => {
    expect(deobfuscateUrls(fold('t dot me/jae')).text).toBe('t.me/jae');
    expect(deobfuscateUrls(fold('insta dot com/jae_new')).text).toBe('insta.com/jae_new');
    expect(deobfuscateUrls(fold('example[.]com')).text).toBe('example.com');
    expect(deobfuscateUrls(fold('example (dot) org')).text).toBe('example.org');
    expect(deobfuscateUrls(fold('hxxps://evil[.]example/x')).text).toBe('https://evil.example/x');
    expect(deobfuscateUrls(fold('hxxp[:]//a.example')).text).toBe('http://a.example');
  });

  it('leaves an ordinary "dot" sentence alone', () => {
    expect(deobfuscateUrls(fold('connect the dot to the line')).text).toBe('connect the dot to the line');
    expect(deobfuscateUrls(fold('polka dot dress')).text).toBe('polka dot dress');
  });

  it('keeps spans on the original text', () => {
    const t = 'go to t dot me/jae now';
    const f = deobfuscateUrls(fold(t));
    const i = f.text.indexOf('t.me');
    expect(under(t, f, i, i + 4)).toBe('t dot me');
  });
});

describe('tokenise still works on disguised words', () => {
  it('a Cyrillic word with a Latin letter is the Latin word', () => {
    expect(tokenise('іnsta').map((t) => t.w)).toEqual(['insta']);
  });
  it('a typed-out jamo word is the syllable word', () => {
    expect(tokenise('ㅅㅣㅂㅏㄹ').map((t) => t.w)).toEqual(['시발']);
  });
});
