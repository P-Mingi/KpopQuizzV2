// INSTA-1 lane C: the originality check of an AI draft. A draft is refused when 8 or more consecutive words of the source (title, lead) come back in it.

export const MAX_SHARED_WORDS = 7;

/** Lower-case words, punctuation gone (letters and digits of any script stay). */
export function words(text: string): string[] {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter((w) => w !== '');
}

/** The length of the longest run of consecutive words that both texts share. */
export function longestSharedRun(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  let best = 0;
  let prev = new Array<number>(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i += 1) {
    const cur = new Array<number>(y.length + 1).fill(0);
    for (let j = 1; j <= y.length; j += 1) {
      if (x[i - 1] === y[j - 1]) {
        cur[j] = prev[j - 1]! + 1;
        if (cur[j]! > best) best = cur[j]!;
      }
    }
    prev = cur;
  }
  return best;
}

export const copiesSource = (source: string, output: string): boolean => longestSharedRun(source, output) > MAX_SHARED_WORDS;
