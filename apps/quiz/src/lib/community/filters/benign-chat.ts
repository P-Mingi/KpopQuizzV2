// AUTOMOD-PERF: a stream of short benign chat messages, every one different (no memo of the engine can help), for the latency bench and the
// equality tests. Seeded: the same seed gives the same stream on every machine. Fan talk in the languages of the site, no number, no link.
const EN_OPEN = ['good morning', 'hi everyone', 'omg', 'lol', 'honestly', 'ok but', 'wait', 'guys', 'yesss', 'ngl', 'same', 'agreed', 'hello', 'ahh', 'bro', 'girl', 'literally', 'not me', 'okay so', 'help'];
const EN_SUBJ = ['the new title track', 'last night stage', 'the second verse', 'that dance break', 'the comeback teaser', 'the live', 'the b side', 'the choreo', 'the stage outfit', 'the album concept', 'the fan chant', 'the music show win', 'the vlive', 'the variety show clip', 'the mv', 'the bridge', 'the high note', 'the ending fairy', 'the dance practice', 'the behind the scenes'];
const EN_VERB = ['is so clean', 'made me cry', 'gets better every replay', 'was worth the wait', 'has the best bridge', 'feels like a hug', 'reminds me of debut era', 'needs more love', 'looked amazing', 'had everyone singing', 'is stuck in my head', 'lives rent free in my head', 'is pure art', 'slaps so hard', 'healed me', 'is my whole mood today', 'deserves an award', 'went so hard', 'is so underrated', 'broke the fandom'];
const EN_TAIL = ['', '', ' lol', ' haha', ' fr', ' tbh', ' no cap', ' i swear', ' omg', ' right?', ' anyone else?', ' cant stop watching', ' so proud', ' my heart', ' crying', ' screaming', ' iconic', ' help me', ' again', ' today'];
const OTHER = [
  ['bonjour tout le monde', 'trop bien', 'le refrain', 'la choré', 'le live', 'est incroyable', 'me fait pleurer', 'tourne en boucle', 'franchement', 'magnifique'],
  ['hola a todos', 'que bonito', 'el estribillo', 'la coreografía', 'el directo', 'es increíble', 'me hace llorar', 'no paro de escucharla', 'de verdad', 'precioso'],
  ['halo semua', 'keren banget', 'reff nya', 'koreonya', 'live nya', 'bagus banget', 'bikin nangis', 'diulang terus', 'serius deh', 'mantap'],
  ['안녕하세요', '진짜 좋다', '후렴', '안무', '무대', '너무 멋있어', '눈물 나', '계속 듣고 있어', '진짜로', '최고야'],
  ['おはよう', 'めっちゃいい', 'サビ', 'ダンス', 'ライブ', '最高すぎる', '泣いた', 'ずっと聴いてる', '本当に', 'かわいい'],
  ['olá pessoal', 'que lindo', 'o refrão', 'a coreografia', 'a live', 'é incrível', 'me fez chorar', 'não paro de ouvir', 'sério', 'perfeito'],
  ['สวัสดีทุกคน', 'ดีมาก', 'ท่อนฮุก', 'ท่าเต้น', 'เวที', 'เพราะมาก', 'ร้องไห้เลย', 'ฟังวนไป', 'จริงๆ', 'ปังมาก'],
];

/** `n` short benign messages, all different, from the seed. */
export function benignChat(n: number, seed = 1): string[] {
  let s = seed >>> 0 || 1;
  const rnd = (): number => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 16777216; };
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  const out: string[] = [];
  const seen = new Set<string>();
  let guard = 0;
  while (out.length < n && guard++ < n * 50) {
    let t: string;
    if (rnd() < 0.7) t = `${pick(EN_OPEN)} ${pick(EN_SUBJ)} ${pick(EN_VERB)}${pick(EN_TAIL)}`;
    else {
      const l = pick(OTHER);
      t = `${l[Math.floor(rnd() * 2)]} ${l[2 + Math.floor(rnd() * 2)]} ${l[4]} ${l[5 + Math.floor(rnd() * 3)]} ${l[8 + Math.floor(rnd() * 2)]}`;
      if (rnd() < 0.5) t += ` ${pick(EN_TAIL).trim() || 'lol'}`;
      if (rnd() < 0.5) t = `${pick(EN_OPEN)} ${t}`;
    }
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}
