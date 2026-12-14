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
const MOVE_WORD = mk(String.raw`(?:\bdm\b|\bdms\b|\bpm\b|\bmp\b|inbox|(?:message|text|add|write|contact|escribeme|ecris|schreib|scrivi|hubungi|chat)\s+me|privado|prive|private|privat|whatsapp|telegram|kakao|line\s*id|discord|snap|insta|wechat|signal|zalo|\bwa\b|@)`);
export function isStayHere(text: string): boolean {
  if (text.length > 400) return false;
  const q = squash(fold(text)).text;
  if (!q) return false;
  return STAY_HERE.test(q) || (PUBLIC_HERE.test(q) && PUBLIC_PLACE.test(q) && EVERYONE_SEES.test(q) && !MOVE_WORD.test(q));
}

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
