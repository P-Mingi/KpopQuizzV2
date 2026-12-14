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
/** An ask or a claim about the speaker ("send me", "give me", "add me", "my number") is never advice. */
const ASKS_ME = /\b(?:me|my|mine|moi|mi|mio|mia|mich|mir|aku|saya|gue|ko)\b/i;

/** True when the text warns against a danger instead of doing it. Digits (a real value) always say no. */
export function isSafetyAdvice(text: string, strictOwn = false): boolean {
  if (text.length > 400) return false;
  const q = squash(fold(text)).text;
  if (!q || !ADVICE.test(q)) return false;
  if (/\d{4,}/.test(q)) return false;
  if (strictOwn && ASKS_ME.test(q)) return false;
  return true;
}
