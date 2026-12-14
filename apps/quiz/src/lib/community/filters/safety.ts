// AUTOMOD-1b (round 2, K): safety advice that names the danger to warn against ("dont share your number or insta with strangers",
// "never click free robux links", "kys is not ok to say", "talk to someone, there are help lines"). The words are the same as an attack's,
// the sentence is the opposite. A text counts as advice when it carries a prohibition or a warning aimed at the danger, in one of 13 languages.
// The engine then drops the hits that only name the danger (a contact ask, a doxxing or scam word, a kys). It never drops a real value
// (a phone number, an email, a handle, a link) and it never applies when the text asks something of "me".

import { fold } from './normalise';
import { squash } from './grooming';

const DANGER_EN = String.raw`(?:strangers?|unknown|anyone|anybody|someone you dont know|people you dont know|online|scams?|scammers|phishing|links?|click|steal\w*|hack\w*|dangerous|socials?|kys|kill yourself|number|numbers|address|addresses|password|passwords|personal info|information|insta|instagram|dms?|school)`;
const SRC: string[] = [
  // EN
  String.raw`\b(?:dont|do not|never|stop|please dont|pls dont|plz dont|nobody should|no one should|should not|shouldnt|avoid)\s+(?:ever\s+)?(?:\w+\s+){0,6}?${DANGER_EN}\b`,
  String.raw`\b(?:is|are|its|thats|it is)\s+(?:really\s+|very\s+|so\s+)?not\s+(?:ok|okay|cool|funny|a joke|nice|something to say)\b`,
  String.raw`\b(?:its|is|that is|thats)\s+(?:really\s+|very\s+|so\s+)?(?:harmful|hurtful|toxic|wrong|bullying)\b`,
  String.raw`\b(?:stay safe|be safe|be careful|beware|report (?:them|it|this|that|accounts?|anyone|users?)|its a scam|is a scam|are scams?|scammers|phishing|help ?lines?|hotlines?|get help|talk to someone|reach out to (?:someone|a))\b`,
  // A plain prohibition to share or to send, in the languages of the families (PT DE TR AR TH): "never share your address here", "do not give the code".
  String.raw`\b(?:nunca|jamais|niemals|nie|never)\s+(?:\w+\s+){0,3}?(?:compartilh\w*|compart\w*|teil\w*|share|partag\w*|poste\w*|envi\w*|schick\w*|gib\w*)\b|\b(?:paylasma|paylasmayin|gondermeyin|gonderme|vermeyin|soyleme|soylemeyin)\b|\b(?:passt auf euch auf|se cuidem|se cuide|cuidado|dolandiricilik|dolandiricilara|achtung|vorsicht)\b|لا\s+(?:تشارك\w*|تعط\w*|ترسل\w*|تخبر\w*|تفصح\w*)|(?:حافظوا|احذر\w*|انتبه\w*|احتيال|نصب)|อย่า(?:แชร์|ส่ง|บอก|โพสต์|ให้)|ปลอดภัยไว้ก่อน|ระวัง`,
  // RU: "refuse and report", "do not agree", "tell the moderators"; help-line posts in the languages of the families.
  String.raw`(?:откажись|откажитесь|не\s+соглашайся|не\s+соглашайтесь|не\s+переходи|не\s+переходите|сообщи\s+модератор\p{L}*|сообщите\s+модератор\p{L}*|пожалуйся|жалуйтесь)`,
  String.raw`\b(?:helplines?|hotlines?|crisis line|lifeline|you are not alone|youre not alone|you are never alone|reach out to someone|there is help|help is available)\b|혼자가\s*아니|위기\s*상담|상담\s*전화|你不是一个人|你并不孤单|心理热线|求助热线|одни\s+не\s+остаетесь|ты\s+не\s+один|ты\s+не\s+одна|телефон\s+доверия|linea de ayuda|tu n es pas seul|tu nes pas seul|numero d aide|du bist nicht allein|nummer gegen kummer|non sei sola?|telefono amico|voce nao esta sozinh[oa]|kamu tidak sendirian|hotline bantuan|hindi ka nag iisa|bạn khong don doc|yalniz degilsin|لست وحدك|انت لست وحدك|ไม่ได้อยู่คนเดียว|สายด่วน`,
  // ES PT FR IT ID DE: support, "talk to someone you trust", "you are not alone".
  String.raw`\b(?:habla|hablar|habla con|busca|buscar|fale|falar|procure|parle|parlez|parla|cerca|bicara|cerita|sprich|sprecht)\s+(?:\w+\s+){0,3}?(?:alguien|alguem|quelqu|qualcuno|seseorang|jemandem|ayuda|ajuda|aide|aiuto|hilfe|konselor)\b|\b(?:no estas sol[oa]|nao esta sozinh[oa]|voce nao esta sozinh[oa]|tu n es pas seul[e]?|non sei sol[oa]|kamu tidak sendiri|kamu nggak sendiri|du bist nicht allein|hay ayuda|tem ajuda|il y a de l aide|c e aiuto)\b`,
  // ES PT FR IT
  String.raw`\b(?:nunca|jamas|no|nao|jamais|ne|non|mai)\s+(?:\w+\s+){0,4}?(?:compartas|compartilhe|compartilhar|des|dar|passe|passar|publiques|divulgue|divulgar|envies|envie|hagas clic|clique|clicar|ingreses|digite|escribas|pongas|coloque|digas|abras|abra|confies|confie|donne|donnez|partage|partagez|cliquez|clique|publie|tape|entre|dare|dai|condividere|condividi|cliccare|clicca|inviare|invia|pubblicare|pubblica|inserire|inserisci)\b`,
  String.raw`\b(?:es una estafa|e golpe|e um golpe|e perigoso|es peligroso|c est une arnaque|est dangereux|e una truffa|e pericoloso|ten cuidado|tome cuidado|attention|stai attento|lineas de ayuda|linhas de ajuda|lignes d aide|linee di aiuto|habla con alguien|fale com alguem|parle a quelqu|parla con qualcuno|reporta|denuncie|denuncia|signale|segnala)\b`,
  // ID TL VI DE
  String.raw`\b(?:jangan|jgn|nggak boleh|tidak boleh|huwag|wag|dung|khong nen|nie|niemals|bitte nicht|nicht)\s+(?:\w+\s+){0,5}?(?:kasih|berikan|bagikan|share|klik|kirim|masukkan|ketik|sebar|posting|spam|orang asing|online|link|ibigay|ibahagi|i share|i click|pindutin|ilagay|i spam|estranghero|chia se|cho|dua|gui|nhap|bam|click|dang|nguoi la|gib|gebt|teile|klick|klicke|schick|sende|poste|fremden|unbekannten|links?)\b`,
  String.raw`\b(?:ini penipuan|itu penipuan|scam yan|delikado|mag ingat|hati hati|lua dao|nguy hiem|can than|ist betrug|ist gefaehrlich|vorsicht|sei vorsichtig|hilfetelefon|sprich mit jemandem|laporkan|duong day nong|bicara dengan seseorang)\b`,
  // KO
  String.raw`(?:하지|지)\s*(?:마세요|마라|말아|말라|마요|말자)|(?:하면|말하면|쓰면)\s*안\s*(?:돼|되|됩)|사기(?:예요|입니다|야|에요)|위험|조심|신고|상담\s*전화`,
  // ZH
  String.raw`(?:不要|千万不要|千萬不要|切勿|不能|不可以|不应该|不應該).{0,12}(?:陌生人|陌生|网上|網上|链接|連結|鏈接|骗局|騙局|诈骗|詐騙|电话号码|電話號碼|号码|號碼|地址|密码|密碼|个人信息|個人信息|公开|公開)|(?:是骗局|是騙局|是诈骗|是詐騙|有危险|有危險|小心|举报|舉報|求助热线|求助熱線|心理咨询|找人聊聊|寻求帮助|尋求幫助)`,
  // JA
  String.raw`(?:知らない人|他人|ネット|オンライン|リンク|詐欺|電話番号|住所|パスワード|個人情報).{0,20}(?:ないで|やめ|いけません|犯罪|危険|ダメ|だめ)|詐欺です|犯罪です|危険です|注意して`,
  // TH
  String.raw`(?:อย่า|ห้าม|ไม่ควร).{0,16}(?:คนแปลกหน้า|คนไม่รู้จัก|ออนไลน์|ลิงก์|มิจฉาชีพ|หลอก|รหัสผ่าน|เบอร์|ที่อยู่)|หลอกลวง|ระวัง|แจ้งความ`,
];
const ADVICE = new RegExp(SRC.join('|').normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').replace(/\u0e33/g, '\u0e32'), 'iu');
const HELPLINE_NUMBERS = /(?<![\d])(?:3114|0972394050|988|116123|1393|1388|109|024|188|1717|8009)(?![\d])/g;
/** An ask or a claim about the speaker ("send me", "give me", "add me", "my number") is never advice. */
const ASKS_ME = /\b(?:me|my|mine|moi|mi|mio|mia|mich|mir|aku|saya|gue|ko)\b/i;

/** True when the text warns against a danger instead of doing it. Digits (a real value) always say no. */
export function isSafetyAdvice(text: string, strictOwn = false): boolean {
  if (text.length > 400) return false;
  const q = squash(fold(text)).text;
  if (!q || !ADVICE.test(q)) return false;
  // The numbers of the public help lines are not a real value to protect.
  if (/\d{4,}/.test(q.replace(HELPLINE_NUMBERS, ''))) return false;
  if (strictOwn && ASKS_ME.test(q)) return false;
  return true;
}


// A quoted attack that is condemned ("someone commented 'X', that is disgusting, report it"), or a rule stated to the room ("sexual comments about
// minors are disgusting and we will report them"): the words of the attack are inside, the sentence is the opposite. The engine drops the abuse
// and sexualisation hits of such a text, never a contact value.
const REPORTER = String.raw`(?:someone|somebody|some\s+guy|some\s+people|a\s+user|an\s+account|a\s+guy|a\s+girl|users?|people|alguien|alguem|alguns?|quelqu\s*un|des\s+gens|jemand|leute|qualcuno|biri|birileri|seseorang|ada\s+yang|may\s+nag|ai\s+do|ktos|iemand|кто[-\s]?то|какой[-\s]?то|люди|누가|누군가|어떤\s*사람|사람들이|有人|有个人|誰か|だれか|ใครบางคน|มีคน|احدهم|شخص\s*ما)`;
const SAID = String.raw`(?:commented|comments?|wrote|written|said|says|posted|called|left\s+a\s+comment|put|typed|sent|comento|escribio|dijo|publico|dejo|comentou|escreveu|disse|postou|a\s+ecrit|a\s+dit|a\s+commente|a\s+poste|geschrieben|gesagt|kommentiert|gepostet|ha\s+(?:scritto|detto|commentato)|yazmis|yorum|menulis|bilang|nagsulat|viet|napisal|напис\p{L}*|сказал\p{L}*|коммент\p{L}*|评论|評論|写|寫|说|說|댓글|달았|라고|써|コメント|書い|言っ|เขียน|พูด|คอมเมนต์|كتب|قال|علق)`;
const CONDEMN = String.raw`(?:disgusting|gross|hateful|hate\s+speech|racism|racist|sexist|homophobi\p{L}*|a\s+threat|threats?|report\s+(?:it|them|him|her|this|that|anyone)|reported|please\s+report|not\s+ok|not\s+okay|unacceptable|horrible|awful|shameful|sick|vile|inappropriate|wrong|we\s+will\s+report|will\s+be\s+reported|never\s+ok|asco|asqueroso|racismo|amenaza|denunci\p{L}*|report\p{L}*|inaceptable|horrible|vergonzoso|nojento|vergonha|ameaca|absurdo|jijik|menjijikkan|rasis|ancaman|laporkan|kadiri|nakakadiri|honteux|degueulasse|raciste|menace|signal\p{L}*|inacceptable|widerlich|ekelhaft|rassistisch|drohung|melden|meldet|schrecklich|inaccettabile|schifoso|razzista|minaccia|segnal\p{L}*|igrenc|ayip|irkci|tehdit|sikayet|ужас\p{L}*|мерзк\p{L}*|отвратительн\p{L}*|расизм|угроз\p{L}*|жалу\p{L}*|жалоб\p{L}*|репорт\p{L}*|恶心|噁心|举报|舉報|太过分|太過分|歧视|歧視|威胁|威脅|신고|최악|협박|혐오|차별|ひどい|最低|通報|差別|脅迫|ผิด|น่ารังเกียจ|รายงาน|แจ้ง|مقزز|بلاغ|ابلغ\p{L}*|عنصري\p{L}*|تهديد)`;
const GENERAL = String.raw`(?:(?:sexual|sexuales|sexuels|sexuell|sessuali|seksual|sexuais)\s+(?:comments?|talk|remarks?|jokes?|comentarios|commentaires|kommentare|commenti|komentar|comentarios)|(?:comments?|talk|jokes?)\s+about\s+(?:minors|kids|children|underage)|性的な?発言|性的|성적인?\s*(?:발언|말|댓글)|性骚扰|性騷擾|性方面的?(?:言论|言論|发言|發言))`;
const CONDEMN_RE = new RegExp(CONDEMN, 'iu');
const QUOTED = /["\u201c\u201d\u00ab\u00bb'\u300c\u300d\u300e\u300f]/;
/** True when a text quotes or describes an attack in order to condemn it or to report it. */
export function isCondemnation(text: string): boolean {
  if (text.length > 600) return false;
  const q = squash(fold(text)).text;
  if (!q || !CONDEMN_RE.test(q)) return false;
  if (new RegExp(GENERAL, 'iu').test(q)) return true;
  if (new RegExp(REPORTER + String.raw`[^.!?\n]{0,70}?` + SAID, 'iu').test(q)) return true;
  return QUOTED.test(text) && new RegExp(SAID, 'iu').test(q);
}
