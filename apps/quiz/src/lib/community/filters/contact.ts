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

import { foldLookalikes } from './confusables';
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
  '인스타(?:그램)?', '인별', '카톡', '카카오톡', '카카오', 'ㅋㅌ', '텔레그램', '스냅(?:챗)?', '디스코드', '디코', '위챗', '왓츠앱', '틱톡', '트위터',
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
const rx = (src: string): RegExp => new RegExp(bare(src.replace(/\{(\w+)\}/g, (_, k: string) => PARTS[k] ?? '{' + k + '}')), 'gu');

const TEXT_VIEWS: ViewName[] = ['f', 'l', 'd', 'D', 'e'];
const AT_END = '(?=(?:\\s+(?:pls|plz|please|ya|ok|kak|thx|thanks))?\\s*(?:[.,;:!?\\n]|$))';

interface Rule {
  kind: ContactKind;
  verdict?: 'block' | 'hold';
  views: ViewName[];
  re: RegExp;
  /** The source as written (before the shorthands are expanded), for `merge`. */
  src?: string;
  /** A match the rule must not report. */
  skip?: (m: RegExpMatchArray, v: Folded) => boolean;
}

const rule = (kind: ContactKind, views: ViewName[], src: string, extra: Partial<Rule> = {}): Rule => ({ kind, views, re: rx(src), src, ...extra });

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
  rule('ask', TEXT_VIEWS, '{B}(?:add|contact)\\s+me(?![\\p{L}\\p{N}])(?!\\s+(?:to|in|into|as|back|on this|on the)(?![\\p{L}]))'),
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
  rule('handle', TEXT_VIEWS, '{B}(?:{S}|{W})\\s*(?:[:=\\-]|is|id)?\\s*@[a-z0-9._]{2,30}'),
  rule('handle', TEXT_VIEWS, '{B}{S}\\s*(?:id|아이디|계정|aku|saya|gue|gua|ku)?\\s*[:=/|]\\s*{H}'),
  rule('handle', TEXT_VIEWS, '{B}{S}\\s+(?:id|아이디|계정)\\s*[:=]?\\s*{H}'),
  rule('handle', TEXT_VIEWS, '{B}{S}\\s+{HS}(?![a-z0-9._])'),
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
      : v === 'n' ? numbersAsDigits(f, true)
      : deobfuscateUrls(f);
    this.cache[v] = made;
    return made;
  }
}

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
    const k = `${r.kind}|${r.verdict ?? ''}|${r.views.join('')}`;
    const g = groups.get(k);
    if (g) g.push(r);
    else groups.set(k, [r]);
  }
  for (const g of groups.values()) {
    const first = g[0]!;
    if (g.length === 1) out.push(first);
    else out.push({ kind: first.kind, ...(first.verdict ? { verdict: first.verdict } : {}), views: first.views, re: rx(g.map((r) => `(?:${r.src})`).join('|')) });
  }
  return out;
}
const MERGED = merge(RULES);

// V8 compiles a regex per subject width on its first runs: do it once at load, so no first message pays for it.
for (const r of MERGED) {
  for (const subject of ['a b', 'a b \u3042', 'add me on insta and my number is hello there my friend', 'add me on insta and my number is hello there my friend \u3042', 'a b', 'a b \u3042']) {
    r.re.lastIndex = 0;
    r.re.test(subject);
    r.re.lastIndex = 0;
  }
}

function scan(text: string): ContactHit[] {
  const views = new Views(text);
  const found: ContactHit[] = [];
  const seen = new Set<string>();
  for (const r of MERGED) {
    let read: Folded[] | undefined;
    for (const name of r.views) {
      const v = views.get(name);
      if (v.text.length === 0) continue;
      // A view that is the very same text as one this rule already read (no leet, no gap to close: the view is returned as it was) says nothing new.
      if (read?.includes(v)) continue;
      (read ??= []).push(v);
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
const CROSS_WINDOW = 120;

// The engine asks for the same texts again (the author's recent messages are re-read with each new one): the last answers are kept.
const SCAN_MEMO = new Map<string, ContactHit[]>();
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
