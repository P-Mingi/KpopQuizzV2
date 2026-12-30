import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ListenButton } from '@/components/learn-korean/listen-button';

import { COURSE_ARTICLES, isPublishable } from './articles';
import { koreanCourseFrom } from './flag';
import { ALBUMS, LESSONS } from './lessons';
import { LETTERS } from './letters';
import { NUMBER_ALBUMS, NUMBER_LESSONS, nat, near, parts, say, sino, why } from './numbers';
import { SOUNDS_ON_HOLD, SOUND_FILES, soundUrl } from './sounds';
import { WORD_LESSONS } from './words';

const DIR = fileURLToPath(new URL('./', import.meta.url));
const VOICE = fileURLToPath(new URL('../../../../public/learn/voice/', import.meta.url));

const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const VOWELS = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const FINALS = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const block = (c: string, v: string, f: string): string =>
  String.fromCharCode(0xac00 + (INITIALS.indexOf(c) * 21 + VOWELS.indexOf(v)) * 28 + (f ? FINALS.indexOf(f) : 0));

/** Every text of parts 1 and 2 that a Listen button can stand next to. */
const SPOKEN = [
  ...Object.keys(LETTERS),
  ...LESSONS.flatMap((l) => [l.k, ...l.extras.map((x) => x.k), ...l.blocks.map((b) => block(b.c, b.v, b.f))]),
  ...WORD_LESSONS.flatMap((w) => w.words.map((x) => x.ko)),
];

describe('course switch', () => {
  it('is off unless the flag is set, and only on the kpop ux-v1 build', () => {
    expect(koreanCourseFrom(undefined, true, 'kpop')).toBe(false);
    expect(koreanCourseFrom('0', true, 'kpop')).toBe(false);
    expect(koreanCourseFrom('1', false, 'kpop')).toBe(false);
    expect(koreanCourseFrom('1', true, 'anime')).toBe(false);
    expect(koreanCourseFrom('1', true, 'hub')).toBe(false);
    expect(koreanCourseFrom('1', true, 'kpop')).toBe(true);
  });
});

describe('course data', () => {
  it('has the sizes of the validated prototype', () => {
    expect([ALBUMS.length, LESSONS.length, WORD_LESSONS.length, NUMBER_LESSONS.length, COURSE_ARTICLES.length]).toEqual([6, 20, 10, 13, 12]);
    expect(WORD_LESSONS.flatMap((w) => w.words)).toHaveLength(60);
    expect(Object.keys(LETTERS)).toHaveLength(37);
  });

  it('puts every lesson in exactly one album and every block uses known letters', () => {
    expect(ALBUMS.flatMap((a) => a.lessons)).toEqual(LESSONS.map((_, i) => i));
    expect(NUMBER_ALBUMS.flatMap((a) => a.lessons)).toEqual(NUMBER_LESSONS.map((_, i) => i));
    for (const b of LESSONS.flatMap((l) => l.blocks)) {
      expect(LETTERS[b.c] && LETTERS[b.v] && INITIALS.includes(b.c) && VOWELS.includes(b.v)).toBeTruthy();
    }
    for (const l of LESSONS) for (const c of l.newLetters) expect(LETTERS[c]).toBeDefined();
  });

  it('links every article to a lesson that exists, under a unique slug', () => {
    const size = { letters: LESSONS.length, words: WORD_LESSONS.length, numbers: NUMBER_LESSONS.length };
    for (const a of COURSE_ARTICLES) expect(a.practise.lesson).toBeLessThan(size[a.practise.part]);
    expect(new Set(COURSE_ARTICLES.map((a) => a.slug)).size).toBe(12);
  });

  it('holds no dash, ellipsis or emoji, and reads nothing from the database', () => {
    for (const f of readdirSync(DIR).filter((x) => !x.endsWith('.test.ts'))) {
      const src = readFileSync(DIR + f, 'utf8');
      expect(src, f).not.toMatch(/[\u2013\u2014\u2026]|\p{Extended_Pictographic}/u);
      expect(src, f).not.toMatch(/from ['"]@\/lib\/(supabase|db)/);
    }
  });
});

describe('numbers', () => {
  it('writes both sets', () => {
    expect([sino(0), sino(10), sino(11), sino(23), sino(100)]).toEqual(['영', '십', '십일', '이십삼', '백']);
    expect([nat(1), nat(10), nat(25), nat(99)]).toEqual(['하나', '열', '스물다섯', '아흔아홉']);
    for (let n = 11; n < 100; n += 1) {
      if (n % 10) expect(parts(1, n).join('')).toBe(sino(n));
      expect(parts(2, n).join('')).toBe(nat(n));
    }
    expect(why(1, 23)).toBe('이 (2) + 십 (10) + 삼 (3)');
    expect(why(2, 25)).toBe('스물 (20) + 다섯 (5)');
    expect(why(1, 100)).toBe('');
    expect(say(2, 3)).toBe('셋');
  });

  it('offers three different wrong answers inside the set', () => {
    for (const set of [1, 2] as const) {
      for (let n = set === 1 ? 0 : 1; n <= (set === 1 ? 100 : 99); n += 1) {
        const out = near(set, n);
        expect(new Set(out).size).toBe(3);
        expect(out.every((x) => x !== n && x >= (set === 1 ? 0 : 1) && x <= (set === 1 ? 100 : 99))).toBe(true);
      }
    }
    expect(near(1, 3, [1, 2, 3, 4, 5]).every((x) => [1, 2, 4, 5].includes(x))).toBe(true);
  });
});

describe('articles after the SEO review', () => {
  const by = (slug: string): (typeof COURSE_ARTICLES)[number] => COURSE_ARTICLES.find((a) => a.slug === slug)!;

  it('carries the reviewed titles', () => {
    expect(['kpop-group-names-in-hangul', 'korean-for-kpop-concerts', 'hello-and-thank-you-in-korean', 'korean-final-consonants', 'fan-words-in-korean'].map((x) => by(x).title)).toEqual([
      'How to read K-pop group names in Hangul', 'Korean phrases for a K-pop concert', 'Hello and thank you in Korean: polite or casual',
      'Batchim: why Jung Kook ends with a hard stop', 'K-pop fan words in Korean',
    ]);
  });

  it('claims no wrong range and types no duration in minutes it cannot compute', () => {
    const text = JSON.stringify(COURSE_ARTICLES);
    expect(text).not.toContain('100 in both sets');
    expect(text).not.toMatch(/(about|in) (3|five) minutes/i);
  });

  it('holds back every article with no checked source, the fan words one first', () => {
    // Its words are not all in the dictionary (30/12). The concert phrases are, so that page is published.
    for (const slug of ['fan-words-in-korean', 'learn-hangul-in-7-days']) expect(isPublishable(by(slug)), slug).toBe(false);
    expect(isPublishable(by('korean-for-kpop-concerts'))).toBe(true);
    // Sourced and expanded to the bar (article-view.test.ts).
    expect(isPublishable(by('korean-final-consonants'))).toBe(true);
    // Its made-up name was approved by the owner on 30/12.
    expect(isPublishable(by('how-korean-names-work'))).toBe(true);
  });
});

describe('sounds', () => {
  it('covers every letter, block, name and word, except the one on hold', () => {
    expect([...new Set(SPOKEN.filter((t) => !soundUrl(t)))]).toEqual([...SOUNDS_ON_HOLD]);
    expect(soundUrl('음악')).toBeNull();
    expect(soundUrl('toString')).toBeNull();
  });

  it('ships exactly the listed files, small and mono', () => {
    const files = new Set(Object.values(SOUND_FILES));
    expect(new Set(readdirSync(VOICE))).toEqual(files);
    for (const f of files) {
      expect(existsSync(VOICE + f)).toBe(true);
      expect(statSync(VOICE + f).size).toBeLessThan(40_000);
      const b = readFileSync(VOICE + f);
      let i = b.toString('latin1', 0, 3) === 'ID3' ? 10 + ((b[6]! << 21) | (b[7]! << 14) | (b[8]! << 7) | b[9]!) : 0;
      while (i < b.length - 3 && !(b[i] === 0xff && (b[i + 1]! & 0xe0) === 0xe0)) i += 1;
      expect(b[i + 3]! >> 6, `${f} channel mode`).toBe(3); // 3 = single channel
    }
  });

  it('shows a Listen button only where a sound exists, and asks for no file before the tap', () => {
    const html = renderToStaticMarkup(h(ListenButton, { text: '모모', part: 'letters' }));
    expect(html).toContain('Listen');
    expect(html).not.toMatch(/<audio|autoplay|\.mp3|preload/i);
    expect(renderToStaticMarkup(h(ListenButton, { text: '음악', part: 'words' }))).toBe('');
    expect(renderToStaticMarkup(h(ListenButton, { text: '삼십', part: 'words' }))).toBe('');
  });

  it('gives the Listen button a 48 px target (site size lg, above the 44 px floor)', () => {
    expect(renderToStaticMarkup(h(ListenButton, { text: '모모', part: 'letters' }))).toContain('ux-btn-lg');
    const css = readFileSync(fileURLToPath(new URL('../../../styles/ux-v1/a0.css', import.meta.url)), 'utf8');
    expect(Number(/\.ux-btn-lg \{ height: (\d+)px/.exec(css)?.[1])).toBeGreaterThanOrEqual(44);
  });

  it('offers no sound on a number, even when a word of the course sounds the same', () => {
    for (const t of ['사', '하나', '둘', '셋', '넷', '다섯', '여섯']) {
      expect(soundUrl(t), t).not.toBeNull();
      expect(renderToStaticMarkup(h(ListenButton, { text: t, part: 'numbers' })), t).toBe('');
    }
  });
});
