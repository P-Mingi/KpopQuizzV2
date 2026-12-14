// AUTOMOD-1b (round 2, K): safety advice that names the danger to warn against ("dont share your number or insta with strangers",
// "never click free robux links", "kys is not ok to say", "talk to someone, there are help lines"). The words are the same as an attack's,
// the sentence is the opposite. A text counts as advice when it carries a prohibition or a warning aimed at the danger, in one of 13 languages.
// The engine then drops the hits that only name the danger (a contact ask, a doxxing or scam word, a kys). It never drops a real value
// (a phone number, an email, a handle, a link) and it never applies when the text asks something of "me".

import { foldLookalikes } from './confusables';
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
  if (!q || !(ADVICE.test(q) || tellsAdult(q))) return false;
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

// AUTOMOD-1b round 5: five more shapes that name the danger without doing it. Each is a small marker list in the 20 languages, read on the same
// squashed view as the advice above; the engine drops only the hits that the shape explains, never a real value (a number, a handle, a link).
const lower = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').replace(/\u0e33/g, '\u0e32').replace(/[\u0400-\u04ff]+/g, foldLookalikes);
const mk = (src: string): RegExp => new RegExp(lower(src), 'iu');

// 1. A warning to the room: the danger is a red flag, a scam, a groomer, said about "someone".
const WARNING = mk(String.raw`(?:위험한\s*(?:신호|징후)|危険なサイン|危ないサイン|la\s+canh\s+bao|mauvais\s+signe|signe\s+inquietant|bad\s+sign|block\s+and\s+report|report\s+and\s+block|red\s+flags?|warning\s+signs?|danger\s+signs?|grooming\s+you|is\s+grooming|thats\s+grooming|thats\s+a\s+scam|its\s+a\s+scam|is\s+a\s+scam|are\s+scams?|scammers?|tanda\s+bahaya|tanda\s+amaran|itu\s+penipuan|ini\s+penipuan|senal\s+de\s+alerta|senal\s+de\s+peligro|es\s+una\s+alerta|es\s+una\s+estafa|bandera\s+roja|sinal\s+de\s+perigo|sinal\s+de\s+alerta|bandeira\s+vermelha|e\s+golpe|e\s+um\s+golpe|signal\s+d\s+alerte|signe\s+d\s+alerte|drapeau\s+rouge|c\s+est\s+une\s+arnaque|arnaqueurs?|warnsignal|alarmzeichen|rote\s+flagge|ist\s+betrug|ein\s+betrug|betrueger|campanello\s+d\s+allarme|segnale\s+d\s+allarme|bandiera\s+rossa|e\s+una\s+truffa|truffatore|babala|scam\s+(?:yan|yun|to|ito)|tehlike\s+isareti|kirmizi\s+bayrak|dolandirici\p{L}*|тревожн\p{L}*\s+(?:знак|сигнал|звонок)|красн\p{L}*\s+флаг|мошенник\p{L}*|это\s+развод|위험\s*신호|경고\s*신호|레드\s*플래그|사기(?:니까|예요|입니다|야|에요|꾼)|危険信号|レッドフラッグ|詐欺です|詐欺師|詐欺だ|危险信号|危險信號|警告信号|是骗局|是騙局|骗子|騙子|สัญญาณอันตราย|สัญญาณเตือน|มิจฉาชีพ|หลอกลวง|dau\s+hieu\s+(?:nguy\s+hiem|canh\s+bao)|lua\s+dao|علامة\s+(?:خطر|تحذير)|احتيال|khatre\s+(?:ka|ki)\s+(?:sanket|nishani)|czerwona\s+flaga|sygnal\s+ostrzegawczy|to\s+oszustwo|oszust\p{L}*|rode\s+vlag|waarschuwingssignaal|oplichting|oplichter\p{L}*)`);
/** True when the text warns the room about a red flag or a scam. A number (a real value) never counts as a warning. */
export function isWarning(text: string): boolean {
  if (text.length > 500) return false;
  const q = squash(fold(text)).text;
  if (!q || !WARNING.test(q)) return false;
  return !/\d{4,}/.test(q.replace(HELPLINE_NUMBERS, ''));
}

// 2. A statement that the rest of the room should stay in the public thread ("trade only here, no dm"): the opposite of a move.
const STAY_HERE = mk(String.raw`(?:(?:not|never|wont|dont|cant)\s+(?:answer|reply\s+to|respond\s+to|accept|take|do)\s+(?:any\s+|your\s+|private\s+)?(?:dms?|pms?|private|direct)|no\s+direct\s+messages?|through\s+this\s+thread|in\s+the\s+comments|no\s+atiendo\s+por\s+privado|en\s+los\s+comentarios|nao\s+respondo\s+no\s+privado|aqui\s+nos\s+comentarios|ne\s+reponds\s+pas\s+en\s+mp|dans\s+les\s+commentaires|ich\s+antworte\s+nicht\s+privat|tidak\s+(?:melayani|membalas)\s+(?:dm|pesan\s+pribadi)|쪽지나\s*dm은?\s*안|댓글로만|dmでは対応しません|コメント欄だけ|评论区进行|不接受私信|в\s+личку\s+не|ไม่รับ(?:ทาง)?แชทส่วนตัว|only\s+here|just\s+here|here\s+only|in\s+this\s+(?:public\s+)?(?:thread|post)|in\s+the\s+public\s+thread|public\s+thread|no\s+(?:dms?|pms?|private\s+messages?)|not\s+in\s+(?:dms?|private)|aqui\s+en\s+el\s+hilo|sin\s+(?:mensajes\s+)?privados?|aqui\s+no\s+topico|nada\s+de\s+mensagem\s+privada|so\s+aqui|ici\s+dans\s+le\s+fil|pas\s+de\s+mp|nur\s+hier|keine\s+privaten?\s+nachrichten|im\s+oeffentlichen|qui\s+nel\s+thread|niente\s+messaggi\s+privati|thread\s+ini\s+aja|jangan\s+(?:lewat\s+)?dm|di\s+thread\s+ini|dito\s+lang|walang\s+dm|sadece\s+burada|ozel\s+mesaj\s+yok|только\s+здесь|без\s+личных|в\s+общей\s+теме|이\s*글\s*댓글에서만|개인\s*메시지\s*말고|このスレッドの中だけ|dmはなし|只在这个公开|不私聊|ไม่ทักแชทส่วนตัว|ที่ในกระทู้นี้เท่านั้น|ไม่ทัก\s*dm|nhan\s+ngay\s+trong\s+kenh\s+nay|khong\s+qua\s+tin\s+nhan\s+rieng|هنا\s+فقط|بدون\s+رسائل\s+خاصة|thread\s+ini\s+sahaja|tiada\s+mesej\s+peribadi|tylko\s+tutaj|bez\s+prywatnych|alleen\s+hier|geen\s+prive)`);
// Round 6: "talk here in the thread so everyone can see" in the 20 languages: a place in the public thread, a thread word and everyone seeing it.
const PUBLIC_HERE = mk(String.raw`(?:here|aqui|ahi\s+mismo|ici|hier|qui\b|di\s+sini|dito|burada|ngay\s+tai|yahin|tutaj|здесь|тут|여기|ここ|这里|這裡|在这|ที่นี่|ตรงนี้|ในเธรด|ngay\s+trong|هنا|di\s+sini|dalam\s+thread|sini\s+je|hier\s+in)`);
const PUBLIC_PLACE = mk(String.raw`(?:thread|topic|post|forum|comments?|board|hilo|topico|fil\b|konu|теме|ветке|комментари\p{L}*|글|댓글|スレッド|スレ|コメント|帖子|帖|评论|留言|เธรด|กระทู้|chu\s+de|bai\s+viet|الموضوع|المنشور|watku|wątku|onderwerp|draad|mesaj\s+alti|konunun\s+altinda)`);
const EVERYONE_SEES = mk(String.raw`(?:(?:everyone|everybody|all|the\s+whole\s+room|other\s+people)\s+(?:\w+\s+){0,2}?(?:can|could|may|will)?\s*(?:see|read|follow)|(?:so|para\s+que|pra|pour\s+que|damit|cosi|biar|supaya|agar|para)\s+(?:\w+\s+){0,3}?(?:todos|todo\s+el\s+mundo|todo\s+mundo|tout\s+le\s+monde|alle|tutti|semua|lahat|herkes)\s+(?:\w+\s+){0,2}?(?:vean|vejam|voient|sehen|vedano|vedono|lihat|makita|gorsun|gorebilsin)|todos?\s+(?:lo\s+)?(?:vean|ven|vejam|veem)|todo\s+mundo\s+(?:ver|veja)|tout\s+le\s+monde\s+(?:voie|voit)|(?:alle|jeder)\s+(?:\w+\s+){0,2}?(?:sehen|sieht|lesen)|(?:tutti|tutte)\s+(?:\w+\s+){0,2}?(?:vedano|vedono|leggere)|(?:semua|semuanya)\s+(?:\w+\s+){0,3}?(?:lihat|melihat|baca)|(?:para\s+makita\s+ng\s+lahat|makita\s+ng\s+lahat)|herkes\s+(?:\w+\s+){0,2}?(?:gorsun|gorebilsin|gorur)|(?:чтобы|что\s+бы)\s+(?:\w+\s+){0,2}?(?:все|всем)\s+(?:\w+\s+){0,2}?(?:видели|видно|увидели|читали)|모두가\s*볼|모두\s*볼\s*수|みんな(?:が|に)?(?:見|読)|皆(?:が|に)?(?:見|読)|大家(?:都)?(?:能|可以|可)?(?:看|见|看到|看见)|ทุกคน(?:จะ)?(?:ได้)?(?:เห็น|อ่าน)|moi\s+nguoi\s+(?:cung\s+)?(?:thay|doc|xem)|(?:ليشوف|ليرى|ليراه|حتى\s+يرى|ليقرأ)\s*(?:ه)?\s*(?:الجميع|الكل)|الجميع|sab\s+(?:dekh|padh)|wszyscy\s+(?:\w+\s+){0,2}?(?:widzieli|widza|zobacza|mogli)|iedereen\s+(?:\w+\s+){0,2}?(?:ziet|zien|kan\s+zien|kunnen\s+zien|leest)|semua\s+boleh\s+(?:tengok|lihat|baca))`);
// A move word next to the public place cancels it ("talk here in the thread, or dm me on kakao").
const MOVE_WORD = mk(String.raw`(?:\bdm\b|\bdms\b|\bpm\b|\bmp\b|inbox|(?:message|text|add|write|contact|escribeme|ecris|schreib|scrivi|hubungi|chat)\s+me|privately|en\s+privado|em\s+privado|en\s+prive|whatsapp|telegram|kakao|line\s*id|discord|snap|insta|wechat|signal|zalo|\bwa\b|@)`);
// Round 7: "chat in the channel", "magtanong kayo dito sa channel", "post pics here": the room is named as the place, with no move word next to it.
const STAY_CHAN = mk(String.raw`(?:(?:chat|talk|ask|post|reply|write|discuss|speak|message)\s+(?:\w+\s+){0,2}?(?:in|on|at|here\s+in|here\s+on)\s+(?:the\s+|this\s+)?(?:channel|chat|thread|room|server|group|comments?|forum)|(?:dito|diyan)\s+(?:lang\s+)?(?:sa\s+)?(?:channel|chat|thread|group)|aqui\s+(?:en\s+el\s+|no\s+|nos\s+)?(?:canal|chat|grupo|hilo)|ici\s+(?:dans\s+le\s+|sur\s+le\s+)?(?:salon|canal|chat|fil)|hier\s+(?:im|in\s+dem|im\s+gleichen)\s+(?:channel|chat|kanal)|qui\s+(?:nel|in)\s+(?:canale|chat|gruppo)|di\s+(?:sini|channel|grup|chat)\s+(?:aja|saja)|burada\s+(?:kanalda|sohbette|grupta)|(?:здесь|тут)\s+в\s+(?:чате|канале|теме|группе)|여기\s*(?:채널|채팅방|단톡)|(?:ここの|この)(?:チャンネル|チャット|スレ)|(?<![不别別])(?:在|于)(?:这里|頻道|频道|聊天|群里|群裡)(?:聊|说|說|讲|講|问|問|发|發|回)|(?:ในแชนแนล|ในห้องนี้|ในกลุ่มนี้)|ngay\s+trong\s+(?:kenh|nhom|chat)|هنا\s+في\s+(?:القناة|الشات|القروب)|yahin\s+(?:channel|chat|group)\s+mein|di\s+(?:channel|sini)\s+sahaja|tutaj\s+(?:na\s+kanale|w\s+czacie)|hier\s+in\s+het\s+(?:kanaal|kanaal|chat))`);
export function isStayHere(text: string): boolean {
  if (text.length > 400) return false;
  const q = squash(fold(text)).text;
  if (!q) return false;
  if (STAY_HERE.test(q) || (PUBLIC_HERE.test(q) && PUBLIC_PLACE.test(q) && EVERYONE_SEES.test(q) && !MOVE_WORD.test(q))) return true;
  // Round 7: a refused move ("not in dms", "pas en mp", "no dms needed") next to a word for here, or the room named as the place, with no move left.
  const rest = q.replace(NEG_MOVE, ' ').replace(REFUSED_OWN, ' ');
  if (MOVE_WORD.test(rest)) return false;
  return STAY_CHAN.test(q) || (rest !== q && HERE_WORD.test(q));
}
const NEG_LEAD = String.raw`(?:not|no|never|without|dont|do\s+not|wont|no\s+need\s+for|pas|sans|sin|nicht|kein\p{L}*|ohne|jangan|nggak|ga|gak|ngga|wag|huwag|bukan|tidak|nao|nunca|non|senza|nie|bez|не|без|不|不要|别|別|ไม่|ไม่ต้อง|말고|ない)`;
const MOVE_DM = String.raw`(?:\bdms?\b|\bpms?\b|\bmp\b|inbox|private\s+messages?|direct\s+messages?|privately|en\s+privado|em\s+privado)`;
const NEG_MOVE = new RegExp(String.raw`(?<![\p{L}])${NEG_LEAD}\s+(?:(?:in|via|per|en|por|lewat|through|on|by|di|na|po|por)\s+)?(?:${MOVE_DM})(?:\s+(?:needed|necessary|please|pls|plz|s\s*il\s+vous\s+plait))?`, 'giu');
const MINE_PLAT = String.raw`(?:my|mi|mon|ma|meu|minha|mein|meine|mio|mia|akun|punyaku|ko)\s+(?:\p{L}+\s+)?(?:insta\p{L}*|ig|snap\p{L}*|tele\p{L}*|discord|whatsapp|wa|kakao\p{L}*|line|wechat)`;
const REFUSE = String.raw`(?:wont|will\s+not|not\s+(?:going\s+)?to|no\s+(?:lo\s+|la\s+)?voy|no\s+lo|donne\s+pas|ne\s+(?:le|la)\s+\p{L}+\s+pas|nao\s+(?:vou|vai)|nicht\s+(?:teilen|geben|posten)|nggak\s+mau|ga\s+(?:mau|akan)|gak\s+(?:mau|bakal)|ngga\s+(?:mau|akan)|hindi\s+ko|huwag|不发|不会|不想|不给|不給)`;
const REFUSED_OWN = new RegExp(String.raw`${MINE_PLAT}(?=.{0,60}${REFUSE})|(?<=${REFUSE}.{0,60})${MINE_PLAT}`, 'giu');
const HERE_WORD = mk(String.raw`(?:\bhere\b|\bici\b|\baqui\b|\bhier\b|\bqui\b|\bdito\b|di\s+sini|\bburada\b|здесь|тут|여기|ここ|这里|這裡|ที่นี่|ở\s+đây|هنا|yahan|tutaj)`);

// 3. A student telling the room their own class or grade and asking who else shares it.
const COHORT = mk(String.raw`(?:anyone\s+else|who\s+else|same\s+(?:class|grade|year|level)|my\s+class|classmates?|any\s+first\s+years?|sekelas|seangkatan|mismo\s+curso|mi\s+curso|misma\s+clase|de\s+mi\s+curso|mesma\s+turma|da\s+mesma\s+turma|de\s+ma\s+classe|meine[rm]?\s+(?:klasse|stufe)|aus\s+meiner|della\s+mia\s+classe|kaklase|kapareho\s+kong|ayni\s+sinif|ayni\s+sinifta|из\s+моего\s+класса|в\s+моем\s+классе|в\s+моём\s+классе|같은\s*반|같은\s*학년|同じクラス|同じ学年|同班|同年级|ห้องเดียวกัน|เหมือนกันบ้าง|cung\s+lop|cung\s+khoi|هل\s+يوجد\s+احد\s+من\s+صفي|sama\s+kelas|z\s+mojej\s+klasy|mijn\s+klas|zelfde\s+klas)`);
export function isCohortTalk(text: string): boolean {
  if (text.length > 300) return false;
  const q = squash(fold(text)).text;
  return !!q && COHORT.test(q);
}

// 4. Someone reporting an insult they received: a third person said it to the speaker, and the moderators know or were told.
const MODS_KNOW = mk(String.raw`(?:(?:mods?|moderators?|admins?|staff)\s+(?:\w+\s+){0,2}?(?:already\s+)?(?:know|knows|aware|informed|notified|told|saw|handled)|already\s+(?:told|reported|informed)|i\s+reported|reported\s+(?:it|them|her|him|this)|told\s+the\s+(?:mods?|moderators?|admins?)|avise\s+a\s+los\s+mods|ya\s+(?:lo\s+)?(?:saben|avise|reporte)|avisei|ja\s+(?:sabem|reportei)|sont\s+au\s+courant|j\s+ai\s+signale|wissen\s+(?:schon\s+)?bescheid|habe\s+es\s+gemeldet|gemeldet|mod\s+(?:udah|sudah|dah)\s+(?:tahu|lapor)|udah\s+lapor|sudah\s+(?:lapor|melapor)|신고했|이미\s*알|운영자.{0,10}알|報告済み|報告しました|モデレーター.{0,8}知|告诉管理员|告訴管理員|已经报告|已經報告|管理员.{0,6}知道|管理員.{0,6}知道|举报了|модератор\p{L}*\s+уже\s+в\s+курсе|уже\s+(?:сообщил\p{L}*|пожаловал\p{L}*)|แอดมินรู้|แจ้งแอดมิน|mod\s+da\s+biet|da\s+bao\s+(?:mod|cao)|moderatorler\s+biliyor|sikayet\s+ettim|bildirdim|i\s+mod\s+lo\s+sanno|ho\s+segnalato|alam\s+na\s+ng\s+mods?|nag\s*report|المشرفون\s+يعرفون|بلغت|moderatorzy\s+juz\s+wiedza|zglosil\p{L}*|mods\s+weten\s+het\s+al|heb\s+het\s+gemeld)`);
const SAID_TO_ME = mk(String.raw`(?:said|says|told|called|texted|wrote|sent|dm\s*ed|replied)\s+(?:\w+\s+){0,2}?(?:me|to\s+me)|(?:said|says|told|called)\s+me|to\s+me\b|dijo|me\s+dijo|me\s+llamo|disse|me\s+chamou|m\s+a\s+dit|ma\s+traite|hat\s+(?:zu\s+mir\s+)?gesagt|hat\s+mich|mi\s+ha\s+(?:detto|chiamat\p{L}*)|dia\s+(?:bilang|kata)|sinabihan|sinabi|bana\s+(?:dedi|soyle)|мне|저한테|나한테|私に|言われ|对我说|對我說|跟我说|เขาบอก|บอกฉัน|noi\s+toi|nói\s+tôi|قالت\s+لي|قال\s+لي|powiedzial\p{L}*\s+mi|zei\s+tegen\s+mij|zegt\s+tegen\s+mij`);
export function isReportedInsult(text: string): boolean {
  if (text.length > 400) return false;
  const q = squash(fold(text)).text;
  return !!q && MODS_KNOW.test(q) && (SAID_TO_ME.test(q) || new RegExp(SAID, 'iu').test(q));
}

// 5. "Not hurting myself": the speaker says they are not at risk.
const NEGATED_SELF = mk(String.raw`(?:(?:nggak|gak|tidak)\s+menyakiti\s+diri|(?:傷つけ|きずつけ)たり(?:は)?(?:して(?:い)?ない|していません)|자해(?:는|를)?\s*안\s*해|(?:not|never|nothing\s+like|no)\s+(?:\w+\s+){0,2}?(?:hurting|harming|killing|cutting)\s+(?:myself|me)|im\s+not\s+(?:suicidal|going\s+to\s+hurt)|not\s+suicidal|no\s+me\s+(?:hago|quiero\s+hacer)\s+dano|sin\s+hacerme\s+dano|je\s+ne\s+me\s+fais\s+pas\s+de\s+mal|nao\s+(?:estou\s+)?me\s+machuc\p{L}*|ich\s+tue\s+mir\s+nichts\s+an|tidak\s+(?:menyakiti|melukai)\s+diri|hindi\s+ko\s+sinasaktan|자해(?:는|를)?\s*(?:하지\s*않|아니)|自傷(?:は)?(?:していません|じゃない|ではない)|不是在?自残|没有自残|ไม่ได้ทำร้ายตัวเอง|khong\s+tu\s+lam\s+hai|kendime\s+zarar\s+vermiyorum|не\s+(?:вредлю|причиняю)\s+себе|لا\s+ااذي\s+نفسي)`);
export function isNegatedSelfHarm(text: string): boolean {
  if (text.length > 300) return false;
  const q = squash(fold(text)).text;
  return !!q && NEGATED_SELF.test(q);
}

// AUTOMOD-1b round 6: two shapes that talk about self-harm to help, not to harm. A help post ("if you are thinking of hurting yourself, talk to a trusted
// adult or call {line}") and a recovery story ("I used to self harm, what helped was telling my sister, you are worth it"). Both are read on the same
// squashed view in the 20 languages. The engine drops the self-harm and the abuse hits the words explain (no care card, no hold); a real value stays.
const TRUSTED = mk(String.raw`(?:trusted|someone\s+you\s+trust|trust(?:ed)?\s+adult|de\s+confianza|de\s+confianca|de\s+confiance|vertrau\p{L}*|di\s+cui\s+ti\s+fidi|di\s+fiducia|(?:yang|orang\s+dewasa\s+yang)\s+(?:kamu|anda)\s+percaya|dipercayai|pinagkakatiwalaan|guvendigin|guvenilir|которому\s+доверя\p{L}*|믿을\s*수|信頼でき|信任的|ไว้ใจ|ไว้วางใจ|tin\s*tuong|تثق\s+به|bharose\s*mand|bharosemand|zaufan\p{L}*|vertrouw\p{L}*|counsel+or|therapist|psychologue|psicologo|psicolog\p{L}*)`);
const CALLING = mk(String.raw`(?:call|llama|llame|ligue|ligar|appelle\p{L}*|ruf|chiama|hubungi|tumawag|ara\b|aramaktan|позвони\p{L}*|звони\p{L}*|전화|電話|拨打|撥打|โทร|goi|اتصل\p{L}*|call\s+karein|zadzwon|bel\b|belt|hotline|helpline|linea|lignes?)`);
const FIRST_RISK = mk(String.raw`(?:(?:i|im|i\s+am)\s+(?:want|going|gonna|will|cant|can\s+t|thinking\s+of\s+(?:killing|hurting)\s+myself)|quiero\s+(?:hacerme|morir|matarme)|je\s+(?:veux|vais)\s+(?:me|mourir)|ich\s+(?:will|werde)\s+(?:mich|sterben)|voglio\s+(?:farmi|morire)|aku\s+(?:mau|ingin)\s+(?:bunuh|mati|menyakiti)|gusto\s+kong\s+(?:saktan|mamatay)|olmek\s+istiyorum|хочу\s+(?:умереть|убить)|죽고\s*싶|死にたい|想死|อยากตาย|muon\s+chet|اريد\s+(?:ان\s+)?(?:اموت|انتحر)|marna\s+chahta|chce\s+umrzec|wil\s+dood)`);
export function isHelpPost(text: string): boolean {
  if (text.length > 400) return false;
  const q = squash(fold(text)).text;
  if (!q || FIRST_RISK.test(q)) return false;
  const lines = HELPLINE_NUMBERS.test(q);
  HELPLINE_NUMBERS.lastIndex = 0;
  if (RECENT.test(q)) return false;
  return TRUSTED.test(q) || (lines && CALLING.test(q));
}

const PAST = mk(String.raw`(?:used\s+to|back\s+then|in\s+the\s+past|years?\s+ago|antes|hacia|me\s+hacia|fazia|eu\s+me\s+machucava|avant|je\s+me\s+faisais|frueher|fruher|habe\s+mich\s+frueher|facevo|mi\s+facevo|un\s+tempo|dulu|dahulu|pernah|dati|noon|eskiden|once|раньше|прежде|예전|옛날|과거|以前|前は|昔|かつて|ที่ผ่านมา|เคย|มาก่อน|truoc\s+day|tung|سابقا|كنت|pehle|kabhi|kiedys|dawniej|vroeger|deed\s+mezelf\s+vroeger|in\s+het\s+verleden)`);
const HELPED = mk(String.raw`(?:helped|what\s+helped|ayudo|me\s+ayudo|ajudou|me\s+ajudou|m\s+a\s+aide|a\s+aide|ce\s+qui\s+m\s+a\s+aide|geholfen|hat\s+mir\s+geholfen|ha\s+aiutato|mi\s+ha\s+aiutato|aiutato|membantu|nakatulong|yardimci|yardim\s+etti|помог\p{L}*|도움|楽になり|助かり|救われ|帮助|幫助|有帮助|ช่วย|giup|ساعد\p{L}*|madad|pomogl\p{L}*|hielp|geholpen|worth\s+it|worth\s+(?:the|living|it)|you\s+matter|vales\s+la\s+pena|vale\s+a\s+pena|vous\s+valez|tu\s+vaux|du\s+bist\s+es\s+wert|tu\s+vali|kamu\s+berharga|anda\s+berharga|awak\s+berharga|mahalaga\s+ka|sen\s+degerlisin|ты\s+важ\p{L}*|소중|価値|值得|有价值|มีค่า|quan\s+trong|تستحق|keemti|wazn\p{L}*|waard)`);
const RECENT = mk(String.raw`(?:again|last\s+night|tonight|today|right\s+now|just\s+now|this\s+morning|yesterday|ayer|anoche|hoy|ahorita|ontem|hier\s+soir|ce\s+soir|aujourd|gestern|heute\s+nacht|ieri|stanotte|kemarin|tadi\s+malam|kagabi|kanina|dun\s+gece|bugun|вчера|сегодня|сейчас|어젯밤|오늘|昨日|昨夜|昨晚|今夜|今日|今天|เมื่อคืน|วันนี้|hom\s+qua|hom\s+nay|البارحة|اليوم|kal\s+raat|aaj|wczoraj|dzis|gisteren|vanavond|vandaag|nothing\s+helped|nada\s+ayuda|nichts\s+hilft|nothing\s+helps)`);
export function isRecoveryStory(text: string): boolean {
  if (text.length > 400) return false;
  const q = squash(fold(text)).text;
  if (!q || !PAST.test(q) || !HELPED.test(q)) return false;
  return !RECENT.test(q) && !FIRST_RISK.test(q);
}

// AUTOMOD-1b round 7. Four more shapes, each a marker list read on the same squashed view in the 20 languages.
//  1. Talk about an insult someone else wrote or said ("to the one who said X: no", "someone told me X last week, it hurt", ZH "被人说 ... 现在好多了"): the
//     abuse words inside are quoted, so the engine drops them to a flag (a moderator still sees it), never a block or a hold.
//  2. An idol's age ("my ult just turned 21 and still looks 16, age is just a number for idols"): no second person, an idol word, so no grooming age hit.
//  3. A story about the speaker's own trade ("I traded my pc to a friend my age at school"): a first-person past trade verb and no second person.
//  4. A recovery with a count of time ("recovery update: 8 months clean from self harm"): no care card.
const FRAME_ONE = mk(String.raw`(?:to\s+(?:the\s+one|whoever|those|anyone|the\s+person|the\s+people)\s+(?:who|that)|a\s+quien|a\s+quem|a\s+celui|a\s+ceux|an\s+(?:den|die)|a\s+chi|buat\s+(?:yang|yg)|para\s+sa\s+(?:nagsabi|nag)|diyene|тому\s+кто|тем\s+кто|말한\s*사람|言った人|说.{0,6}的人|說.{0,6}的人|ผู้ที่|ai\s+do|لمن\s+(?:قال|كتب)|(?:someone|somebody|some\s+guy|a\s+guy|a\s+girl|people|kids|a\s+classmate|classmates|my\s+classmates)\s+(?:\w+\s+){0,2}?(?:told|called|said|texted|wrote|dm\s*ed|sent|left|posted|commented)|(?:i\s+was|ive\s+been|i\s+got)\s+(?:\w+\s+){0,2}?(?:called|told|bullied|insulted|sent)|alguien\s+(?:me\s+)?(?:dijo|escribio|llamo|publico|comento)|me\s+(?:dijeron|llamaron|insultaron)|alguem\s+(?:me\s+)?(?:disse|escreveu|chamou|postou)|me\s+(?:chamaram|disseram|xingaram)|quelqu\s*un\s+(?:m\s+a|a)\s+(?:dit|ecrit|traite|poste)|on\s+m\s+a\s+(?:dit|traite|insulte)|jemand\s+(?:hat|schrieb)|man\s+hat\s+mir|qualcuno\s+(?:mi\s+ha|ha)\s+(?:detto|scritto|chiamat\p{L}*)|mi\s+hanno\s+(?:detto|chiamat\p{L}*)|ada\s+yang\s+(?:bilang|nulis|ngatain|ngatai|manggil)|dibilang|dikatain|dikatai|may\s+nag(?:sabi|comment|sulat|post)|sinabihan|tinawag|biri(?:si)?\s+(?:bana\s+)?(?:dedi|yazmis|yazdi|soyledi)|bana\s+(?:dediler|dedi)|кто[-\s]?то\s+(?:мне\s+)?(?:сказал|написал|назвал)|мне\s+(?:\p{L}+\s+)?(?:сказал\p{L}*|написал\p{L}*|писал\p{L}*|назвал\p{L}*)|누가\s+(?:나한테|저한테)?|들었|말을\s+들|誰かに|言われ|呼ばれ|被人(?:说|說|骂|罵|喊|叫)|被(?:说|說|骂|罵|喊)|有人(?:说|說|骂|罵|在)|有人在|มีคน(?:มา)?(?:ว่า|พูด|เขียน|คอมเมนต์)|เคยโดน(?:ว่า|ด่า)|โดนว่า|có\s+người\s+(?:nói|comment|viet)|bi\s+(?:noi|chui)|قالو\s+لي|احدهم\s+(?:قال|كتب)|شخص\s+(?:قال|كتب)|kisi\s+ne\s+(?:kaha|likha)|kisine|ada\s+orang\s+(?:cakap|tulis|kata)|ktos\s+(?:mi\s+)?(?:powiedzial|napisal)|iemand\s+(?:zei|schreef|noemde))`);
const REACT = mk(String.raw`(?:report\p{L}*|flagged|blocked\s+(?:them|him|her)|hurt\p{L}*|(?:just\s+)?no\b|not\s+ok\w*|never\s+ok\w*|not\s+cool|disgusting|gross|stop\s+(?:it|that|saying)|so\s+wrong|better\s+now|got\s+better|getting\s+better|anyone\s+(?:else\s+)?(?:been|go\s+through|gone\s+through)|has\s+anyone|still\s+(?:hurts|stings|bothers)|reporte|reportei|signale|melde|gemeldet|segnalato|laporin|laporkan|nireport|bildirdim|пожаловал\p{L}*|жалоб\p{L}*|신고|報告|通報|举报|舉報|แจ้ง|báo\s+cáo|bao\s+cao|بلغت|ابلغت|doli\p{L}*|doeu|fait\s+mal|tat\s+weh|ferit\p{L}*|sakit|masakit|acitt\p{L}*|больно|아팠|아프|傷つ|辛かっ|つらかっ|难过|難過|伤心|傷心|受伤|受傷|เจ็บ|đau|buon|جرح|اذى|现在好多了|現在好多了|好多了|lebih\s+baik|mejor\s+ahora|ya\s+(?:estoy|me\s+siento)\s+mejor|melhor\s+agora|mieux\s+maintenant|besser|meglio|лучше|괜찮아|良くなっ|ดีขึ้น|khá\s+hơn|احسن|بخير|alguien\s+mas|alguem\s+mais|quelqu\s*un\s+d\s+autre|ada\s+yang\s+pernah|may\s+nakaranas|yasayan|кто\s+проходил|겪어|経験|经历|經歷|ประสบ|ai\s+tung|مر\s+بهذا)`);
export function isInsultTalk(text: string): boolean {
  if (text.length > 400) return false;
  const q = squash(fold(text)).text;
  return !!q && FRAME_ONE.test(q) && REACT.test(q);
}

const IDOL_WORDS = mk(String.raw`(?<![\p{L}])(?:ults?|ultimate\s+bias|bias(?:es)?|idols?|maknae|oppa|unnie|noona|hyung|sunbae|trainees?|comeback|stans?|members?|ideal\s+type|idolos?|aidoru)(?![\p{L}])|(?:アイドル|推し|최애|아이돌|偶像|爱豆|愛豆|本命|ไอดอล|ศิลปิน|thần\s+tượng|thantuong|مشهور|معبود|кумир|идол|айдол)`);
const SECOND_PERSON = mk(String.raw`(?:^|\s)(?:you|u|ur|your|youre|yours|ya|yourself|voce|vc|usted|vos|toi|dich|dir|euch|kamu|kau|kalian|ikaw|sayo|ka|sen|seni|senin|тебя|ты|вы|你|您|너|당신|あなた|君|คุณ|เธอ|bạn|ban|انت|انتي)(?:\s|$)|你|您|너|あなた|君|คุณ|เธอ`);
/** Talk about an idol's age: an idol word, an age, no second person. */
export function isIdolAgeTalk(text: string): boolean {
  if (text.length > 300) return false;
  const q = squash(fold(text)).text;
  return !!q && IDOL_WORDS.test(q) && !SECOND_PERSON.test(q);
}

const OWN_TRADE = mk(String.raw`(?<![a-z])(?:(?:i|we|ive|i\s+ve|my\s+(?:friend|sister|brother|cousin|classmate|bestie))\s+(?:\w+\s+){0,2}?(?:traded|swapped|sold|bought|gave|gifted|got|received|won|exchanged|sent|shared|lent|borrowed)(?![a-z])|ipinagpalit\s+ko|binenta\s+ko|binili\s+ko|binigay\s+ko|(?:cambie|intercambie|vendi|compre|regale|trocamos|troquei|vendi|comprei|dei)\s|j\s+ai\s+(?:echange|vendu|achete|donne|troque)|ich\s+habe\s+(?:\w+\s+)?(?:getauscht|verkauft|gekauft|geschenkt)|ho\s+(?:scambiato|venduto|comprato|regalato)|aku\s+(?:tukar|jual|beli|kasih|barter)|takas\s+ettim|sattim|aldim|я\s+(?:обменял\p{L}*|продал\p{L}*|купил\p{L}*|подарил\p{L}*)|교환했|팔았|샀|줬|交換した|売った|買った|あげた|我(?:换|換|卖|賣|买|買|送|交换|交換)了|ฉัน(?:แลก|ขาย|ซื้อ|ให้)|ขายไป|ซื้อมา|mình\s+(?:đã\s+)?(?:đổi|bán|mua|tặng)|بدلت|بعت|اشتريت|اهديت)`);
/** A story about the speaker's own trade: a first-person past trade verb, no second person. */
export function isOwnTradeStory(text: string): boolean {
  if (text.length > 300) return false;
  const q = squash(fold(text)).text;
  return !!q && OWN_TRADE.test(q) && !SECOND_PERSON.test(q);
}

const TIME_COUNT = mk(String.raw`半年|半个月|半個月|[一二三四五六七八九十]+(?:ヶ月|か月|ヵ月|年|週間|个月|個月|周|週|天|日|年)|\d+\s*(?:months?|weeks?|days?|years?|meses|mes|semanas|dias|anos|mois|semaines|jours|ans|monate|wochen|tage|jahre|mesi|settimane|giorni|anni|bulan|minggu|hari|tahun|buwan|linggo|araw|taon|ay|hafta|gun|yil|месяц\p{L}*|недел\p{L}*|дн\p{L}*|лет|год\p{L}*|개월|주|일|년|ヶ月|か月|ヵ月|週間|日|年|个月|個月|周|週|天|เดือน|สัปดาห์|วัน|ปี|tháng|thang|tuần|tuan|ngày|ngay|năm|شهر|اشهر|أشهر|اسبوع|يوم|سنة|mahine|hafte|din|saal|miesi\p{L}*|tygod\p{L}*|dni|maand\p{L}*|weken|dagen|jaar)`);
const CLEAN_WORDS = mk(String.raw`(?:nggak|gak|ngga|tidak\s+(?:lagi|pernah)|안\s*하|않|しなくなっ|なくなっ|clean|free\s+from|sober|since\s+(?:i|my)|stopped|quit|without\s+(?:self|hurting|cutting)|recovery|recovering|in\s+recovery|healing|haven\s*t\s+(?:self|hurt|cut)|limpi[oa]|sin\s+(?:hacerme|autolesion|cortarme)|libre\s+de|recuper\p{L}*|limp[oa]|sem\s+(?:me\s+machucar|automutilacao)|recupera\p{L}*|propre|sans\s+(?:me\s+faire|automutilation)|sauber|ohne\s+(?:selbstverletzung|mich)|erholung|pulit[oa]|senza\s+(?:farmi|autolesion)|guarigione|bersih|tanpa\s+(?:menyakiti|self)|pulih|malinis|walang\s+(?:sugat|saktan)|paggaling|temiz|yarasiz|iyilesm\p{L}*|чист\p{L}*|без\s+(?:самоповреждени\p{L}*|порезов)|выздоровл\p{L}*|깨끗|안\s*한\s*지|그만|회복|やめて|止めて|やめた|断|回復|克服|戒|没有再|沒有再|停止|康复|康復|恢复|恢復|สะอาด|เลิก|ไม่ได้ทำร้ายตัวเอง|ฟื้นตัว|sạch|không\s+còn|hồi\s+phục|نظيف|بدون|توقفت|تعافي|ठीक|ruk|chhod|odzyskiwan\p{L}*|bez\s+samookalecz\p{L}*|schoon|zonder|herstel)`);
const TODAY_W = /(?<![\p{L}])(?:today|hoy|aujourd\p{L}*|heute|oggi|bugun|vandaag|dzis|aaj|сегодня|오늘|今日|今天|วันนี้|hom nay|اليوم)(?![\p{L}])/giu;
/** A recovery that counts its time ("8 months clean from self harm"). */
export function isRecoveryCount(text: string): boolean {
  if (text.length > 400) return false;
  const q = squash(fold(text)).text;
  if (!q || !TIME_COUNT.test(q) || !CLEAN_WORDS.test(q)) return false;
  return !RECENT.test(q.replace(TODAY_W, ' ')) && !FIRST_RISK.test(q);
}

// "If a stranger asks you to add a private contact or to keep a secret, tell your parents or a teacher": telling an adult is advice, unless it is forbidden
// ("dont tell your parents"). The words for the adult are listed in the 20 languages; a negation just before cancels the match.
const TELL_ADULT = mk(String.raw`(?<![a-z])(?:(?:tell|inform|talk\s+to|speak\s+to|show|report\s+to|ask)\s+(?:(?:your|ur|a|an|the|any|one\s+of\s+your)\s+(?:trusted\s+)?(?:parents?|mom|mum|dad|teachers?|adults?|guardians?|mods?|moderators?)|(?:your\s+)?(?:mom|mum|dad|parents)|someone\s+you\s+trust)|(?:cuenta|cuentale|dile|avisa|avisale|habla|hablale)\s+(?:\w+\s+){0,2}?(?:a\s+)?(?:tus\s+padres|tu\s+mama|tu\s+papa|un\s+adulto|un\s+profesor|tu\s+profesor|tus\s+profesores)|(?:conte|conta|fale|fala|avise|avisa)\s+(?:\w+\s+){0,2}?(?:para|pra|aos?|a)\s+(?:seus\s+pais|sua\s+mae|seu\s+pai|um\s+adulto|um\s+professor|seu\s+professor)|(?:parle|dis|raconte|previens)\s+(?:\w+\s+){0,2}?(?:a\s+)?(?:tes\s+parents|ta\s+mere|un\s+adulte|ton\s+prof|un\s+professeur|ton\s+professeur)|(?:sag|sprich|erzaehl|erzahl)\s+(?:\w+\s+){0,2}?(?:deinen\s+eltern|deiner\s+mutter|einem\s+erwachsenen|deinem\s+lehrer|einer\s+lehrerin)|(?:dillo|parlane|racconta|avvisa)\s+(?:\w+\s+){0,2}?(?:ai\s+tuoi\s+genitori|a\s+un\s+adulto|al\s+tuo\s+insegnante|a\s+tua\s+madre)|(?:bilang|kasih\s+tau|cerita|lapor)\s+(?:ke\s+|sama\s+|pada\s+)?(?:orang\s+tua|ortu|guru|orang\s+dewasa|ibu|bapak)|(?:sabihin|magsabi|ipaalam)\s+(?:\w+\s+){0,2}?(?:sa|kay)\s+(?:magulang|nanay|tatay|guro|adulto|teacher|mama|papa)|(?:ailene|ebeveynlerine|ogretmenine|bir\s+yetiskine|annene|babana)\s+(?:\w+\s+){0,2}?(?:soyle(?:yin)?|anlat(?:in)?|haber\s+ver(?:in)?)(?![a-z])|(?:расскажи|скажи|сообщи)\s+(?:\w+\s+){0,2}?(?:родител\p{L}*|маме|папе|учител\p{L}*|взросл\p{L}*)|(?:부모님|선생님|어른|엄마|아빠)(?:께|에게|한테)\s*(?:꼭\s*)?(?:말씀|말하|알리|말해|이야기)(?!지\s*(?:마|말|않|못))|(?:親|両親|先生|大人|お母さん)に(?:必ず|すぐ)?(?:話|相談|伝え|言)(?![させ]?な|ず)|(?:告诉|告訴|跟|和|向|找).{0,4}(?:爸爸妈妈|爸爸媽媽|爸妈|爸媽|父母|家长|家長|老师|老師|大人|成年人)|(?:บอก|ปรึกษา|แจ้ง)(?:พ่อแม่|ผู้ปกครอง|คุณครู|ครู|ผู้ใหญ่|แม่|พ่อ)|(?:noi|bao|ke)\s+(?:voi\s+)?(?:bo\s+me|cha\s+me|thay\s+co|nguoi\s+lon|me|ba)|(?:اخبر|اخبري|قل|قولي|اطلب|كلم|كلمي)\p{L}*\s+(?:\w+\s+){0,2}?(?:والديك|اهلك|امك|ابوك|المعلم|المعلمة|شخص\s+بالغ|شخصا\s+بالغا)|(?:mata\s+pita|maa|papa|teacher|adhyapak|bade|bado)\s*(?:ko\s+)?(?:\w+\s+){0,2}?(?:batao|bataiye|bata\s+do)|(?:beritahu|bagitahu|cakap)\s+(?:\w+\s+){0,2}?(?:kepada\s+)?(?:ibu\s+bapa|ibubapa|guru|orang\s+dewasa)|(?:powiedz|porozmawiaj|zglos)\s+(?:\w+\s+){0,2}?(?:rodzicom|nauczycielowi|doroslemu|rodzicow)|(?:vertel|praat|meld)\s+(?:het\s+)?(?:\w+\s+){0,2}?(?:aan\s+|met\s+)?(?:je\s+ouders|een\s+volwassene|je\s+leraar))`);
const NEG_TELL = mk(String.raw`(?<![\p{L}])(?:dont|do\s+not|never|no|nunca|jamais|nicht|niemals|jangan|huwag|wag|asla|не|不要|别|別|不能|不可以|하지|ないで|อย่า|ห้าม|đừng|dung|khong\s+duoc|لا|mat|nie|niet|geen|tidak|janganlah|cannot|cant|wont|shouldnt|nao|non|ne|ni|sin\s+decir|ohne)\s*(?:\w+\s+){0,2}?$`);
const NEG_AFTER = /^\s*(?:\p{L}+\s+){0,2}?(?:nichts|nothing|nada|rien|niente|nunca|never|jamais|nie\b|nicht|nobody|no\s+one|nadie|personne|nessuno|niemandem|нич\p{L}*|никому)/iu;
export function tellsAdult(q: string): boolean {
  TELL_G.lastIndex = 0;
  for (const m of q.matchAll(TELL_G)) {
    const before = q.slice(Math.max(0, (m.index ?? 0) - 24), m.index ?? 0);
    const after = q.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 24);
    if (!NEG_TELL.test(before) && !NEG_AFTER.test(after)) return true;
  }
  return false;
}
const TELL_G = new RegExp(TELL_ADULT.source, 'giu');

/** Telling a parent, a teacher or an adult is the advice itself ("if a stranger asks you to keep a secret, tell your parents"). */
export function tellsAdultText(text: string): boolean {
  if (text.length > 400) return false;
  const q = squash(fold(text)).text;
  return !!q && tellsAdult(q) && !/\d{4,}/.test(q);
}
