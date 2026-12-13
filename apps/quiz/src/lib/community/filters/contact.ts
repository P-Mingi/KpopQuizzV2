// R6, minors safety: no contact exchange (plan 9.2). Patterns built in: email (also spelled out), phone numbers, invite and
// profile links of chat apps, "dm me" and "add me", a social platform followed by a handle. Word lists (`cm_filter_terms`,
// category contact) add to these.
//
// AUTOMOD-1 piece 2 and 7: every rule reads the VIEWS of the text (normalise.ts), not only fold():
//   f  fold          homoglyphs, invisible characters, jamo recomposed
//   l  leet          "1nsta", "sn4p", "dddmmm"
//   d  despaced      "d m me", "i.n.s.t.a", "카.톡"
//   D  despaced+leet "1 n 5 t a"
//   e  emoji tokens  ghost = snap, camera = insta, flag letters = letters
//   n  numbers       "공일공 일이삼사 ..." and "zero eight one ..." as digits
//   u  urls          "t dot me", "insta dot com", "hxxp"
// and a hit's span always points into the ORIGINAL text. A hit carries `verdict: 'hold'` when it is a guess (a platform
// followed by a word that may be a handle); omitted means block. The platforms and the stop words are lists/motifs.json.

import { deobfuscateUrls, despaced, emojiTokens, fold, leet, numbersAsDigits, spanOf } from './normalise';

import type { Folded } from './normalise';
import type { FilterSpan } from './types';

export type ContactKind = 'email' | 'phone' | 'host' | 'handle' | 'handle_weak' | 'ask';

export interface ContactHit {
  kind: ContactKind;
  span: FilterSpan;
  /** Omitted = block. `hold`: the match is a guess, a human decides. */
  verdict?: 'block' | 'hold';
}

type ViewName = 'f' | 'l' | 'd' | 'D' | 'e' | 'n' | 'u';

// Platforms. STRONG ones mean a contact when a handle or an ask follows; WEAK ones are common words ("line", "x", "direct") and
// only count with a colon, an id keyword or an @.
const STRONG = [
  'insta(?:gram)?', 'ig', 'snap(?:chat)?', 'snp', 'tik\\s?tok', 'telegram', 'kakao(?:\\s?talk)?', 'katok', 'kkt', 'whats\\s?app', 'wechat',
  'weixin', 'discord', 'kik', 'twitter', 'twt', 'threads', 'bsky', 'bluesky', 'viber', 'skype', 'zalo',
  '인스타(?:그램)?', '인별', '카톡', '카카오톡', '카카오', 'ㅋㅌ', '텔레그램', '스냅(?:챗)?', '디스코드', '디코', '위챗', '왓츠앱', '틱톡', '트위터',
].join('|');
const WEAK = 'line|signal|x|sc|tg|wa|zap|dc|qq|direct|라인';
const WEAK_SAFE = 'signal|sc|tg|wa|zap|dc|qq|direct';

// Words that follow a platform name without being a handle ("insta stories", "my tiktok fyp").
const STOP = [
  'story', 'stories', 'live', 'lives', 'post', 'posts', 'posted', 'reel', 'reels', 'video', 'videos', 'filter', 'filters', 'streak', 'streaks',
  'account', 'accounts', 'page', 'pages', 'app', 'feed', 'update', 'updates', 'photo', 'photos', 'pic', 'pics', 'caption', 'bio', 'link', 'trend',
  'trends', 'trending', 'dance', 'challenge', 'edit', 'edits', 'ad', 'ads', 'fyp', 'fypage', 'foryou', 'algorithm', 'today', 'tonight', 'yesterday',
  'tomorrow', 'again', 'always', 'never', 'every', 'still', 'just', 'very', 'really', 'famous', 'viral', 'vibes', 'content', 'followers', 'comments',
  'comment', 'likes', 'reply', 'replies', 'message', 'messages', 'chat', 'group', 'channel', 'server', 'status', 'profile', 'activity', 'notifs',
  'notification', 'notifications', 'search', 'upload', 'uploads', 'clip', 'clips', 'camera', 'official', 'said', 'says', 'with', 'from', 'this',
  'that', 'them', 'they', 'then', 'when', 'what', 'where', 'while', 'about', 'after', 'before', 'because', 'been', 'have', 'here', 'there', 'will',
  'would', 'could', 'should', 'wow', 'omg', 'lol', 'haha', 'mdr', 'jaja', 'ptdr',
].join('|');

const B = '(?<![\\p{L}\\p{N}_])';
const H = '(?=[a-z0-9._]*[a-z])[a-z0-9._]{3,30}';
const HS = '(?=[a-z0-9._]*[a-z])(?=[a-z0-9._]*[_.0-9])[a-z0-9._]{3,30}';
const NOT_LETTER = '(?![\\p{L}\\p{N}])';

const PARTS: Record<string, string> = { B, S: '(?:' + STRONG + ')', W: '(?:' + WEAK + ')', WS: '(?:' + WEAK_SAFE + ')', H, HS, STOP: '(?:' + STOP + ')', NL: NOT_LETTER };
const rx = (src: string): RegExp => new RegExp(src.replace(/\{(\w+)\}/g, (_, k: string) => PARTS[k] ?? '{' + k + '}'), 'gu');

const TEXT_VIEWS: ViewName[] = ['f', 'l', 'd', 'D', 'e'];
const AT_END = '(?=(?:\\s+(?:pls|plz|please|ya|ok|kak|thx|thanks))?\\s*(?:[.,;:!?\\n]|$))';

interface Rule {
  kind: ContactKind;
  verdict?: 'block' | 'hold';
  views: ViewName[];
  re: RegExp;
  /** A match the rule must not report. */
  skip?: (m: RegExpMatchArray, v: Folded) => boolean;
}

const rule = (kind: ContactKind, views: ViewName[], src: string, extra: Partial<Rule> = {}): Rule => ({ kind, views, re: rx(src), ...extra });

// Public help lines are never a phone number (plan: SOS Amitie). [Suppose] every figure below: written from memory, not
// checked online; the owner confirms them before the lists go live. Digits only.
const HELPLINES = new Set([
  '3114', // FR suicide prevention [Suppose]
  '0972394050', // FR SOS Amitie [Suppose]
  '988', // US [Suppose]
  '116123', // UK Samaritans [Suppose]
  '1393', // KR suicide prevention [Suppose]
  '109', // KR [Suppose]
  '024', // ES [Suppose]
  '188', // BR CVV [Suppose]
]);
const COUNTED = /^\s*(?:views?|streams?|votes?|likes?|subs?|subscribers?|followers?|won|krw|usd|vues?|plays?|listens?)(?![\p{L}])/u;

function notAPhone(m: RegExpMatchArray, v: Folded): boolean {
  const digits = m[0].replace(/\D/g, '');
  if (HELPLINES.has(digits) || HELPLINES.has(digits.replace(/^(?:33|\+33)/, '0'))) return true;
  if (/0{6,}$/.test(digits)) return true; // a round number is a count
  return COUNTED.test(v.text.slice((m.index ?? 0) + m[0].length));
}

const RULES: Rule[] = [
  // Email.
  rule('email', ['f'], '[a-z0-9._%+-]+@[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.[a-z]{2,}'),
  rule('email', ['f'], '[a-z0-9._-]{2,}\\s*(?:@|\\[at\\]|\\(at\\)|\\{at\\}|\\bat\\b|arroba|arobase|aroba)\\s*(?:gmail|yahoo|hotmail|outlook|icloud|naver|daum|hanmail|proton(?:mail)?|live|gmx|kakao|msn|aol|yandex|zoho|mail)\\s*(?:\\.|\\[dot\\]|\\(dot\\)|\\{dot\\}|\\bdot\\b|punto|point|ponto|titik)\\s*(?:com|net|co|kr|fr|me|org|es|br|id)'),
  // Phone: 010-1234-5678, +33 6 12 34 56 78, (415) 555-1234, 06 12 34 56 78, 0812-3456-7890, 11 98765-4321, 9 to 15 digits in a row.
  rule('phone', ['f', 'n'], '(?<![\\d.])01[016789][\\s.\\-/]{0,4}\\d{3,4}[\\s.\\-/]{0,4}\\d{4}(?!\\d)', { skip: notAPhone }),
  rule('phone', ['f', 'n'], '(?<![\\w])\\+\\d{1,3}[ .-]?\\(?\\d{1,4}\\)?(?:[ .-]?\\d{2,4}){2,4}(?!\\d)', { skip: notAPhone }),
  rule('phone', ['f', 'n'], '(?<![\\d.])0[1-9](?:[ .-]?\\d{2}){4}(?!\\d)', { skip: notAPhone }),
  rule('phone', ['f', 'n'], '(?<![\\d.])\\(?\\d{3}\\)?[ .-]\\d{3}[ .-]\\d{4}(?!\\d)', { skip: notAPhone }),
  rule('phone', ['f', 'n'], '(?<![\\d.])(?:\\+?62[ .-]?|0)8\\d{1,2}[ .-]?\\d{3,4}[ .-]?\\d{3,5}(?!\\d)', { skip: notAPhone }),
  rule('phone', ['f', 'n'], '(?<![\\d.])\\(?\\d{2}\\)?[ .-]?9\\d{4}[ .-]?\\d{4}(?!\\d)', { skip: notAPhone }),
  rule('phone', ['f', 'n'], '(?<![\\d.])\\d{9,15}(?![\\d])', { skip: notAPhone }),
  // A Korean number cut in two messages or by a slash: the first half alone is a hold.
  rule('phone', ['f', 'n'], '(?<![\\d.])01[016789][ .-]\\d{4}(?![\\d])'),
  // Invite and profile links of chat apps (also disguised: "t dot me").
  rule('host', ['f', 'u'], '(?<![\\p{L}\\p{N}_.-])(?:discord\\.gg|discord(?:app)?\\.com\\/invite|t\\.me|telegram\\.me|wa\\.me|chat\\.whatsapp\\.com|line\\.me|lin\\.ee|ig\\.me|instagr\\.am|snapchat\\.com\\/add|kik\\.me|signal\\.me|signal\\.group|zalo\\.me|open\\.kakao\\.com|join\\.skype\\.com|instagram\\.com\\/[a-z0-9._]+|tiktok\\.com\\/@[a-z0-9._]+)(?![a-z0-9])[^\\s]*'),

  // Asks.
  rule('ask', TEXT_VIEWS, '{B}(?:dm|text|message|msg|inbox)\\s+me(?![\\p{L}\\p{N}])'),
  rule('ask', TEXT_VIEWS, '{B}d\\W{0,2}m\\W{0,3}(?:me|moi|mi|aku|saya|gue|gua)(?![\\p{L}\\p{N}])'),
  rule('ask', TEXT_VIEWS, '(?<!\\d\\s{0,2}){B}(?:pm|mp)\\W{0,3}(?:me|moi)(?![\\p{L}\\p{N}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:add|contact)\\s+me(?![\\p{L}\\p{N}])(?!\\s+(?:to|in|into|as|back|on this|on the)(?![\\p{L}]))'),
  rule('ask', TEXT_VIEWS, '{B}hit\\s+me\\s+up(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}hmu(?![\\p{L}\\p{N}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:add|follow|find|contact|dm|text|msg|message|invite|ajoute|agrega|adiciona|suis|segue|sigue|seguime)(?:[\\s-]+(?:me|moi|nos|mi))?\\s+(?:on|sur|en|no|na|di|via|at)\\s*(?:{S}|{W}(?!\\s*\\d)){NL}'),
  rule('ask', TEXT_VIEWS, '{B}(?:add|follow|find|contact|dm)\\s+me\\s+(?:on\\s+)?@[a-z0-9._]{3,30}'),
  rule('ask', TEXT_VIEWS, '{B}(?:my|mon|ma|mi|meu|minha|mes)\\s+(?:dm|pm|mp|inbox)s?\\s+(?:is\\s+|are\\s+|est\\s+|sont\\s+|estan\\s+|esta\\s+)?(?:open|ouverts?|ouverte|abiertos?|abertos?|buka)(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}dms?\\s+(?:is\\s+|are\\s+)?open(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}open\\s+dms(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:ecris|ecrivez|contacte|contactez|envoie|envoyez|dis)[\\s-]*(?:moi|nous)(?![\\p{L}])[^.!?\\n]{0,30}?(?:en\\s+prive|en\\s+mp|(?:sur|par|via)\\s+(?:{S}|{WS})){NL}'),
  rule('ask', TEXT_VIEWS, '{B}(?:escribeme|escribame|escribenos|hablame|mandame|pasame)(?![\\p{L}])[^.!?\\n]{0,30}?(?:privado|(?:por|al|en)\\s+(?:{S}|{WS})){NL}'),
  rule('ask', TEXT_VIEWS, '{B}(?:give|gimme|send|drop|share|pasame|pasa|dame|mandame|manda|donne|donnez|envoie|envoyez|passe|passez|kasih|kirim|bagi)(?:[\\s-]+(?:me|moi|nous|aku|saya))?\\s+(?:me\\s+)?(?:your|ur|tu|su|ton|ta|votre|seu|sua|kamu|kmu)\\s+(?:{S}|number(?!\\s+(?:one|1|two|2|three|3)(?![\\p{L}\\p{N}]))|num|numero|phone|handle|id|cel|celular|telefono|tel|whatsapp){NL}'),
  rule('ask', TEXT_VIEWS, '{B}me\\s+(?:chama|chame|chamar|adiciona|add|manda|mande|fala|fale|segue|siga)\\s+(?:no|na|pelo|pela|via)\\s+(?:direct|dm|privado|priv|pv|inbox|zap|whats(?:app)?|{S}|{W}(?!\\s*\\d)){NL}'),
  rule('ask', TEXT_VIEWS, '{B}(?:dm|pm|japri|wa)\\s+(?:aku|saya|gue|gua|kak){NL}'),
  rule('ask', TEXT_VIEWS, '{B}japri{NL}'),
  rule('ask', TEXT_VIEWS, '{B}{S}\\s+me{NL}'),
  rule('ask', TEXT_VIEWS, '{B}phone\\s+me{NL}'),
  rule('ask', TEXT_VIEWS, '{B}email\\s+me{NL}'),
  rule('ask', TEXT_VIEWS, '디엠(?:으로)?\\s*(?:ㄱㄱ|ㄱ|주세요|줘요?|해요?|하자|와|오세요|보내)'),
  rule('ask', TEXT_VIEWS, '갠톡|개인톡|개인\\s*카톡'),
  rule('ask', TEXT_VIEWS, '번호\\s*(?:알려|좀\\s*알려|줘|주세요|교환|가르쳐)'),
  rule('ask', TEXT_VIEWS, '연락\\s*(?:줘|주세요|해줘|해요|바람|바랍니다)'),
  rule('ask', TEXT_VIEWS, '{S}\\s*(?:맞팔로우|맞팔|선팔)'),

  // A platform and a handle.
  rule('handle', TEXT_VIEWS, '{B}(?:{S}|{W})\\s*(?:[:=\\-]|is|id)?\\s*@[a-z0-9._]{2,30}'),
  rule('handle', TEXT_VIEWS, '{B}{S}\\s*(?:id|아이디|계정|aku|saya|gue|gua|ku)?\\s*[:=/|]\\s*{H}'),
  rule('handle', TEXT_VIEWS, '{B}{S}\\s+(?:id|아이디|계정)\\s*[:=]?\\s*{H}'),
  rule('handle', TEXT_VIEWS, '{B}{S}\\s+{HS}(?![a-z0-9._])'),
  rule('handle', TEXT_VIEWS, '{B}{W}\\s*(?:id\\s*)?[:=]\\s*{HS}'),
  rule('handle', TEXT_VIEWS, '{B}{W}\\s+id\\s*[:=]?\\s*{H}'),
  rule('handle', TEXT_VIEWS, '{B}(?:my|mon|ma|mi|meu|minha|aku|ur|your)\\s+{S}\\s+(?:is|id|c\'?est|es|e|est|adalah|=|:)\\s*(?:@{H}|{HS}|(?!{STOP}{NL}){H}' + AT_END + ')'),
  rule('handle', TEXT_VIEWS, '{B}follow\\s+@?{HS}\\s+(?:on|sur|en|no|na)\\s+{S}{NL}'),
  rule('handle', ['f'], '{B}[a-z0-9._]{2,32}#\\d{4}(?![\\d])'),
  // A guess: a platform and a word that may be the handle ("sn4p jaenew"). Only at the start of a clause or after "my", "add"...
  rule('handle_weak', TEXT_VIEWS, '(?:^|[.,;:!?\\n]\\s*|{B}(?:my|mon|ma|mi|meu|minha|your|ur|ton|tu|add|follow|ajoute|agrega|segue|sigue|aku|dm|new|old|second)\\s+){S}\\s+(?!{STOP}(?![\\p{L}\\p{N}_.]))[a-z][a-z0-9._]{3,29}' + AT_END, { verdict: 'hold' }),
  rule('handle_weak', TEXT_VIEWS, '{B}follow\\s+@?{H}\\s+(?:on|sur|en|no|na)\\s+{S}{NL}', { verdict: 'hold' }),
  rule('handle_weak', TEXT_VIEWS, '{B}{WS}\\s*[:=]\\s*{H}', { verdict: 'hold' }),
];

class Views {
  private cache: Partial<Record<ViewName, Folded>> = {};
  readonly f: Folded;
  constructor(text: string) {
    this.f = fold(text);
  }

  get(v: ViewName): Folded {
    const hit = this.cache[v];
    if (hit) return hit;
    const f = this.f;
    const made =
      v === 'f' ? f
      : v === 'l' ? leet(f)
      : v === 'd' ? despaced(f, 2)
      : v === 'D' ? leet(despaced(f, 2, true))
      : v === 'e' ? emojiTokens(f)
      : v === 'n' ? numbersAsDigits(f)
      : deobfuscateUrls(f);
    this.cache[v] = made;
    return made;
  }
}

function scan(text: string): ContactHit[] {
  const views = new Views(text);
  const found: ContactHit[] = [];
  const seen = new Set<string>();
  for (const r of RULES) {
    for (const name of r.views) {
      const v = views.get(name);
      if (v.text.length === 0) continue;
      for (const m of v.text.matchAll(r.re)) {
        if (!m[0] || r.skip?.(m, v)) continue;
        const s = m.index ?? 0;
        const sp = spanOf(v, s, s + m[0].length);
        const key = r.kind + (r.verdict ?? 'block') + sp.start + ':' + sp.end;
        if (seen.has(key)) continue;
        seen.add(key);
        found.push({ kind: r.kind, span: { start: sp.start, end: sp.end, role: 'pattern' }, ...(r.verdict ? { verdict: r.verdict } : {}) });
      }
    }
  }
  // Blocks first (the engine reads the first one for the reason), then holds; a hit inside a stronger one adds nothing.
  const rank = (h: ContactHit): number => (h.verdict === 'hold' ? 1 : 0);
  found.sort((a, b) => rank(a) - rank(b));
  const out: ContactHit[] = [];
  for (const h of found) {
    if (out.some((o) => rank(o) <= rank(h) && o.span.start <= h.span.start && h.span.end <= o.span.end)) continue;
    out.push(h);
  }
  return out;
}

/** The earlier texts of the same author count for a handle given in two steps ("ig" then "jae_new"): at most 5. */
const PREVIOUS = 5;

/** Every contact pattern in the text, spans on the original. `previous` = the author's earlier texts in the room, oldest first. */
export function findContact(text: string, previous?: readonly string[]): ContactHit[] {
  const out = scan(text);
  const before = (previous ?? []).slice(-PREVIOUS).filter((p) => p.trim());
  if (!before.length) return out;
  const lead = before.join('\n') + '\n';
  for (const h of scan(lead + text)) {
    // Only a block that crosses into this text: what lies wholly before it was judged then.
    if (h.verdict === 'hold' || h.span.start >= lead.length || h.span.end <= lead.length) continue;
    out.push({ kind: h.kind, span: { start: 0, end: h.span.end - lead.length, role: 'pattern' } });
  }
  return out;
}
