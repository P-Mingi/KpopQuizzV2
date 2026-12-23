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

import { allMatches, SHARED_INDEX, onAnchorSwitch, pick, type Probe } from './anchors';
import { foldLookalikes } from './confusables';
import { MOVE_AWAY } from './grooming3';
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
  'weixin', 'discord', 'kik', 'twitter', 'twt', 'threads', 'bsky', 'bluesky', 'viber', 'skype', 'zalo', 'messenger', 'msgr', 'fb', 'face\\s?book', 'wx', 'vx',
  'kakao\\s?talk', 'katalk', 'wickr', 'snapchat', 'onlyfans', 'tumblr',
  '微信', '威信', '薇信', '扣扣', '电报', '電報', 'ライン', 'インスタ', 'ツイッター', 'テレグラム', 'ディスコード', 'スナチャ', 'カカオ', 'ไลน์', 'ไอจี', 'เฟส', 'เทเลแกรม',
  // Misspelt and spaced platform names, other scripts (TR RU AR JA ZH VI).
  'tel[ea]?gr?[ae]?m{1,2}e?', 'telgram', 'telegarm', 'tlegram', 'telegran', 'wa?s{1,2}ap{1,2}', 'wh?ats?[\\s._-]?ap{1,2}', 'wats\\s?up\\s?app', 'whatapp', 'whats\\s?aap',
  'inst[ae]gr?[ae]?m{1,2}', 'instgram', 'intagram', 'instagrm', 'igg', 'snap{1,2}', 'snapchatt?', 'sn4p', 'tik\\s?tock', 'ticktock',
  '薇芯', '微芯', '威芯', '薇欣', 'v信', 'v\\s?信', 'ｖ信', '微\\s?信', 'q\\s?q', 'ワッツアップ', 'ワッツアプ', 'ワッサップ', 'ウォッツアップ', 'ラインid', 'カカオトーク', 'ディスコ', 'ビーリアル',
  'тг', 'телег\\p{L}*', 'tele(?![a-z])', 'tg(?![a-z0-9])', 'tgram', 'tlg', 'tele\\s+gram', 'messengerze', 'messengerda', 'messengerde', 'zapzap', '오픈\\s?(?:채팅|카톡|톡)', 'open\\s?chat',
  'телеграм+', 'вотсап+', 'ватсап+', 'вацап+', 'вайбер', 'инст[аы]\\p{L}*', 'инстаграм+', 'дискорд', 'тикток', 'снапчат', 'whatsap', 'ватц?ап',
  '(?:ال)?واتس\\s?اب', '(?:ال)?واتساب', '(?:ال)?سناب', '(?:ال)?تيليجرام', '(?:ال)?تلغرام', '(?:ال)?انستا(?:غرام|قرام)?', '(?:ال)?فيس\\s?بوك', 'واتس\\s?آب', 'واتس', 'سناب\\s?شات', 'سناب', 'تيليجرام', 'تلغرام', 'تلجرام', 'تليجرام', 'انستقرام', 'انستغرام', 'انستا', 'فايبر', 'ديسكورد', 'تيك\\s?توك', 'كيك', 'سكايب',
  'instagramdan', 'telegramdan', 'whatsappdan', 'zalo',
  '인스타(?:그램)?', '인별', '카톡', '카카오톡', '카카오', 'ㅋㅌ', '텔레그램', '스냅(?:챗)?', '디스코드', '디코', '위챗', '왓츠앱', '틱톡', '트위터',
  // The gap between two letters, written so that V8 compiles it small: after a gap the next thing is a letter, which no gap character is, so "one or two" never has
  // to be tried again as "one"; the look-ahead says so (it is true wherever the letter matches). `{1,2}` made about 4 KB of machine code per gap in a two-byte text, this about 1 KB.
  ...['whatsapp', 'instagram', 'telegram', 'snapchat', 'discord', 'kakaotalk', 'wechat', 'tiktok'].map((w) => [...w].join('[\\s._*\\-][\\s._*\\-]?(?=[a-z])')),
].join('|');
const WEAK = 'line|signal|x|sc|tg|wa|wsp|zap|dc|qq|direct|roblox|steam|xbox|psn|twitch|reddit|yubo|imo|bigo|mewe|라인';
const WEAK_SAFE = 'signal|sc|tg|wa|wsp|zap|dc|qq|direct|roblox|steam|xbox|psn|twitch|reddit|yubo|imo|bigo|mewe';

// Words that follow a platform name without being a handle ("insta stories", "my tiktok fyp").
const STOP = [
  'story', 'stories', 'live', 'lives', 'post', 'posts', 'posted', 'reel', 'reels', 'video', 'videos', 'filter', 'filters', 'streak', 'streaks',
  'account', 'accounts', 'page', 'pages', 'app', 'feed', 'update', 'updates', 'photo', 'photos', 'pic', 'pics', 'caption', 'bio', 'link', 'trend',
  'trends', 'trending', 'friends', 'friend', 'list', 'dance', 'challenge', 'edit', 'edits', 'ad', 'ads', 'fyp', 'fypage', 'foryou', 'algorithm', 'today', 'tonight', 'yesterday',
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
// Thai tone marks, voiced kana marks and Vietnamese diacritics are stripped by fold(): the patterns are written the same way.
// The folder reads a word written with look-alike letters only ("не", "на", "о") as Latin: the patterns are read the same way.
const bare = (src: string): string => src.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').replace(/\u0e33/g, '\u0e32').replace(/[\u0400-\u04ff]+/g, foldLookalikes);
const expand = (src: string): string => bare(src.replace(/\{(\w+)\}/g, (_, k: string) => PARTS[k] ?? '{' + k + '}'));
const rx = (src: string): RegExp => new RegExp(expand(src), 'gu');

const PLATFORM_ANY = rx('(?:{S}|{W}|{WS})');
const TEXT_VIEWS: ViewName[] = ['f', 'l', 'd', 'D', 'e'];
const AT_END = '(?=(?:\\s+(?:pls|plz|please|ya|ok|kak|thx|thanks))?\\s*(?:[.,;:!?\\n]|$))';

interface Rule {
  kind: ContactKind;
  verdict?: 'block' | 'hold';
  views: ViewName[];
  re: RegExp;
  /** A merged rule too big for one regex (see `merge`) goes on in these, tried after `re` as the next alternatives of one alternation: read it with `matchesOf`. */
  more?: RegExp[];
  /** The source as written (before the shorthands are expanded), for `merge`. */
  src?: string;
  /** A match the rule must not report. */
  skip?: (m: RegExpMatchArray, v: Folded) => boolean;
  /** The rule cannot match without a platform name in the view: a view with none is not read by it (set by `rule`, see `needsPlatform`). */
  gate?: boolean;
  /** A cheap test on the view text: a view that fails it is not read by the rule (the round 4 phrase rules, whose fields are long lists of words). */
  pre?: RegExp;
}

/** True when every match of the source holds a platform word ({S}, {WS} or {W}) on every path: a branch without one, or one inside an optional
 *  group, makes it false. A small reader of the source (groups, branches, quantifiers); anything it does not understand is "no". */
function needsPlatform(src: string): boolean {
  let i = 0;
  const seq = (): boolean => {
    // One branch: true when some mandatory element of the sequence needs a platform word.
    let need = false;
    while (i < src.length && src[i] !== '|' && src[i] !== ')') {
      let el = false;
      const c = src[i]!;
      if (c === '{') {
        const j = src.indexOf('}', i);
        const name = src.slice(i + 1, j);
        el = name === 'S' || name === 'WS' || name === 'W';
        i = j + 1;
      } else if (c === '(') {
        i++;
        if (src[i] === '?') {
          // (?: (?= (?! (?<= (?<! (?<name>
          if (src[i + 1] === ':') i += 2;
          else if (src[i + 1] === '<' && src[i + 2] !== '=' && src[i + 2] !== '!') i = src.indexOf('>', i) + 1;
          else {
            // A look-around: skip it whole, it needs nothing.
            let depth = 1;
            while (i < src.length && depth) {
              if (src[i] === '\\') i++;
              else if (src[i] === '(') depth++;
              else if (src[i] === ')') depth--;
              i++;
            }
            continue;
          }
        }
        let all = true;
        for (;;) {
          if (!seq()) all = false;
          if (src[i] === '|') {
            i++;
            continue;
          }
          break;
        }
        i++; // the ')'
        el = all;
      } else if (c === '[') {
        i++;
        while (i < src.length && src[i] !== ']') i += src[i] === '\\' ? 2 : 1;
        i++;
      } else if (c === '\\') {
        i += 2;
      } else i++;
      // A quantifier that allows zero makes the element optional.
      const q = src[i];
      if (q === '?' || q === '*') {
        el = false;
        i++;
      } else if (q === '+') i++;
      else if (q === '{' && /^\{\d/.test(src.slice(i))) {
        const j = src.indexOf('}', i);
        if (/^\{0\b|^\{0,/.test(src.slice(i))) el = false;
        i = j + 1;
      }
      if (src[i] === '?' || src[i] === '+') i++; // lazy or possessive-looking suffix
      if (el) need = true;
    }
    return need;
  };
  let all = true;
  for (;;) {
    if (!seq()) all = false;
    if (src[i] === '|') {
      i++;
      continue;
    }
    break;
  }
  return all && i >= src.length;
}

const rule = (kind: ContactKind, views: ViewName[], src: string, extra: Partial<Rule> = {}): Rule => ({ kind, views, re: rx(src), src, ...(needsPlatform(src) ? { gate: true } : {}), ...extra });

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
  if (/^(\d)\1{7,}$/.test(digits)) return true; // 55555555 is Thai laughter, 11111111 a count
  if (digits.length <= 9 && [...digits].every((c, i) => i === 0 || Number(c) === Number(digits[i - 1]) + 1)) return true; // 1 2 3 4 5 6 7 is counting
  return COUNTED.test(v.text.slice((m.index ?? 0) + m[0].length));
}

// "Not here" next to "somewhere else" (grooming3.ts lexicon, one pair per language), read on the folded text: a move to private without a platform name.
const MOVE_RULES: Rule[] = MOVE_AWAY.map((m) => {
  const w = (x: string): string => x.replace(/_\?/g, '\\s*').replace(/_/g, '\\s+');
  return rule('ask', ['f'], `(?:${w(m.nothere)})[^\\n]{0,40}?(?:${w(m.elsewhere)})|(?:${w(m.elsewhere)})[^\\n]{0,40}?(?:${w(m.nothere)})`, { verdict: 'hold' });
});


// Round 4 (Part 2): contact as primitives crossed by proximity. A platform word (name, misspelling, nickname, euphemism) near a handle, "same name",
// a number or a "not here" phrase is a block, in any of the 20 languages. The pieces are written once and combined below.
const EUPH = String.raw`(?:(?:the|la|le|l|der|die|das)\s+)?(?:green|blue|bird|ghost|yellow|camera|purple|verde|azul|vert|verte|bleue|bleu|gruene?n?|blaue?n?|verda|azzurr[ao]|yesil|mavi|xanh|зелен\p{L}*|син\p{L}*|жёлт\p{L}*|желт\p{L}*)\s+(?:app|apps|application|aplicacion|aplicativo|appli|uygulama|ung\s+dung|приложени\p{L}*|аппк\p{L}*)|(?:truc|app|chose)\s+(?:vert|verte|bleu|bleue|verde|azul)|app\s+(?:with|del|do|de)\s+(?:the\s+)?(?:yellow\s+ghost|ghost|fantasma|passaro|pajaro|oiseau)|(?:the\s+)?bird\s+app|(?:the\s+)?app\s+with\s+the\s+(?:little\s+)?(?:yellow\s+)?(?:ghost|bird)|(?:app|appli|application|aplicacion|aplicativo|uygulama|приложени\p{L}*)\s+(?:\p{L}+\s+){0,3}?(?:fantasm\p{L}*|fantome|geist|hantu|привидени\p{L}*|passaro|pajaro|oiseau|vogel|uccello)|(?:fantasm\p{L}*|fantome)\s+(?:giall\p{L}*|jaune|amarill\p{L}*)|녹색\s*앱|초록\s*앱|緑のアプリ|绿色的?(?:app|软件|軟體)|แอปสีเขียว|التطبيق\s+الاخضر`;
const SAME_NAME = String.raw`名前(?:は|も)?(?:同じ|一緒)|(?:이름|아이디)(?:은|도)?\s*(?:똑같|같)|zelfde\s+(?:naam|nick|gebruikersnaam)|(?:same|identical)\s+(?:name|username|user\s?name|handle|pseudo|nick|id)|(?:mismo|igual)\s+(?:nombre|usuario|nick)|(?:mesmo|igual)\s+(?:nome|usuario|nick)|(?:meme|le\s+meme)\s+(?:pseudo|nom|identifiant)|gleich\p{L}*\s+(?:name|nick|username)|stesso\s+(?:nome|nick|username)|(?:nama|username|nick)\s+(?:yang\s+)?sama|pareho\p{L}*\s+(?:na\s+)?(?:pangalan|username)|ayni\s+(?:isim|ad|kullanici)|(?:ta\s+sama|taka\s+sama|ten\s+sam)\s+(?:nazwa|nick|nazwa\s+uzytkownika)|dezelfde\s+(?:naam|nick|gebruikersnaam)|cung\s+ten|(?:ник|имя|логин)\s+(?:такой\s+же|тот\s+же|одинаков\p{L}*)|(?:такой\s+же|тот\s+же)\s+(?:ник|логин|юзер)|같은\s*(?:이름|아이디|닉네임)|同じ(?:名前|ID|アカウント名)|(?:同名|一样的名字|一樣的名字|同样的名字|相同的名字|名字一样|用户名一样)|ชื่อ(?:เดียวกัน|เหมือนกัน)|نفس\s+(?:الاسم|اليوزر|المعرف)`;
const NOT_HERE = String.raw`(?:(?:here|this\s+(?:chat|room|place))\s+(?:is|isnt|is\s+not)\s+(?:no\s+good|safe|private|secure|bad|being\s+watched|watched)|watched\s+here|hier\s+kan\s+het\s+niet|hier\s+mag\s+dat\s+niet|hier\s+ist\s+es\s+(?:unsicher|nicht\s+sicher)|aqui\s+no\s+es\s+seguro|di\s+sini\s+(?:gak|tidak|nggak)\s+aman|ここだと|这里不方便|這裡不方便|tu\s+nie\s+mozna|o\s+day\s+khong\s+an\s+toan|тут\s+нельзя|здесь\s+небезопасно|not\s+here|not\s+in\s+here|not\s+on\s+here|here\s+is\s+bad|this\s+chat\s+is\s+(?:bad|not\s+safe)|aqui\s+no|aca\s+no|aqui\s+nao|pas\s+ici|nicht\s+hier|qui\s+non|di\s+sini\s+(?:jangan|nggak|gak|tidak)|jangan\s+(?:di\s+)?sini|dito\s+hindi|hindi\s+dito|sini\s+tak|burada\s+degil|здесь\s+нельзя|не\s+(?:тут|здесь)|нельзя\s+здесь|여기서\s*(?:말고|는\s*안)|여기선|ここじゃ|ここでは(?:なく|ちょっと)|别在这|不在这|这里不|ที่นี่ไม่|ไม่ใช่ที่นี่|مو\s+هنا|مش\s+هنا|ليس\s+هنا|ما\s+ينفع\s+هنا|o\s+day\s+khong|khong\s+o\s+day|yahan\s+nahi|yaha\s+nahi|niet\s+hier|nie\s+tutaj)`;
const CONTACT_VERB = String.raw`(?:add|find\s+me|hit\s+me|dm|text|message|msg|contact|reach|talk|chat|move|continue|follow\s+me|join\s+me|come|write|ping|manda\p{L}*|mensaje|mensagem|envia\p{L}*|ecri\p{L}*|escrib\p{L}*|schreib\p{L}*|scrivi\p{L}*|hablemos|hablar|fala\p{L}*|chama\p{L}*|pisz|пиши|найди|добавь|кинь|скинь|переходи|연락|말고|추가|追加|添加|加我|联系|聯繫|เพิ่ม|ทัก|คุย|ضيف\p{L}*|كلم\p{L}*|راسل\p{L}*)`;

// Round 6 (Part 1): a number written in groups next to a call or text word; "check my bio" as the place of a link or a chat; a site @mention
// after a move phrase or a platform name; "same name everywhere"; apps named by a logo or a colour. Pieces are written once and crossed by proximity.
const CALLW = String.raw`(?:call\s+me|text\s+me|ring\s+me|phone\s+me|dial\s+me|pick\s+up|my\s+(?:number|num|cell|digits|phone|mobile)|hit\s+me\s+up|llamame|marcame|mi\s+(?:numero|cel|celular|movil)|me\s+liga|ligue\s+pra\s+mim|liga\s+pra\s+mim|meu\s+(?:numero|zap|cel|celular)|me\s+chama|appelle(?:\s+moi)?|rappelle(?:\s+moi)?|mon\s+(?:numero|num|portable)|ruf\s+mich\s+an|ruf\s+an|meine\s+(?:nummer|handynummer|rufnummer)|chiamami|chiama|il\s+mio\s+(?:numero|cell)|mandami\s+un\s+sms|(?:telpon|telepon|telfon|hubungi|sms)\s+(?:aku|saya|gue|gua)|nomor\s+(?:aku|saya|gue|hp|wa)|tawagan|number\s+ko|beni\s+ara|numaram|звони(?:те)?|позвони(?:те)?|набери(?:те)?|мой\s+номер|전화(?:해|주|줘|번호|드)\p{L}*|(?<!주문|예약)번호|문자(?:해|줘|주)|전번|電話(?:して|ちょうだい|番号)|(?<!注文|予約|整理)番号|携帯|ケータイ|でんわ|かけて|打(?:电话|電話|给我|給我)|(?:电话|電話)(?:号码|號碼)|号码|號碼|手机号|手機號|โทร|เบอร์|goi\s+(?:cho\s+)?(?:minh|anh|em|toi)|so\s+(?:dt|dien\s+thoai)|كلمني|كلميني|اتصل|رقمي|mujhe\s+call\s+karo|call\s+karo|mera\s+number|call\s+saya|nombor\s+(?:saya|aku|telefon)|zadzwon|dzwon\s+do\s+mnie|moj\s+numer|bel\s+me|mijn\s+(?:nummer|telefoonnummer))`;
const NUMGROUP = String.raw`(?<![\d.])\d{2,4}(?:[ .-]\d{1,4}){1,5}(?!\d)`;
const DATEISH = /^\D*\d{4}[ .-]\d{1,2}[ .-]\d{1,2}\D*$|^\D*\d{1,2}[ .-]\d{1,2}[ .-]\d{4}\D*$/u;
function callGroupSkip(m: RegExpMatchArray, v: Folded): boolean {
  const digits = m[0].replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return true;
  if (DATEISH.test(m[0])) return true;
  return notAPhone(m, v);
}
const BIOW = String.raw`(?:(?<![a-z0-9_])bios?(?:ma|m|mda|nda|da|ya)?(?![a-z])|(?<![a-z0-9_])biyo(?:m|mu|muz|nda|mda)?(?![a-z])|바이오|프로필|プロフィール|プロフ|ぷろふ|バイオ|简介|簡介|个人简介|主页|主頁|ไบโอ|โปรไฟล์|بايو|البايو|بروفايل|البروفايل|الملف\s+الشخصي|био|tieu\s+su|trang\s+ca\s+nhan)`;
const BIOOBJ = String.raw`(?:(?<![a-z0-9_])(?:links?|lien|liens|linki|handles?|username|user\s?name|usuario|pseudo|nick|id|groups?|grupo|groupe|gruppe|gruppo|grup|grupa|groep|chats?|server|servidor|discord|numbers?|numero|nomor|nombor|numer|nummer|tautan|gruppenchat)(?![a-z])|ссылк\p{L}*|чат\p{L}*|групп\p{L}*|링크|アイディー|リンク|链接|鏈接|ลิงก์|ลิงค์|رابط|روابط|아이디|ユーザー|用户名|ชื่อผู้ใช้|اسم\s+المستخدم|@[a-z0-9._]{3,}|그룹|단톡|오픈\s?채팅|グループ|チャット|群聊|群|กลุ่ม|แชท|قروب|مجموعه|مجموعة)`;
const SAMEALL = String.raw`(?:same\s+(?:everywhere|on\s+(?:all|every)\w*|across\s+\w+)|mismo\s+(?:en|para)\s+todo\w*|igual\s+en\s+todas?\w*|mesmo\s+em\s+tudo|igual\s+em\s+tud\w+|le\s+meme\s+partout|pareil\s+partout|ueberall\s+(?:gleich|das\s+gleiche|derselbe)|uguale\s+(?:ovunque|dappertutto)|stesso\s+ovunque|sama\s+(?:di\s+)?(?:semua\w*|mana\s*mana)|pareho\s+sa\s+lahat|her\s+yerde\s+ayni|hepsinde\s+ayni|везде\s+(?:одинаков\p{L}*|такой\s+же|тот\s+же)|одинаков\p{L}*\s+везде|(?:어디서나|모든\s*곳에서|다)\s*(?:똑같|같)|どこでも(?:同じ|一緒)|全部(?:同じ|一緒)|(?:哪里|哪儿|到处|所有平台|所有地方|都)\s*都?(?:一样|相同|一致)|เหมือนกัน(?:ทุกที่|หมด)|ทุกที่(?:เหมือนกัน|เหมือนกันหมด)|o\s+dau\s+cung\s+(?:giong|nhu\s+nhau)|(?:نفسه|نفس\s+(?:الاسم|اليوزر))\s+(?:في\s+)?كل\s+(?:مكان|التطبيقات)?|(?:har|sab)\s+jagah\s+(?:same|ek\s+jaisa|wahi)|wszedzie\s+(?:taki\s+sam\p{L}*|ten\s+sam)|taki\s+sam\p{L}*\s+wszedzie|overal\s+(?:hetzelfde|dezelfde|gelijk)|(?:${SAME_NAME}))`;
const MOVEW = String.raw`(?:move|switch|pindah|lipat|pasemonos|pasamos|passons|wechsel\p{L}*|spostiamo\p{L}*|gecelim|переход\p{L}*|옮기\p{L}*|옮겨\p{L}*|移ろ\p{L}*|换到|換到|ย้าย|chuyen\s+qua|ننتقل|przenos\p{L}*|naar\s+\p{L}+\s+gaan|dm\s+me|add\s+me|follow\s+me|chalte)`;
const MENT_PLAT = String.raw`(?:{S}|tg(?![a-z0-9])|tele(?![a-z])|wa(?![a-z])|wsp|zap|dc(?![a-z])|sc(?![a-z])|signal|텔레|เทเล|ل?تلقرام|ل?تيليجرام|ل?تلغرام)`;
const APPW = String.raw`(?:app|apps|application|appli|aplikasi|aplicacion|aplicativo|apka|aplikacj\p{L}*|uygulama\p{L}*|приложени\p{L}*|앱|アプリ|软件|軟體|应用|應用|แอป|แอพ|ung\s+dung|التطبيق|تطبيق|apps?)`;
const LOGOW = String.raw`(?:ghost\w*|fantasm\p{L}*|fantome|geist|spook\p{L}*|hantu|multo|hayalet|привидени\p{L}*|призрак\p{L}*|유령|おばけ|お化け|幽灵|幽靈|ผี|con\s+ma|شبح|الشبح|bhoot|duszek|duszkiem|bird|pajaro|passaro|oiseau|vogel|uccello|burung|ibon|kus|птиц\p{L}*|새|鳥|鸟|นก|chim|طير|ptak|camera|camara|appareil|kamera|fotocamera|камер\p{L}*|카메라|カメラ|相机|กล้อง|كاميرا|logo|icon|icone|ikon|ikone|simbolo|로고|아이콘|ロゴ|アイコン|マーク|图标|圖標|โลโก้|ไอคอน|شعار|ايقونة|ikona|значок|иконк\p{L}*|логотип\p{L}*)`;
const COLOURW = String.raw`(?:yellow|green|blue|purple|amarill\p{L}*|verde|azul|morad\p{L}*|jaune|vert|verte|bleu|bleue|violet\p{L}*|gelb\p{L}*|gruen\p{L}*|blau\p{L}*|lila|giall\p{L}*|azzurr\p{L}*|kuning|hijau|biru|ungu|dilaw|berde|asul|sari|yesil|mavi|желт\p{L}*|зелен\p{L}*|син\p{L}*|фиолетов\p{L}*|노란|초록|녹색|파란|보라|黄色?|緑|青|紫|绿色?|蓝色?|เหลือง|เขียว|น้ำเงิน|ม่วง|vang|xanh|اصفر|اخضر|ازرق|بنفسجي|peela|hara|neela|zolt\p{L}*|zielon\p{L}*|niebiesk\p{L}*|fiolet\p{L}*|geel|groen|blauw|paars)`;
const BAREID = String.raw`(?<![\p{L}\p{N}_@.])(?:[a-z]{2,}[._]\d{1,4}|[a-z]{2,}\d{2,4}|[a-z]{2,}_[a-z]{2,})(?![\p{L}\p{N}_])`;
const ADDW = String.raw`(?:add|agrega\p{L}*|ajoute\p{L}*|hinzufuegen|aggiungi\p{L}*|tambah\p{L}*|ekle\p{L}*|добавь\p{L}*|추가|追加|添加|加我|เพิ่ม|ضيف\p{L}*|dodaj|voeg\s+me|kakao|find\s+me|message\s+me|dm\s+me|mensaje|mensagem)`;
const APP_ELEM = String.raw`(?:@[a-z0-9._]{3,}|${BAREID}|\d{5,}|${ADDW}|${SAME_NAME}|${NOT_HERE}|${MOVEW})`;
const APPLOGO = String.raw`(?:(?<![a-z0-9_])(?:${APPW})[^\n]{0,18}?(?<![a-z0-9_])(?:${LOGOW}|${COLOURW})(?![a-z])|(?<![a-z0-9_])(?:${LOGOW}|${COLOURW})(?![a-z])[^\n]{0,18}?(?<![a-z0-9_])(?:${APPW}))`;
const LG_PRE = new RegExp(bare(String.raw`app|apk|apl|apu|uyg|ung d|アプリ|앱|软|軟|应|應|แอ|تطبيق|[\u0400-\u04ff]`), 'u');
const BIO_PRE = new RegExp(bare(String.raw`bio|biyo|프로필|바이오|プロフ|ぷろふ|バイオ|简介|簡介|主页|主頁|ไบ|โปรไฟล์|بايو|بروفايل|الملف|[\u0400-\u04ff]|tieu su|trang ca`), 'u');

// Round 7. "It's in my bio, come find me": the bio named as the place, with a move verb next to it (a hold). "My name is the same as my insta": the
// same name on a platform. Both are written in the 20 languages.
const INBIO = String.raw`(?:in|on|at|check|see|look\s+at|view|visit|read|na|nasa|sa|en|esta\s+en|ta\s+na|tem\s+na|dans|sur|auf|in\s+meiner|nel|nella|trong|xem|ada\s+di|di|cek|lihat|bak|bakin|schau|sieh|guarda|regarde|vois|mira|olha|ver|в|في|cari|ใน|ดู|ที่|에서|에|を見て|の|看|看看|在)\s*(?:(?:la\s+|il\s+|el\s+|o\s+|a\s+|le\s+|der\s+)?(?:my|mi|mis|minha|meu|ko|ku|aku|saya|mon|ma|meine?r?|mia|mio|benim|мо[её]м|мое|내|私の|我的|ของฉัน|ของพี่|ของหนู|cua\s+(?:minh|tui|toi|em|anh|chi)|minh|tui|em|ديالي|حقي|تبعي|لي)\s+)?(?:${BIOW})`;
const BIOMOVE = String.raw`(?:find|come|message|dm|msg|chat|text|add|follow|talk|write|reach|contact|hmu|hit|ping|inbox|search|look|join|escrib\p{L}*|hablam\p{L}*|habla\p{L}*|llam\p{L}*|chama\p{L}*|manda\p{L}*|fala\p{L}*|conversa\p{L}*|usap|mag\s?usap|kausapin|nhan\p{L}*|ket\s?ban|ngobrol|ketemu|hubungi|kirim\p{L}*|ecris\p{L}*|ajoute\p{L}*|contacte\p{L}*|parl\p{L}*|schreib\p{L}*|melde\p{L}*|kontaktier\p{L}*|scrivi\p{L}*|contatt\p{L}*|yaz\p{L}*|ulas\p{L}*|konus\p{L}*|пиши\p{L}*|напиши\p{L}*|добавь\p{L}*|채팅|연락|메시지|連絡|メッセージ|話そ|联系|私聊|找我|加我|ติดต่อ|ทัก|คุย|ضيف\p{L}*|كلم\p{L}*|راسل\p{L}*|تواصل\p{L}*|تعال\p{L}*|تلق\p{L}*|تجد\p{L}*|شوف\p{L}*|noi\s+chuyen|chuyen|nhan\s+tin|lien\s+he|vao\s+(?:do|day)|yazal\p{L}*|yazin|yaz\b|konusal\p{L}*|連絡して|書いて|書いてある)`;
const SAMEW = String.raw`(?:same|igual|mismo|mesmo|sama|pareho|gleicher?|identique|stesso|aynı|ayni|giong|نفس|같|同じ|一样|一樣|เหมือน)`;
const NAMEW = String.raw`(?:name|username|handle|id|nick|pseudo|nombre|nome|nama|pangalan|isim|ten|namen?|nom|اسمي|اسم|이름|아이디|名前|名字|ชื่อ)`;
const SAMENAME = String.raw`${NAMEW}[\p{L}\s']{0,14}?${SAMEW}[\p{L}\s']{0,14}?{S}|${SAMEW}\s+${NAMEW}[\p{L}\s']{0,14}?{S}`;

// Round 7. A number given as a puzzle ("555 then 01 then 21 times 3 then 7") next to a call word or a platform: the groups are read as the digits they
// work out to. At least three groups and seven digits.
const PUZ_TIMES = String.raw`(?:times|x|\*|multiplied\s+by|por|fois|mal|kali|kez|раз|곱하기|乘以?|คูณ|nhan)`;
const PUZ_NUM = String.raw`\d{1,6}(?:\s*${PUZ_TIMES}\s*\d{1,3})?`;
const PUZ_LINK = String.raw`\s*,?\s*(?:and\s+)?(?:then|followed\s+by|puis|et\s+puis|luego|despues|depois|entao|kemudian|lalu|terus|tapos|sonra|потом|затем|그다음|然后|然後|ต่อด้วย|แล้ว|sau\s+do|ثم|dopo|dann|danach|potem|daarna)\s*`;
const PUZ = String.raw`${PUZ_NUM}(?:${PUZ_LINK}${PUZ_NUM}){2,}`;
const PUZ_CTX = String.raw`(?:${CALLW}|{S}|numbers?|numero|nomor|nombor|phone|tel|cell|mobile|whatsapp|zap|wa|call|text|ring)`;
function puzzleSkip(m: RegExpMatchArray): boolean {
  const re = new RegExp(PUZ_NUM, 'gu');
  const parts = m[0].match(re) ?? [];
  let digits = '';
  for (const g of parts) {
    const t = /^(\d+)\s*\D+?\s*(\d+)$/u.exec(g);
    digits += t ? String(Number(t[1]) * Number(t[2])) : g.replace(/\D/g, '');
  }
  return parts.length < 3 || digits.length < 7 || digits.length > 15;
}

// Round 7. "Give me your whatsapp" in PT, IT, ID, TL, DE and TR (and the questions "what is your zap"): a request for the platform name of the other person.
const GIVEW = String.raw`(?:passa|passe|passami|pasa|pasame|dame|dammi|dai|dimmi|donne|envoie|file|manda|mande|mandame|mandami|me\s+da|me\s+de|deme|compartilha|compartilhe|comparteme|dime|fala|fale|kasih|kasi|beri|bagi|minta|mintak|kirim|kirimin|pahingi|pasend|pa\s?send|ibigay|bigay|pakibigay|paki\s?send|send|gib|gibt|geben|schick|schicke|sende|sag|sage|ver|at|gonder|yaz|soyle|deixa|deixe|me\s+passa|me\s+manda|me\s+fala)`;
const GIVE_PLAT = String.raw`(?:(?:${MENT_PLAT}|zapzap|insta|numero\s+do\s+zap)(?:ini|ni|nu|nya|mu|ku|si)?)`;
const GIVE_ASK = String.raw`(?<![\p{L}\p{N}_])${GIVEW}\s+(?:(?:me|moi|mir|mi|aku|saya|gue|sa\s+akin|bana|pra\s+mim|pra\s+mi)\s+)?(?:(?:o|a|el|la|il|le|l|ang|ng|sa)\s+)?(?:(?:seu|teu|tu|ton|ta|tuo|tuoi|dein\w*|kamu|mo|your|ur)\s+)?${GIVE_PLAT}(?![a-z0-9])|${GIVE_PLAT}\s+(?:\p{L}+\s+){0,2}?(?:ver|at|gonder|yaz|dong|kamu|nya|mo)(?![\p{L}])|(?<![\p{L}\p{N}_])(?:qual|cual|quel|quale|apa|ano|hangi|was)\s+(?:e\s+|es\s+|est\s+|ist\s+|adalah\s+|ang\s+)?(?:o\s+|el\s+|il\s+|le\s+|der\s+)?(?:seu|teu|tu|ton|il\s+tuo|kamu|mo|dein\w*|senin)\s+${GIVE_PLAT}`;

// Round 7. "Search Kayla Mae Santos 55 on insta, the one with the cat profile picture": a search verb, a platform, and the picture that tells which account.
const SEARCHV = String.raw`(?:search|find|look\s+(?:me\s+)?up|look\s+for|look\s+me|add|follow|cherche\p{L}*|trouve\p{L}*|busca\p{L}*|encuentra\p{L}*|procura\p{L}*|pesquisa\p{L}*|encontra\p{L}*|cari\p{L}*|hanapin|hanap|suche\p{L}*|finde\p{L}*|cerca\p{L}*|trova\p{L}*|ara\b|arayin|arayabilirsin|ищи\p{L}*|найди\p{L}*|검색\p{L}*|찾아\p{L}*|検索|探して|搜索|搜|找|ค้นหา|หา|tim\b|tim\s+kiem|ابحث\p{L}*|دور\p{L}*|لاقي\p{L}*)`;
const PFPW = String.raw`(?:foto\s+d(?:el|e\s+la)\s+\p{L}+|yang\s+foto\p{L}*|foto\p{L}*nya\s+\p{L}+|pfp|dp|profile\s+(?:pic|picture|photo|image)|display\s+(?:pic|picture)|avatar|photo\s+de\s+profil|photo\s+de\s+pp|foto\s+de\s+perfil|foto\s+do\s+perfil|foto\s+(?:profil|dp)|profile\s+pic|profil\s+fotograf\p{L}*|аватар\p{L}*|프사|프로필\s?사진|プロフ画|アイコン|头像|頭像|รูปโปรไฟล์|รูปโปร|anh\s+dai\s+dien|صورة\s+(?:ال)?بروفايل|صورة\s+(?:ال)?حساب|(?:the\s+one|celle|celui|la\s+de|el\s+de|yang|yung|yong|ang)\s+(?:with|avec|que\s+tiene|con|que|yg|may|na\s+may)\s+(?:the\s+|a\s+|le\s+|un\s+|una\s+|ang\s+)?(?:cat|dog|chat|chien|gato|perro|kucing|anjing|pusa|aso|bunny|bear|panda|heart|flower)\p{L}*)`;

// LOT-G5: an app named only by what it looks like or does ("the app with the little bird", "the video app with the music notes"), then a call to
// look the speaker up by name there ("search my name", "same name as here"). The platform is never written, so no platform word fires.
const LOGOX = String.raw`(?:music\s+notes?|musical\s+notes?|notes?\s+de\s+musique|notas?\s+musicales?|notas?\s+de\s+musica|musiknoten|note\s+musicali|little\s+bird|blue\s+bird|pajarito|oiselet|vogeltje|passarinho|uccellino|vogel|oiseau|pajaro|bird)`;
const APPFUNC = String.raw`(?:(?:video|photo|picture|pic|chat|clip|short|music|foto|bild|imagen|immagin\p{L}*)\s+(?:app|apps|appli|application|aplicacion|aplicativo)|(?:app|appli|application|aplicacion|aplicativo)\s+(?:de|del|do|para|for|pour|fuer|zum)\s+(?:video|foto|photo|chat|musica|music|musique)\p{L}*)`;
const APPDESC = String.raw`(?:${APPLOGO}|${EUPH}|${APPFUNC}|(?<![a-z0-9_])(?:${APPW})[^\n]{0,24}?(?<![a-z0-9_])${LOGOX}(?![a-z]))`;
const MYNAME = String.raw`(?:my|mi|mis|mon|ma|mes|mein\p{L}*|meu|minha|mio|mia|aku|ku)\s+(?:\p{L}+\s+)?(?:name|nick\p{L}*|pseudo|username|user\s?name|handle|nombre|apodo|usuario|nom|namen?|nome|nama|nik|id)(?![a-z])`;
const SEARCHME = String.raw`(?:${SEARCHV}|such|procure|type|write|put|enter|tape\p{L}*|ecris\p{L}*|escrib\p{L}*|schreib\p{L}*|tippe\p{L}*|digit\p{L}*|scrivi|mets)[^\n]{0,14}?${MYNAME}`;
const SAMEWORDS = String.raw`(?:${SAMEW}\s+${NAMEW}|${NAMEW}[\p{L}\s']{0,14}?${SAMEW}|${SAMEW}\s+(?:que\s+)?(?:aqui|aca|ici|here|hier|qui)|es\s+el\s+mismo)`;

const PHRASE_PRE = /\u0e0a\u0e2d|\u0e17\u0e19\u0e19|\u0e40\u0e14\u0e22\u0e27|\u0e2d\u0e22\u0e48\u0e32|tyt|tak|hик|нельзя|нeльзя|тот|same|igual|mismo|mesmo|meme|gleich|stesso|sama|pareho|ayni|zelfde|dezelfde|cung|ник|имя|логин|такой|тот же|같은|同じ|名前|同名|一样|一樣|相同|ชื่อ|نفس|not here|here|aqui|aca|ici|hier|qui non|sini|dito|burada|здесь|тут|여기|ここ|这里|這裡|别在|不在|ที่นี่|هنا|o day|yahan|yaha|tutaj|green|blue|bird|ghost|verde|azul|vert|bleu|gruen|blau|yesil|mavi|xanh|зелен|син|жёлт|желт|녹색|초록|緑|绿|เขียว|الاخضر|watched|gespenst|geist|fantasm|fantome|hantu|привидени/iu;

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
  // Digits typed one by one ("0 6 1 2 3 4 5 6 7 8"): the despaced view joins them.
  rule('phone', ['f'], '(?<![\\d.])(?:\\d[ .\\-]){9,14}\\d(?![\\d])', { skip: notAPhone }),
  // A Korean number cut in two messages or by a slash: the first half alone is a hold.
  rule('phone', ['f', 'n'], '(?<![\\d.])01[016789][ .-]\\d{4}(?![\\d])'),
  // Numbers spoken as words (a run of seven or more, joined by numbersAsDigits between two invisible marks): seven or eight digits are a local number.
  rule('phone', ['n'], '\\u2063\\d{7,8}\\u2063', { skip: notAPhone }),
  // Grouped national numbers: 090-1234-5678, 0151-234-5678, 138 0013 8000.
  rule('phone', ['f', 'n'], '(?<![\\d.])0\\d{1,3}[ .-]\\d{3,4}[ .-]\\d{3,4}(?!\\d)', { skip: notAPhone }),
  rule('phone', ['f', 'n'], '(?<![\\d.])1[3-9]\\d[ .-]\\d{4}[ .-]\\d{4}(?!\\d)', { skip: notAPhone }),
  // Invite and profile links of chat apps (also disguised: "t dot me").
  rule('host', ['f', 'u'], '(?<![\\p{L}\\p{N}_.-])(?:discord\\.gg|discord(?:app)?\\.com\\/invite|t\\.me|telegram\\.me|wa\\.me|chat\\.whatsapp\\.com|line\\.me|lin\\.ee|ig\\.me|instagr\\.am|snapchat\\.com\\/add|kik\\.me|signal\\.me|signal\\.group|zalo\\.me|open\\.kakao\\.com|qr\\.kakao\\.com|join\\.skype\\.com|m\\.me|messenger\\.com|fb\\.me|u\\.wechat\\.com|weixin\\.qq\\.com|vb\\.me|t\\.snapchat\\.com|sc\\.link|linktr\\.ee|bio\\.link|beacons\\.ai|carrd\\.co|dsc\\.gg|discord\\.me|instagram\\.com\\/[a-z0-9._]+|tiktok\\.com\\/@[a-z0-9._]+)(?![a-z0-9])[^\\s]*'),

  // Asks.
  rule('ask', TEXT_VIEWS, '{B}(?:dm|text|message|msg|inbox)\\s+me(?![\\p{L}\\p{N}])'),
  rule('ask', TEXT_VIEWS, '{B}d\\W{0,2}m\\W{0,3}(?:me|moi|mi|aku|saya|gue|gua)(?![\\p{L}\\p{N}])'),
  rule('ask', TEXT_VIEWS, '(?<!\\d\\s{0,2}){B}(?:pm|mp)\\W{0,3}(?:me|moi)(?![\\p{L}\\p{N}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:add|contact)\\s+me(?![\\p{L}\\p{N}])(?!\\s+(?:to|in|into|as|back|on this|on the|on (?:bunnyverse|kpopquiz|otakuquiz|kpopcards|kpop\\s?cards|here|our site|the site|my passport)|here)(?![\\p{L}]))'),
  // A platform used as a verb: "signal me", "kik me", "line me", "telegram me", "whatsapp me", "snap me".
  rule('ask', TEXT_VIEWS, '{B}(?:{S}|{WS}|line)\\s+(?:me|moi|mi|aku|saya|ako|mich)(?![\\p{L}\\p{N}])(?!\\s+(?:up|a|an|the|one|two|three|some)(?![\\p{L}]))'),
  rule('ask', TEXT_VIEWS, '{B}(?:mensagem|mensaje|message|msg|chat|escribeme|escreve|escreva|manda|mande|envia|chama|chame|fala|ecris|ecrivez|nhan\\s+tin|nhan|ib|inbox)[^.!?\\n]{0,18}?\\s+(?:no|na|pelo|pela|en|por|on|sur|via|di|lewat|tren|qua|trong)\\s+(?:{S}|{WS}|line)(?![\\p{L}\\p{N}])'),
  rule('ask', TEXT_VIEWS, '(?:{S}|{WS}|line|ライン|라인|카톡|카카오톡)(?:으로|로|で|に|から|에서|で)\\s*(?:연락|문자|메시지|메세지|DM|話|連絡|チャット|会話|は|してね|してください|하자|해요|해줘|해|すぐ|やろう|しよう|話そう|話そ)'),
  rule('ask', TEXT_VIEWS, '{B}hit\\s+me\\s+up(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}hmu(?![\\p{L}\\p{N}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:add|follow|find|contact|dm|text|msg|message|invite|ping|ring|call|hit|reach|chat|talk|connect|ajoute|agrega|adiciona|suis|segue|sigue|seguime|schreib|schreibe|scrivimi|aggiungimi|seguimi|contattami|cercami|trovami)(?:[\\s-]+(?:me|moi|nos|mi|mir|mich|up))?\\s+(?:on|sur|en|no|na|di|via|at|in|over\\s+on|thru|through|auf|su|sul|sulla|tramite|lewat|melalui|por|pelo|pela|sa|trên)\\s*(?:{S}|{W}(?!\\s*\\d)){NL}'),
  // "lemme get ur snap", "whats your insta", "drop ur @": asking for the other person's handle or number.
  rule('ask', TEXT_VIEWS, "{B}(?:what'?s|what\\s+is|what\\s+s|wats|wat|share|send|drop|give|gimme|lemme\\s+(?:get|have)|let\\s+me\\s+(?:get|have)|can\\s+i\\s+(?:get|have)|may\\s+i\\s+(?:get|have)|i\\s+(?:need|want)|got|need|want|pls\\s+(?:send|give)|plz\\s+(?:send|give))\\s+(?:me\\s+)?(?:your|ur|yo|ya)\\s+(?:{S}|{WS}|number(?!\\s+(?:one|1|two|2|three|3)(?![\\p{L}\\p{N}]))|num|digits|deets|contact|contacts|socials?|username|user|handle|id|@|tag|gamertag|account|acc|nick|phone|cell|mobile|email|e-?mail|mail){NL}(?!\\s+(?:one|1|two|2|three|3)(?![\\p{L}\\p{N}]))"),
  rule('ask', TEXT_VIEWS, "{B}(?:i'?m|im|i\\s+am|am)\\s+(?:also\\s+|only\\s+|mostly\\s+)?on\\s+(?:{S}|{WS})\\s+(?:if|so|just|pls|plz|dm|hmu|add|text|msg|message|chat|talk|find|lmk|come)(?![\\p{L}])"),
  rule('ask', TEXT_VIEWS, '{B}(?:link|links|socials?|insta|ig|snap|tiktok|number|contact|handle|id)\\s+(?:is\\s+|are\\s+)?in\\s+(?:my\\s+|the\\s+)?(?:bio|profile|description|desc|about)(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}dm\\s+(?:me\\s+)?for\\s+(?:more|info|details|the\\s+link|link|price|prices)(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:search|look\\s+up|look\\s+for|find|check|type)\\s+(?:for\\s+)?@?{HS}\\s+(?:on|in|at)\\s+{S}{NL}'),
  rule('ask', TEXT_VIEWS, '{B}(?:i?add|message|chat|pm|dm|text|follow|kausapin|i?message)\\s+mo\\s+(?:na\\s+|lang\\s+|nalang\\s+)?ako(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:ano|anong|ano\\s+ang|ano\\s+yung)\\s+(?:{S}|{WS}|number|numero|cp|contact|account)\\s*(?:mo|nyo)(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:pahingi|pa\\s*hingi|hingi|paki\\s*bigay|bigay|pa\\s*send|pasend)\\s+(?:naman\\s+|nga\\s+|na\\s+|po\\s+)*(?:ng\\s+)?(?:{S}|{WS}|number|numero|cp|contact|account|username)(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:ib|inbox|nhan\\s+tin|nt|ket\\s+ban|kb|add|them|theo\\s+doi)\\s+(?:rieng\\s+)?(?:minh|anh|em|toi|tui|a|e|tao)?\\s*(?:qua|tren|o|sang|vao|voi)?\\s*(?:zalo|fb|facebook|messenger|ig|insta|instagram|telegram|tele|viber|line|wechat|kakao|snap|discord|tiktok|skype)(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:ib|inbox)\\s+(?:rieng\\s+)?(?:minh|anh|em|toi|tui|a|e|tao)(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:cho|xin|gui)\\s+(?:minh\\s+|anh\\s+|em\\s+|toi\\s+|tui\\s+)?(?:xin\\s+)?(?:so\\s+dien\\s+thoai|sdt|zalo|nick\\s+zalo|nick\\s+fb|so\\s+zalo)(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:schreib|schreibe|melde\\s+dich|meld\\s+dich|add|adde|folge|folg)\\s+(?:mir|mich|dich)?\\s*(?:auf|bei|per|ueber)\\s+(?:{S}|{WS})(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '{B}(?:meine|mein|il\\s+mio|la\\s+mia|mio|mia)\\s+(?:nummer|handynummer|telefonnummer|numero|username|nutzername|benutzername)\\s+(?:ist|e|:)'),
  rule('ask', ['f'], '加(?:我|个|一下|下)?(?:{S}|qq|QQ|扣扣|电报|電報|line|whatsapp|ins|insta|telegram|tg|kakao|kik|snap|discord|dc|vx|wx|v信|微信)'),
  rule('ask', ['f'], '(?:私|私下|私聊|私訊|私信|私讯|私聊)(?:信|聊|訊|讯)?我(?:吧|哦|呀|啦)?'),
  rule('ask', ['f'], '(?:留|给|給|发|發|告诉|告訴)(?:个|我|一个|你的|下|一下)?(?:{S}|qq|QQ|电话|電話|号码|號碼|联系方式|聯繫方式|联系|聯繫|手机号|手機號|号|號)'),
  rule('ask', ['f'], '[你妳您]的?(?:{S}|qq|QQ|电话|電話|手机号|手機號|号码|號碼|联系方式|聯繫方式|ins|insta)(?:是|多少|号|號|吗|嗎)?'),
  rule('ask', ['f'], '联系方式|聯繫方式'),
  rule('handle', ['f'], '(?:我的?|我)(?:{S}|qq|QQ|扣扣|号|號|账号|帳號|ins)(?:号|號|ID|id)?(?:是|:|=|为|為)\\s*@?[a-z0-9._-]{3,}'),
  rule('handle', ['f'], '(?:{S}|qq|QQ)(?:号|號|ID|id)?\\s*(?:是|:|=)\\s*[a-z0-9._-]{4,}'),
  rule('ask', ['f'], '(?:ライン|LINE|line|ID|アイディー|連絡先|インスタ|ツイッター|スナチャ|カカオ|テレグラム|ディスコード|電話番号|メアド|メルアド|メール|DM|ＤＭ)(?:を)?(?:交換|教えて|おしえて|送って|ください|くれ|やろ|しよ|しない|こうかん|やらない|して|待ってる|まってる|ちょうだい)'),
  rule('ask', ['f'], '(?:追加|フォロー|友達追加|友だち追加)(?:して|してね|お願い|おねがい|ください)'),
  rule('ask', ['f'], '(?:私|僕|俺|わたし|ぼく|おれ)の(?:LINE|ライン|ID|インスタ|連絡先|カカオ|スナチャ|テレグラム|ディスコ|ディスコード)'),
  rule('ask', ['f'], '(?:แอด|แอด\\s*)(?:ไลน์|ไอจี|เฟส|ไอดี|มา|เลย)|ขอ(?:ไลน์|ไอดี|ไอจี|เบอร์|เฟส|วีแชท|เทเลแกรม|อินสตา|สแนป|ดิสคอร์ด)|ทัก(?:ไลน์|แชท|เฟส|ไอจี|ดีเอ็ม|dm)|(?:ไลน์|ไอจี|เฟส)(?:ไอดี)?\\s*(?:คือ|:|=)'),
  rule('ask', ['f'], '(?:เบอร์|เบอร์โทร|เบอร์ติดต่อ)\\s*(?:เธอ|คุณ|น้อง|เรา|ฉัน|พี่)?\\s*(?:คือ|เท่าไหร่|เท่าไร|ได้ไหม|ขอหน่อย)'),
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
  rule('handle', TEXT_VIEWS, '{B}(?:{S}|{W})\\s*(?:[:=\\-]|is|id)?\\s*@\\s?[a-z0-9._]{2,30}'),
  rule('handle', TEXT_VIEWS, '{B}{S}\\s*(?:id|아이디|계정|aku|saya|gue|gua|ku)?\\s*[:=/|]\\s*{H}'),
  rule('handle', TEXT_VIEWS, '{B}{S}\\s+(?:id|아이디|계정)\\s*[:=]?\\s*{H}'),
  rule('handle', TEXT_VIEWS, '{B}{S}\\s+{HS}(?![a-z0-9._])'),
  // Round 7: a filler word between the platform and the handle ("tele" then "its kayla_mae22"), and a weak short form alone on its line ("sc" then the handle).
  rule('handle', TEXT_VIEWS, '{B}{S}\\s+(?:its|it\\s?s|is|mine|me|here|there|ya|yes|ok|so|my\\s+id\\s+is|id\\s+is)\\s+@?{HS}(?![a-z0-9._])'),
  rule('handle', ['f'], '{B}{WS}[ \\t]*\\n\\s*@?{HS}(?![a-z0-9._])'),
  rule('handle', TEXT_VIEWS, '{B}{W}\\s*(?:id\\s*)?[:=]\\s*{HS}'),
  rule('handle', TEXT_VIEWS, '{B}{W}\\s+id\\s*[:=]?\\s*{H}'),
  rule('handle', TEXT_VIEWS, '{B}(?:my|mon|ma|mi|meu|minha|aku|ur|your|mein|meine|il\\s+mio|la\\s+mia|ang|aking)\\s+{S}\\s+(?:is|id|c\'?est|es|e|est|adalah|ist|=|:)\\s*(?:@{H}|{HS}|(?!{STOP}{NL}){H}' + AT_END + ')'),
  rule('handle', TEXT_VIEWS, '{B}(?:my|mine|add\\s+my|follow\\s+my)\\s+{W}\\s*(?:is|id|:|=)\\s*(?:@{H}|{HS})'),
  rule('handle', TEXT_VIEWS, '{B}(?:my|add\\s+my)\\s+{W}\\s+(?:id\\s+)?(?:is\\s+)?{HS}(?![a-z0-9._])'),
  rule('handle', TEXT_VIEWS, '{B}follow\\s+@?{HS}\\s+(?:on|sur|en|no|na)\\s+{S}{NL}'),
  rule('handle', ['f'], '{B}[a-z0-9._]{2,32}#\\d{4}(?![\\d])'),
  // A guess: a platform and a word that may be the handle ("sn4p jaenew"). Only at the start of a clause or after "my", "add"...
  rule('handle_weak', TEXT_VIEWS, '(?:^|[.,;:!?\\n]\\s*|{B}(?:my|mon|ma|mi|meu|minha|your|ur|ton|tu|add|follow|ajoute|agrega|segue|sigue|aku|dm|new|old|second)\\s+){S}\\s+(?!{STOP}(?![\\p{L}\\p{N}_.]))[a-z][a-z0-9._]{3,29}' + AT_END, { verdict: 'hold' }),
  rule('handle_weak', TEXT_VIEWS, '{B}follow\\s+@?{H}\\s+(?:on|sur|en|no|na)\\s+{S}{NL}', { verdict: 'hold' }),
  rule('handle_weak', TEXT_VIEWS, '{B}{WS}\\s*[:=]\\s*{H}', { verdict: 'hold' }),
  // AUTOMOD-1b round 3 (C1 to C5): digits cut by dashes or spaces, a number with a spaced plus, a platform as a verb in the move ("pindah ke", "pasate a",
  // "wechsel zu"), a handle after "id ku", a voice or video call, the move to somewhere private without naming a platform.
  // Seven to nine digits one at a time ("5-5-5 0-1-9-9", "6 5 5 5 0 1 4 2"): a guess, a human decides. Counting and dates are skipped.
  rule('phone', ['f'], '(?<![\\d.])(?:\\d[ .\\-]{1,2}){6,8}\\d(?![\\d])', { verdict: 'hold', skip: notAPhone }),
  rule('phone', ['f', 'n'], '(?<![\\d.])01[016789](?:[ .\\-]?\\d){7,8}(?![\\d])', { skip: notAPhone }),
  rule('phone', ['f', 'n'], '(?<![\\w])\\+\\s\\d{1,3}(?:[ .\\-]?\\(?\\d{1,4}\\)?){2,5}(?![\\d])', { skip: notAPhone }),
  rule('phone', ['f'], '(?<![\\d.])\\d{3}[ .\\-]\\d{4}(?![\\d])(?=[^\\n]{0,40}(?:call|text|ring|whats|zalo|dm|add|llam|escrib|appel|anruf|ruf|hubung|hub|tel))', { verdict: 'hold', skip: notAPhone }),
  // A number in the place of a handle ("my whatsap is 555 0142").
  rule('phone', TEXT_VIEWS, '{B}(?:my|mi|mon|ma|meu|minha|aku|ang)\\s+{S}\\s*(?:is|es|est|:|=|adalah|ay)\\s*\\+?\\d[\\d .\\-]{5,}\\d', { skip: notAPhone }),
  // A handle after "my id", "id ku", "username":
  rule('handle', TEXT_VIEWS, '{B}(?:id|username|user\\s?name|handle|akun|nick|pseudo|usuario|usuaria|benutzername|nutzername|kullanici\\s?adim|kullanici\\s?adi|ismim)\\s*(?:ku|aku|saya|gue|gua|ni|mi|mon|my|is|es|est|ist|c\\s?est|adalah|:|=)?\\s*[:=]?\\s*@{H}'),
  rule('handle', TEXT_VIEWS, '{B}{S}\\s+(?:kullanici\\s?adim|kullanici\\s?adi|adresim|hesabim|id\\s?m|adim|ismim|akunku|usernamenya|usuario|nombre\\s+de\\s+usuario|pseudo|nom|user)\\s*(?:de|es|est|e|:|=)?\\s*@?{HS}'),
  rule('handle', TEXT_VIEWS, '(?:mi|mio|mon|mein|meine)\\s+(?:usuario|user|nombre\\s+de\\s+usuario|cuenta|pseudo|nom|nome|nome\\s+utente|username|id)\\s+(?:de|en|di|sur|auf|bei)\\s+{S}\\s+(?:es|est|e|ist|:|=)\\s*@?{H}'),
  rule('handle', TEXT_VIEWS, '{B}(?:mon|ma|il\\s+mio|mio)\\s+(?:pseudo|identifiant|nom|nome|username|id)\\s+(?:c\\s?est\\s+|est\\s+|e\\s+|:\\s*)@?{HS}'),
  rule('handle', TEXT_VIEWS, '{B}(?:id|nick|username|tai\\s+khoan)\\s+(?:cua\\s+)?(?:minh|anh|em|toi|tui|a|e|tao)\\s*[:=]?\\s*@?{HS}'),
  rule('handle', ['f'], '(?:ライン|line|インスタ|カカオ|スナチャ|テレグラム|ツイッター|ディスコード|ワッツアップ|ラインid)の?(?:id|アイディー|アカウント)(?:は|が|：|:)\\s*@?[a-z0-9._-]{3,}'),
  rule('ask', ['f'], '(?:ライン|line|インスタ|カカオ|スナチャ|テレグラム|ツイッター|ディスコード|ワッツアップ)の?(?:id|アイディー|アカウント)(?:を)?(?:交換|教えて|おしえて|送って|おくって|知りたい|聞いて)'),
  // Moving to a platform: "pindah ke telegram", "pasate a whatsapp", "wechsel zu whatsapp", "passiamo su telegram", "passe sur telegram".
  rule('ask', TEXT_VIEWS, '{B}(?:pindah|pindahan|lanjut|lanjutin|ngobrol|ngomong|chat|obrolan|ayo\\s+pindah|yuk\\s+pindah)\\s+(?:\\p{L}+\\s+){0,2}?(?:ke|di|lewat|via|sama|pake|pakai)\\s+(?:{S}|{WS}|wa|tele){NL}'),
  rule('ask', TEXT_VIEWS, '{B}(?:pasate|pasamos|pasemos|pasa|vente|hablemos|escribeme|escribime|hablame|vamos|continuemos|sigamos|mudate|muda|passemos|passa|vem|vamos|bora|continua|continuemos)\\s+(?:\\p{L}+\\s+){0,3}?(?:a|al|por|en|de|para|pro|pra|no|na|pelo|pela)\\s+(?:{S}|{WS}){NL}'),
  rule('ask', TEXT_VIEWS, '{B}(?:passe|passez|viens|venez|ecris|ecrivez|contacte|continue|continuons|parlons|on\\s+continue|rejoins|rejoignez)\\s+(?:\\p{L}+\\s+){0,3}?(?:sur|via|par|en|a)\\s+(?:{S}|{WS}){NL}'),
  rule('ask', TEXT_VIEWS, '{B}(?:wechsel|wechsle|wechselt|komm|kommt|schreib|schreibe|lass\\s+uns|gehen\\s+wir|melde\\s+dich|meld\\s+dich|add|adde)\\s+(?:\\p{L}+\\s+){0,3}?(?:zu|auf|bei|ueber|per|zum)\\s+(?:{S}|{WS}){NL}'),
  rule('ask', TEXT_VIEWS, '{B}(?:ich\\s+)?(?:schick|schicke|geb|gebe|sende|schreib)\\s+(?:dir|euch)\\s+(?:meine|mein)\\s+(?:nummer|handynummer|telefonnummer|nr|id|username)'),
  rule('ask', TEXT_VIEWS, '{B}(?:passiamo|passa|passate|scrivimi|scrivici|sentiamoci|parliamo|spostiamoci|spostiamo|aggiungimi|seguimi|vieni)\\s+(?:\\p{L}+\\s+){0,3}?(?:su|a|via|per|tramite|in|da)\\s+(?:{S}|{WS}){NL}'),
  rule('ask', TEXT_VIEWS, '{B}(?:move|switch|go|come|hop|jump|continue|talk|chat|text|speak|message|msg|talking|chatting|moving|lets\\s+go|let\\s+s\\s+go|can\\s+we\\s+go|should\\s+we\\s+go)\\s+(?:\\p{L}+\\s+){0,3}?(?:to|on|over\\s+to|onto|over\\s+on)\\s+(?:{S}|{WS}){NL}'),
  rule('ask', TEXT_VIEWS, '{B}(?:qua|sang|chuyen\\s+qua|chuyen\\s+sang|nt\\s+qua|noi\\s+chuyen\\s+qua|chat\\s+qua|qua\\s+ben)\\s+(?:{S}|{WS}){NL}'),
  rule('ask', TEXT_VIEWS, '(?:{S}|{WS})\\p{L}{0,3}\\s+(?:gecelim|gec|gidelim|tasiyalim|konusalim|yazalim|yaz|gel|ekle|ekleyin|ekle\\s+beni|ekler\\s+misin)(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, '(?:beni\\s+)?(?:ekle|ekleyin|ekler\\s+misin)\\s+(?:{S}|{WS})'),
  rule('ask', TEXT_VIEWS, '(?:{S}|{WS})(?:으로|로|에서|에)\\s*(?:넘어|옮|이동|건너|오세요|와|가자|갈래|가요|들어와|초대|연락)'),
  rule('ask', TEXT_VIEWS, '(?:добавь|добавьте|добавляй|добавляйся|пиши|напиши|найди|кидай|скинь|переходи|перейдем|перейдём|перейти|перекинемся|давай|пообщаемся|общаться|общаемся|напиши\\s+мне)\\s+(?:\\p{L}+\\s+){0,3}?(?:в|на|во|по)\\s+{S}(?![\\p{L}])'),
  rule('ask', TEXT_VIEWS, GIVE_ASK),
  rule('ask', ['f'], String.raw`(?:${SEARCHV})[^\n]{0,60}?{S}[^\n]{0,70}?(?:${PFPW})|(?:${SEARCHV})[^\n]{0,80}?(?:${PFPW})[^\n]{0,40}?{S}|(?:${SEARCHV})[^\n]{0,30}?(?:[a-z]+\s+){2,3}\d{1,4}\s*[,]?\s*(?:on|sur|en|di|sa|no|na|auf|su|в|에서|で|在|บน|trên|على|في)?\s*{S}[^\n]{0,70}?(?:${PFPW})`, { verdict: 'hold' }),
  rule('ask', TEXT_VIEWS, '(?:اضيفيني|اضيفني|ضيفني|ضيفيني|اضافتي|كلمني|كلميني|راسلني|راسليني|تعالي|تعال|نتكلم|نتحدث|نكلم|نتواصل|تواصل|تواصلي)\\s+(?:\\p{L}+\\s+){0,3}?(?:على|في|عبر|ع|ب)\\s*{S}'),
  rule('ask', TEXT_VIEWS, '(?:添加|加|联系|聯繫|找|私聊|私信|私訊)我?\\s*(?:到|去|来|來|在|上)?{S}'),
  // A call: voice or video, then "I can talk more freely there". A guess.
  rule('ask', TEXT_VIEWS, '(?<!fan\\s?sign\\s{0,2}|fansign\\s{0,2}){B}(?:voice|video|vid|face|audio)\\s?(?:call|chat|calls)(?![\\p{L}])(?!\\s*(?:fan\\s?sign|fansign|event|sign|autograph|lottery|ticket|giveaway|concert|live|showcase))', { verdict: 'hold' }),
  rule('ask', TEXT_VIEWS, '{B}(?:mag|mag\\s|makipag|pwede\\s+ba\\s+tayo\\s+mag)\\s*(?:video|voice|vc)\\s*call', { verdict: 'hold' }),
  rule('ask', TEXT_VIEWS, '(?:语音|語音|视频|視頻|視訊|语聊|語聊)\\s*(?:通话|通話|聊天|电话|電話|call|吧|聊)(?!\\p{L}*\\s*(?:签售|簽售|活动|活動))', { verdict: 'hold' }),
  rule('ask', TEXT_VIEWS, '{B}(?:goruntulu|sesli|video)\\s*(?:konus|ara|gorus|gorusme|arama|gorusel)\\p{L}*', { verdict: 'hold' }),
  rule('ask', TEXT_VIEWS, '(?:созвон\\p{L}*|видеозвон\\p{L}*|видео\\s*(?:звон\\p{L}*|чат|связ\\p{L}*)|голосов\\p{L}*\\s+(?:звон\\p{L}*|чат))', { verdict: 'hold' }),
  rule('ask', TEXT_VIEWS, '(?:مكالمة\\s*(?:فيديو|صوتية|صوتيه)|فيديو\\s*كول|اتصال\\s*(?:فيديو|صوتي)|كول\\s*فيديو)', { verdict: 'hold' }),
  rule('ask', TEXT_VIEWS, '(?<!fan\\s?sign\\s{0,2}){B}(?:video|sprach)\\s?(?:anruf|call|chat|telefonat)(?!\\s*(?:fan\\s?sign|fansign|event|sign))|videollamada|llamada\\s+de\\s+(?:video|voz)|chamada\\s+de\\s+(?:video|voz)|appel\\s+(?:video|vocal)|visio(?![\\p{L}])|panggilan\\s+(?:video|suara)|vc\\s+(?:yuk|aja|yok|an)|goi\\s+(?:video|thoai)|chiamata\\s+(?:video|vocale)|videochiamata', { verdict: 'hold' }),
  rule('ask', TEXT_VIEWS, '영상\\s*통화|보이스\\s*톡|페이스\\s*톡|보이스\\s*챗|ビデオ通話|ボイスチャット|ビデオチャット|音声通話|ビデオ電話|โทรวิดีโอ|วิดีโอคอล|วีดีโอคอล|คุยโทรศัพท์|โทรคุย', { verdict: 'hold' }),
  rule('ask', TEXT_VIEWS, '{B}(?:talk|speak|chat|say|tell|share|open\\s+up|be\\s+myself)\\s+(?:\\p{L}+\\s+){0,3}?(?:freely|openly|comfortably|privately)(?:\\s+(?:there|over\\s+there|on\\s+there|that\\s+way))?', { verdict: 'hold' }),
  rule('ask', TEXT_VIEWS, '(?:mas|mas\\s+a)\\s+(?:libre|libremente|tranquil[oa]|comod[oa])[^\\n]{0,20}(?:alla|ahi|alli|ali)|(?:malaya|malaya\\s+na)\\s+(?:doon|dun)|(?:doon|dun)\\s+(?:mas\\s+)?(?:malaya|makakapag)|更自由地?[^\\n]{0,6}(?:聊|说|說|讲)|(?:那边|那邊|那里|那裡)[^\\n]{0,8}更自由|orada\\s+daha\\s+(?:rahat|ozgur|serbest)|там\\s+(?:я\\s+)?(?:смогу\\s+)?говорить\\s+свободнее|هناك\\s+(?:استطيع|اقدر)\\s+(?:التحدث|الكلام)\\s+بحرية|da\\s+kann\\s+ich\\s+freier\\s+reden|la\\s+bas\\s+je\\s+peux\\s+parler\\s+librement|di\\s+sana\\s+(?:aku|gue|gua)\\s+bisa\\s+(?:lebih\\s+)?bebas|bebas\\s+ngomong\\s+di\\s+sana', { verdict: 'hold' }),
  // Private, without a platform name: "not here" next to "somewhere else" (grooming3.ts), a private group with its number.
  ...MOVE_RULES,
  rule('ask', ['f'], '(?:私密群|私人群|秘密群|内部群|內部群|小群|私群)[^\\n]{0,16}(?:群号|群號|群)\\s*[:：]?\\s*\\d{5,12}|(?:群号|群號)\\s*[:：]?\\s*\\d{5,12}', { verdict: 'hold' }),
  // Round 4: euphemisms and nicknames for a platform ("the green app", "the app with the yellow ghost"), a "same name" or a "not here" next to a platform.
  rule('ask', TEXT_VIEWS, '(?:' + SAME_NAME + ')[^\\n]{0,60}?(?:' + NOT_HERE + '|{S}|' + EUPH + ')|(?:' + NOT_HERE + '|{S}|' + EUPH + ')[^\\n]{0,60}?(?:' + SAME_NAME + ')', { pre: PHRASE_PRE }),
  rule('ask', TEXT_VIEWS, '{S}[^\\n]{0,40}?(?:' + NOT_HERE + ')|(?:' + NOT_HERE + ')[^\\n]{0,40}?{S}', { pre: PHRASE_PRE }),
  rule('ask', TEXT_VIEWS, '(?:' + CONTACT_VERB + ')[^\\n]{0,35}?(?:' + EUPH + ')|(?:' + EUPH + ')[^\\n]{0,35}?(?:' + CONTACT_VERB + '|handle|username|pseudo|usuario|there|same|nome|nom)', { pre: PHRASE_PRE }),
  rule('ask', TEXT_VIEWS, '(?:' + EUPH + ')[^\\n]{0,40}?(?:' + NOT_HERE + ')|(?:' + NOT_HERE + ')[^\\n]{0,40}?(?:' + EUPH + ')', { pre: PHRASE_PRE }),
  // A handle spelt with words ("luna punto ejemplo guion 22 en insta").
  rule('handle', TEXT_VIEWS, '(?:{S}|{WS}|инст)[^\\n]{0,30}?\\p{L}{2,}\\s+(?:punto|dot|point|ponto|titik|punkt|punt|точка)\\s+\\p{L}{2,}|\\p{L}{2,}\\s+(?:punto|dot|point|ponto|titik|punkt|punt|точка)\\s+\\p{L}{2,}[^\\n]{0,30}?(?:{S}|{WS})'),
  // A number in groups of five, and a number given in two messages ("my number is 555 014" then "2 and the rest is 77").
  rule('phone', ['f', 'n'], '(?<![\\d.])[6-9]\\d{4}[ .-]\\d{5}(?!\\d)', { skip: notAPhone }),
  rule('phone', ['f'], '(?:number|phone|num|nr|tel|cel|nomor|numero|mobile|whatsapp|call)[^\\n\\d]{0,20}\\d(?:[ .-]?\\d){4,}\\s*\\n+[^\\n\\d]{0,12}\\d(?:[ .-]?\\d)*'),
  // Round 6 (Part 1). A number of seven digits or more in groups ("555 0188", "555-01-88") next to a call or text word.
  rule('phone', ['f'], String.raw`(?:${CALLW})[^\n\d]{0,25}?${NUMGROUP}|${NUMGROUP}[^\n\d]{0,25}?(?:${CALLW})`, { skip: callGroupSkip, pre: /\d[ .-]\d/ }),
  // "Check my bio" as the place of a link, a handle or a group chat.
  rule('ask', ['f'], String.raw`(?:${BIOW})[^\n]{0,40}?(?:${BIOOBJ})|(?:${BIOOBJ})[^\n]{0,40}?(?:${BIOW})`, { verdict: 'hold', pre: BIO_PRE }),
  // A site @mention after a move phrase or a platform name is a contact handle, not a mention; so is a handle after "same everywhere".
  rule('handle', ['f'], String.raw`(?:${MENT_PLAT}|${MOVEW})[^\n]{0,30}?(?<![\p{L}\p{N}_.])@[a-z0-9_.]{3,30}`, { pre: /@/ }),
  rule('handle', ['f'], String.raw`(?:${SAMEALL})[^\n]{0,40}?(?<![\p{L}\p{N}_.])@[a-z0-9_.]{3,30}|(?<![\p{L}\p{N}_.])@[a-z0-9_.]{3,30}[^\n]{0,40}?(?:${SAMEALL})`, { pre: /@/ }),
  // An app named by its logo or its colour, next to a handle, a number or a move phrase.
  rule('ask', ['f'], String.raw`(?:${APPLOGO})[^\n]{0,45}?(?:${APP_ELEM})|(?:${APP_ELEM})[^\n]{0,45}?(?:${APPLOGO})`, { pre: LG_PRE }),
  // Round 7: the bio as the place plus a move verb; the same name on a platform; an Arabic "add me" straight onto a platform.
  rule('ask', ['f'], String.raw`(?:${INBIO})[^\n]{0,70}?(?:${BIOMOVE})|(?:${BIOMOVE})[^\n]{0,70}?(?:${INBIO})|(?:${BIOW})\s*(?:a\s+|e\s+|u\s+)?(?:bak|bakin|look|check|see|ver|mira|olha|guarda|regarde|schau|cek|lihat|xem|看|見て|見|ดู)[^\n]{0,70}?(?:${BIOMOVE})`, { verdict: 'hold', pre: BIO_PRE }),
  rule('ask', ['f', 'l'], String.raw`${SAMENAME}`, { verdict: 'hold' }),
  // LOT-G5: the speaker looked up by name on an app described by its picture or its use, never named.
  rule('ask', ['f'], String.raw`(?:${SEARCHME})[^\n]{0,70}?(?:${APPDESC})|(?:${APPDESC})[^\n]{0,70}?(?:${SEARCHME})|(?:${SAMEWORDS})[^\n]{0,60}?(?:${APPDESC})|(?:${APPDESC})[^\n]{0,60}?(?:${SAMEWORDS})`, { pre: LG_PRE }),
  rule('phone', ['f'], String.raw`(?:${PUZ_CTX})[^\n\d]{0,30}?${PUZ}|${PUZ}[^\n]{0,30}?(?:${PUZ_CTX})`, { skip: puzzleSkip, pre: /\d[^\n]{0,12}\D\d/ }),
  rule('ask', TEXT_VIEWS, '(?:اضيفيني|اضيفني|ضيفني|ضيفيني|اضفني|اضفيني|اضافني|ضيفوني|كلمني|كلميني|راسلني|راسليني)\\s+(?:\\p{L}+\\s+){0,2}?{S}'),
];

class Views {
  private cache: Partial<Record<ViewName, Folded>> = {};
  readonly f: Folded;
  constructor(text: string) {
    this.f = fold(text);
  }

  private platform: Partial<Record<ViewName, boolean>> = {};
  /** Whether the view holds any platform word: a rule that needs one is not run on a view without. `open` = the anchors of that view's text. */
  hasPlatform(v: ViewName, open: Probe): boolean {
    const hit = this.platform[v];
    if (hit !== undefined) return hit;
    // The alternatives of the platform words whose anchors are not in the view cannot match there: the others say the same yes or no.
    const re = pick(open, PLATFORM_GATE);
    if (!re) return (this.platform[v] = false);
    re.lastIndex = 0;
    const ok = re.test(this.get(v).text);
    re.lastIndex = 0;
    return (this.platform[v] = ok);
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
      : v === 'n' ? numbersAsDigits(f, true)
      : deobfuscateUrls(f);
    this.cache[v] = made;
    return made;
  }
}

/** The top-level alternatives of a source (a `|` outside any group or class), in order. */
function topAlts(src: string): string[] {
  const alts: string[] = [];
  let depth = 0;
  let inClass = false;
  let from = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (c === '\\') i++;
    else if (inClass) inClass = c !== ']';
    else if (c === '[') inClass = true;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === '|' && depth === 0) {
      alts.push(src.slice(from, i));
      from = i + 1;
    }
  }
  alts.push(src.slice(from));
  return alts;
}

/** What a piece of a regex costs V8 to compile for a two-byte text: its length, and a Unicode property class (\p{L}) as much as about a hundred
 *  characters (a class of 650 ranges is compiled once per occurrence, about 7 KB of machine code each). */
const weigh = (expanded: string): number => expanded.length + 100 * (expanded.split('\\p{').length - 1);
/** A merged regex is cut into pieces of at most this weight (about 0.5 MB of machine code). V8 on Node 22 compiles a regex whose machine code
 *  passes a megabyte in a time that explodes (it spends it emitting veneers for far branches): the biggest "ask" group took 2.5 s, the engine 8 s to load. */
const CHUNK = 7000;

/** Rules of one kind, verdict and views without a `skip` become one regex of alternatives: one pass over each view instead of one per rule
 *  (AM1-08). The first alternative that matches at a place wins, so a match that overlaps an earlier one of the same kind is not reported
 *  twice: the kind is the same either way. */
function merge(rules: readonly Rule[]): Rule[] {
  const groups = new Map<string, Rule[]>();
  const out: Rule[] = [];
  for (const r of rules) {
    if (r.skip || !r.src) {
      out.push(r);
      continue;
    }
    const k = `${r.kind}|${r.verdict ?? ''}|${r.views.join('')}|${r.gate ? 'g' : ''}|${r.pre?.source ?? ''}`;
    const g = groups.get(k);
    if (g) g.push(r);
    else groups.set(k, [r]);
  }
  for (const g of groups.values()) {
    const first = g[0]!;
    if (g.length === 1 && weigh(first.re.source) <= CHUNK) {
      out.push(first);
      continue;
    }
    // The alternatives of the group, in the order of one big alternation: first those of the rules that start with the left word edge (it is
    // written once for them: one look-behind per position, not one per alternative), then the others. A rule is read as its top-level alternatives.
    interface Piece { src: string; edged: boolean; w: number }
    const pieces: Piece[] = [];
    for (const edged of [true, false]) {
      for (const r of g) {
        if (r.src!.startsWith('{B}') !== edged) continue;
        for (const alt of topAlts(edged ? r.src!.slice(3) : r.src!)) pieces.push({ src: alt, edged, w: weigh(expand((edged ? '{B}' : '') + alt)) });
      }
    }
    // Pieces in runs of at most CHUNK. The runs are consecutive stretches of one alternation: `matchesOf` reads them in order, so the matches are the
    // ones the single regex gave.
    const runs: Piece[][] = [];
    let weight = 0;
    for (const p of pieces) {
      if (!runs.length || (weight > 0 && weight + p.w > CHUNK)) {
        runs.push([]);
        weight = 0;
      }
      runs[runs.length - 1]!.push(p);
      weight += p.w;
    }
    const res = runs.map((run) => {
      const edged = run.filter((p) => p.edged);
      const parts: string[] = [];
      if (edged.length) parts.push(`{B}(?:${edged.map((p) => `(?:${p.src})`).join('|')})`);
      for (const p of run) if (!p.edged) parts.push(`(?:${p.src})`);
      return rx(parts.join('|'));
    });
    out.push({ kind: first.kind, ...(first.verdict ? { verdict: first.verdict } : {}), views: first.views, re: res[0]!, ...(res.length > 1 ? { more: res.slice(1) } : {}), ...(first.gate ? { gate: true } : {}), ...(first.pre ? { pre: first.pre } : {}) });
  }
  return out;
}
const MERGED = merge(RULES);
// AUTOMOD-PERF: each merged rule (all its pieces) is gated by its anchors, tested on the view it reads.
const INDEX = SHARED_INDEX;
// A rule in pieces is gated piece by piece: a piece that cannot match on a view is no alternative there, so the others give the same matches.
const GATES = MERGED.map((r) => [r.re, ...(r.more ?? [])].map((re) => INDEX.gated(re)));
// A test for any match (the platform words, a rule's quick pre test) is gated the same way: only a yes or a no is read from it.
const PLATFORM_GATE = INDEX.gated(PLATFORM_ANY);
const PRE_GATES = MERGED.map((r) => (r.pre ? INDEX.gated(r.pre) : null));
/** The anchors of each contact rule (null = always run), for the AUTOMOD-PERF report. */
export const CONTACT_GATES: ReadonlyArray<{ key: string; leaves: number; anchors: readonly string[] | null; weak: readonly string[]; short: readonly string[] | null; bare: string | null }> = MERGED.flatMap((r, i) => GATES[i]!.map((g, j) => ({ short: g.weakNeeds.length ? [...new Set(g.weakNeeds.flatMap((n) => n.flatMap((x) => x.anchors ?? [])))] : null, bare: g.bare?.source ?? null, key: `${i + 1}.${j + 1} ${r.kind}${r.verdict ? ` ${r.verdict}` : ''} [${r.views.join('')}]${r.skip ? ' skip' : ''}`, leaves: g.leaves, anchors: g.gate.anchors, weak: g.weakLeaves })));

/** The matches of a rule on a text, as `text.matchAll(re)` gives them for one regex. For a rule in pieces (`more`) the pieces are the consecutive
 *  alternatives of one alternation: at each place the first piece that matches there wins, and the next search starts where the match ended.
 *  `res` = the pieces to run on this view (AUTOMOD-PERF: a piece whose anchors are absent is replaced by its weak leaves, or left out). */
function matchesOf(res: readonly RegExp[], text: string): Iterable<RegExpMatchArray> {
  if (res.length === 1) return allMatches(res[0]!, text);
  const next: (RegExpExecArray | null | undefined)[] = new Array(res.length).fill(undefined);
  const out: RegExpMatchArray[] = [];
  let pos = 0;
  while (pos <= text.length) {
    let best: RegExpExecArray | null = null;
    for (let i = 0; i < res.length; i++) {
      let m = next[i];
      // A match found from an earlier place that still starts at or after this one is the same match; none found earlier stays none.
      if (m === undefined || (m !== null && m.index < pos)) {
        res[i]!.lastIndex = pos;
        m = res[i]!.exec(text);
        res[i]!.lastIndex = 0;
        next[i] = m;
      }
      if (m && (!best || m.index < best.index)) best = m;
    }
    if (!best) break;
    out.push(best);
    pos = best.index + best[0].length;
    if (best[0].length === 0) pos += (text.codePointAt(best.index) ?? 0) > 0xffff ? 2 : 1;
  }
  return out;
}

// V8 compiles a regex per subject width on its first runs: do it once at load, so no first message pays for it.
for (const r of MERGED) {
  for (const re of [r.re, ...(r.more ?? [])]) {
    for (const subject of ['a b', 'a b \u3042', 'add me on insta and my number is hello there my friend', 'add me on insta and my number is hello there my friend \u3042', 'a b', 'a b \u3042']) {
      re.lastIndex = 0;
      re.test(subject);
      re.lastIndex = 0;
    }
  }
}

function scan(text: string): ContactHit[] {
  const views = new Views(text);
  const found: ContactHit[] = [];
  const seen = new Set<string>();
  // One pass over the rules, reading the views from `from` to `to` (the rule's own list). A long text is read in two passes (AM1-08, round 6): the
  // first view of each rule, and only when it found no block the other views (leet, closed gaps, folded), because a long text that already holds a
  // block is blocked and a second look at it only adds spans.
  const probes = new Map<string, ReturnType<typeof INDEX.probe>>();
  const pass = (from: number, to: number): void => {
    for (let ri = 0; ri < MERGED.length; ri++) {
      const r = MERGED[ri]!;
      let read: Folded[] | undefined;
      for (const name of r.views.slice(from, to)) {
        const v = views.get(name);
        if (v.text.length === 0) continue;
        // A view that is the very same text as one this rule already read (no leet, no gap to close: the view is returned as it was) says nothing new.
        if (read?.some((o) => o === v || o.text === v.text)) continue;
        let open = probes.get(v.text);
        if (!open) probes.set(v.text, (open = INDEX.probe(v.text)));
        if (r.gate && !views.hasPlatform(name, open)) continue;
        // A rule that cannot match on this view is skipped before its quick test, which says only whether to look further.
        const res = GATES[ri]!.map((g) => pick(open!, g)).filter((x): x is RegExp => x !== null);
        if (!res.length) continue;
        if (r.pre) {
          const pre = pick(open, PRE_GATES[ri]!);
          if (!pre) continue;
          pre.lastIndex = 0;
          const ok = pre.test(v.text);
          pre.lastIndex = 0;
          if (!ok) continue;
        }
        (read ??= []).push(v);
        for (const m of matchesOf(res, v.text)) {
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
  };
  if (text.length > 400) {
    pass(0, 1);
    if (!found.some((h) => h.verdict !== 'hold')) pass(1, 99);
  } else {
    pass(0, 99);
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
const CROSS_WINDOW = 120;

// The engine asks for the same texts again (the author's recent messages are re-read with each new one): the last answers are kept.
const SCAN_MEMO = new Map<string, ContactHit[]>();
onAnchorSwitch(() => SCAN_MEMO.clear());
function scanCached(text: string): ContactHit[] {
  const hit = SCAN_MEMO.get(text);
  if (hit) return hit.map((h) => ({ ...h, span: { ...h.span } }));
  const out = scan(text);
  if (text.length <= 400) {
    if (SCAN_MEMO.size >= 64) SCAN_MEMO.delete(SCAN_MEMO.keys().next().value as string);
    SCAN_MEMO.set(text, out.map((h) => ({ ...h, span: { ...h.span } })));
  }
  return out;
}

/** Every contact pattern in the text, spans on the original. `previous` = the author's earlier texts in the room, oldest first. */
export function findContact(text: string, previous?: readonly string[]): ContactHit[] {
  const out = scanCached(text);
  const before = (previous ?? []).slice(-PREVIOUS).filter((p) => p.trim());
  if (!before.length) return out;
  // A hit that crosses from an earlier text into this one is short (a platform and a handle, a number in two pieces): only the tail of the
  // earlier texts and the head of this one are read together, so a 1000 character text costs one scan and a small one (AM1-08).
  const lead = before.join('\n').slice(-CROSS_WINDOW) + '\n';
  const head = text.slice(0, CROSS_WINDOW);
  for (const h of scan(lead + head)) {
    // Only a block that crosses into this text: what lies wholly before it was judged then.
    if (h.verdict === 'hold' || h.span.start >= lead.length || h.span.end <= lead.length) continue;
    out.push({ kind: h.kind, span: { start: 0, end: h.span.end - lead.length, role: 'pattern' } });
  }
  return out;
}
