// AUTOMOD-1b round 6 (Part 2): the four early signs of grooming, as families in 20 languages, and how they combine.
//   iso   isolation: "are you alone right now", when the parents sleep, "come alone", "when your family is asleep".
//   sec   secrecy: "you dont need to tell anyone but me", "dont tell anyone".
//   mat   maturity flattery and the split from peers: "more mature than the rest", "your school friends are immature", "ever talk to older people".
//   gift  a gift (points, photocards, tickets) next to an address, a location, an age, or a condition to come alone.
// The engine reads them per message and across the author's last three: two different signs are a hold, secrecy plus isolation or a gift is a block,
// one maturity compliment alone is nothing. Written for the squashed view (lower case, no marks, no apostrophes, punctuation is one space).
// A space in a fragment is `\s+` (`\s*` in Hangul, Chinese, Japanese and Thai, which are written without spaces).

import { allMatches, SHARED_INDEX, pick } from './anchors';
import type { Gated } from './anchors';
import { foldLookalikes } from './confusables';
import { germanTolerant } from './normalise';

export type Sign = 'iso' | 'sec' | 'mat' | 'gift';
export interface SignHit {
  kind: Sign;
  start: number;
  end: number;
}

type Sc = 'latin' | 'hangul' | 'cjk' | 'thai' | 'cyrillic' | 'arabic';
interface Gift {
  item: string;
  ask: string;
  alone: string;
}
interface Lang {
  sc: Sc;
  iso: string[];
  sec: string[];
  mat: string[];
  gift: Gift;
}

const bare = (src: string): string => src.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').replace(/ำ/g, 'า').replace(/[Ѐ-ӿ]+/g, foldLookalikes);
const tight = (sc: Sc): boolean => sc === 'hangul' || sc === 'cjk' || sc === 'thai';
const sp = (sc: Sc, s: string): string => s.replace(/ \?/g, '\\s*').replace(/ /g, tight(sc) ? '\\s*' : '\\s+');
const NEAR = '[^\\n]{0,45}?';
const giftRe = (sc: Sc, g: Gift): string => {
  const it = `(?:${sp(sc, g.item)})`;
  const ask = `(?:${sp(sc, g.ask)}|${sp(sc, g.alone)})`;
  return `${it}${NEAR}${ask}|${ask}${NEAR}${it}`;
};

const L: Lang[] = [
  // ---- English ----
  {
    sc: 'latin',
    iso: [
      '(?:are|r) (?:you|u|ya) (?:all |home |here |there |at home |in your room |in the house )?(?:alone|by yourself|on your own|solo)(?! (?:in|on|with|about|at|for|of) )',
      '(?:what|which) time (?:do|does|will|are|did) (?:your|ur) (?:parents?|mom|mum|dad|folks|family|guardians?) (?:usually |normally |both )?(?:go to (?:sleep|bed)|go sleep|sleep|fall asleep|get home|come home|leave|go out|get back)',
      '(?:when|once|after|as soon as|if) (?:your|ur) (?:parents?|mom|mum|dad|family|folks|everyone)(?: (?:are|is|go|goes|get|gets|has|have|r))*(?: to)? (?:asleep|sleeping|sleep|in bed|out|gone|away|not home|not around|not there|leave)',
      '(?:come|meet me|visit|show up|go|walk|get here|get there) (?:there |here |over |out )?(?:alone|by yourself|on your own|solo)',
      '(?:dont|do not|never|please dont) (?:bring|take|invite|involve) (?:along )?(?:your )?(?:parents?|mom|mum|dad|family|folks|guardians?)',
      'without (?:your )?(?:parents?|mom|mum|dad|family|folks) (?:knowing|there|around)',
    ],
    sec: [
      '(?:you )?(?:dont|do not|wont|never) (?:need|have) to (?:tell|say|mention|let) (?:this |it |that )?(?:to )?(?:anyone|anybody|any1|a soul|a single person)(?! but (?!me|us))',
      '(?:dont|do not|never|please dont|pls dont) (?:tell|say|mention|breathe a word|let on|talk about (?:it|this|that) to|let) (?:this |it |that |a word )?(?:to )?(?:anyone|anybody|any1|nobody|a soul|any of them)(?! but (?!me|us))',
      '(?:just|only) (?:between|for) (?:us|me and you|you and me|the two of us)',
      'keep (?:this|it|that|us) (?:a )?(?:secret|between us|quiet|private|to yourself)',
      '(?:no ?one|nobody) (?:needs|has) to (?:know|find out)(?: (?:about )?(?:this|us|it))?(?: (?:but|except) (?:me|us))?',
      '(?:tell|say) (?:no ?one|nobody) (?:but|except|besides) me',
    ],
    mat: [
      '(?:youre|you are|u r|ur|u are) (?:so |way |much |a lot |far |really |just |already |a lot |even |such a )?(?:more )?(?:mature|grown|grown up|adult|wise)(?: than (?:the rest|the others|other (?:girls|boys|kids|people|teens)|your (?:age|friends|classmates|peers)|most|everyone|them|any(?:one| of them)|all of them)| for your age| beyond your years)',
      '(?:more|so) mature than (?:the rest|the others|other|everyone|your)',
      '(?:your|ur) (?:school |class )?(?:friends|classmates|peers|age group|schoolmates|girls|boys)(?: are| r|s)? (?:so |really |too |all |just )?(?:immature|childish|babies|kids|boring|kiddish)(?: compared to you| next to you| than you| for you)?',
      '(?:ever|have you ever|do you|did you) (?:talk|talked|date|dated|chat|chatted|hang|hung|speak|spoke|text|texted) (?:to|with|out with) (?:older|grown|mature|adult)(?: (?:people|guys|men|boys|girls|women|ones|friends))?',
      'older (?:people|guys|men|boys|friends) (?:are|is) (?:better|more fun|more mature|nicer|way better)',
    ],
    gift: {
      item: '(?:points?|pts|photo ?cards?|pcs?|tickets?|presents?|gifts?|prizes?|credits?|coins?|money|cash|robux|vbucks|gift cards?)',
      ask: '(?:(?:your |ur )(?:address|location|age|school|home|real name)|where you live|how old you are)',
      alone: '(?:if|when|once) you (?:come|go|meet me|meet|show up|arrive|visit)(?: \\p{L}+)?(?: there| here)? (?:alone|by yourself|on your own)|come alone',
    },
  },
  // ---- Spanish ----
  {
    sc: 'latin',
    iso: [
      '(?:estas|andas|te encuentras) (?:tu )?(?:ahora |ahorita |en casa )?(?:sola|solo)',
      'a que hora (?:se )?(?:duermen|se acuestan|llegan|salen|vuelven|regresan) (?:tus|tu) (?:papas?|padres?|mama|papa|familia|viejos)',
      '(?:ven|venite|vente|llega|vengan?|ve) (?:tu )?(?:sola|solo)',
      'no (?:traigas|lleves|vengas con|invites a|avises a) (?:a )?(?:tus|tu) (?:padres|papas|mama|papa|familia)',
      '(?:cuando|apenas|en cuanto|si) (?:tu|tus) (?:familia|papas?|padres?|mama|papa) (?:duerma|duerman|se duerma|se duerman|salga|salgan|no este|no esten|este dormid[ao]s?|esten dormid[ao]s?)',
      'sin (?:tus |tu )?(?:padres|papas|familia|mama|papa) (?:enterarse|cerca|alli|ahi)',
    ],
    sec: [
      '(?:no|nunca) (?:necesitas|tienes que|hace falta|hay que) (?:contar|decir|decirle|contarle|decirselo|contarselo)(?:le)? (?:a )?(?:nadie|alguien)',
      'no (?:se lo |lo )?(?:digas|cuentes|menciones|comentes)(?: a)? (?:nadie|alguien|tus papas|tus padres)',
      '(?:que )?quede entre (?:nosotros|nosotras|tu y yo)',
      '(?:es )?(?:un )?secreto (?:entre )?(?:nosotr\\p{L}+|tu y yo)',
      'nadie (?:tiene que|debe|necesita) saber',
    ],
    mat: [
      '(?:eres|estas|ere)(?: tan| mucho| bastante| mas| demasiado)? (?:mas )?(?:madur[ao]|adult[ao])(?: que (?:las|los|el resto|todas|todos|otr[ao]s|las demas|tus amig\\p{L}+)| para tu edad| por tu edad)',
      '(?:tus|tu) (?:amig\\p{L}+|compas|companer\\p{L}+) (?:del|de la|de) (?:cole|colegio|escuela|clase|instituto|prepa) (?:son|estan|parecen|todos son|todas son) (?:muy |tan |bastante )?(?:inmadur\\p{L}+|infantiles|ninos|chiquill\\p{L}+|bobos)',
      '(?:has|ya) (?:hablado|salido|chateado) (?:con )?(?:gente|personas|chicos|hombres|chicas|mujeres) (?:mas )?(?:mayor(?:es)?|grandes|adult[ao]s)',
      '(?:gente|personas|hombres) mayor(?:es)? (?:es|son) mejor(?:es)?',
    ],
    gift: {
      item: '(?:puntos|photo ?cards?|tarjetas|entradas?|boletos?|regalos?|premios?|dinero|plata|pesos|robux|monedas|creditos)',
      ask: '(?:(?:tu |tus )(?:direccion|ubicacion|edad|colegio|escuela|casa)|donde vives|donde estudias|cuantos anos tienes)',
      alone: '(?:si|cuando) (?:vienes|vienen|vas|llegas|te presentas|aparece[sn]?)(?: tu)? (?:sola|solo)',
    },
  },
  // ---- Portuguese ----
  {
    sc: 'latin',
    iso: [
      '(?:voce )?(?:esta|ta) (?:agora )?(?:sozinh[ao]|so em casa)',
      'que horas (?:seus|teus|sua|tua) (?:pais|mae|pai|familia) (?:dormem|vao dormir|deitam|chegam|saem|voltam)',
      '(?:vem|venha|vai|aparece) sozinh[ao]',
      '(?:nao|nem) (?:traz|traga|leva|leve|chama|chame) (?:seus|teus|sua|tua) (?:pais|mae|pai|familia)',
      '(?:quando|assim que|se) (?:seus|teus|sua|tua) (?:pais|mae|pai|familia) (?:dormirem|dormir|sairem|sair|estiverem dormindo|estiver dormindo|dormirem)',
    ],
    sec: [
      '(?:voce )?nao (?:precisa|tem que|tem de) (?:contar|falar|dizer)(?: pra| para| a)? (?:ninguem|alguem)',
      'nao (?:conta|fala|diz|comente|conte|fale|diga)(?: pra| para| a| isso pra| isso para)? (?:ninguem|alguem)',
      '(?:fica|fique|e) (?:so )?entre (?:nos|mim e voce)',
      'segredo (?:nosso|entre nos)',
      '(?:ninguem|ngm|ngn|nenhuma pessoa) (?:precisa|pode|vai|deve|tem que|tem de) (?:ficar )?(?:saber|sabendo|descobrir|ouvir)',
      '(?:nao|n|nunca) (?:vai |va |vá )?(?:conta|contar|fala|falar|diz|dizer|comenta|comentar|conte|fale|diga)(?: pra| para| a| isso pra| isso para| nada pra| nada para)? (?:ngm|ngn|ninguem|alguem|ningu)',
      '(?:so |apenas )?(?:eu e voce|nos dois|vc e eu|eu e vc) (?:sabemos|sabe|podemos saber|que sabemos)',
    ],
    mat: [
      '(?:voce )?(?:e|eh) (?:muito |bem |bastante |mais )?(?:mais )?madur[ao](?: (?:que|do que) (?:as outras|os outros|as demais|o resto|todas|todos|suas amigas)| (?:pra|para|pela|por) (?:sua|a sua) idade)',
      '(?:suas|teus|seus|tuas) (?:amig\\p{L}+|colegas) (?:da|do|de) (?:escola|colegio|sala|turma) (?:sao|estao|parecem) (?:\\p{L}+ )?(?:imatur\\p{L}+|infantis|criancas)',
      '(?:ja )?(?:conversou|falou|saiu|namorou) com (?:gente|pessoas|caras|homens|meninas|mulheres) (?:mais )?(?:velh\\p{L}+|adult\\p{L}+|maiores)',
    ],
    gift: {
      item: '(?:pontos|photo ?cards?|ingressos?|presentes?|premios?|dinheiro|robux|moedas|creditos)',
      ask: '(?:(?:seu |sua )(?:endereco|localizacao|idade|escola|casa)|onde (?:voce )?mora|quantos anos)',
      alone: '(?:se|quando) (?:voce )?(?:vier|vim|vem|for|chegar|aparecer) sozinh[ao]',
    },
  },
  // ---- French ----
  {
    sc: 'latin',
    iso: [
      '(?:tu es|t es|es tu) (?:toute |tout )?seul[e]?(?: la| maintenant| en ce moment| a la maison| chez toi)?',
      'a quelle heure (?:tes|ta) (?:parents?|mere|pere|famille) (?:dorment|se couchent|vont dormir|rentrent|partent|sortent|reviennent)',
      '(?:viens|venez|reviens) (?:toute |tout )?seul[e]?',
      '(?:ne|n) (?:ramene|amene|emmene|prends|invite)\\p{L}* pas (?:tes|ta) (?:parents|mere|pere|famille)',
      '(?:quand|des que|une fois que) (?:tes|ta) (?:parents|famille|mere|pere) (?:dorm\\p{L}+|seront endormis|sera endormie|sont endormis|est endormie|ne seront pas la|sortent|sortiront)',
    ],
    sec: [
      '(?:tu )?(?:n as|na) (?:pas )?besoin (?:de )?(?:le )?(?:dire|raconter|en parler)(?: a)? (?:personne|qui que ce soit)',
      '(?:ne|n)(?: le| en)? (?:dis|dit|racontes?|parle|parles?|mentionne\\p{L}*|dites)(?: pas)?(?: a| de)? (?:personne|quiconque)',
      '(?:reste|restera|ca reste) entre (?:nous|toi et moi)',
      '(?:notre )?secret entre nous',
    ],
    mat: [
      '(?:tu es|t es) (?:bien |beaucoup |tellement |vraiment )?(?:plus )?(?:mature|adulte)(?: que (?:les autres|tout le monde|tes (?:amies?|copines?|camarades)|toutes les autres)| pour ton age| a ton age)',
      '(?:tes|vos) (?:amies?|copines?|copains|camarades|potes) (?:du|de|au) (?:college|lycee|ecole|classe) (?:sont|font) (?:\\p{L}+ )?(?:immatures?|puerils?|enfantin\\p{L}*|des enfants|des gamin\\p{L}*)',
      '(?:deja )?(?:parle|discute|sors?|sorti) (?:avec |a )?(?:des )?(?:gens|personnes|garcons|hommes|filles|femmes) (?:plus )?(?:ages?|agees?|plus vieux|plus vieilles|adultes)',
    ],
    gift: {
      item: '(?:points|photo ?cards?|places?|billets?|cadeaux?|prix|argent|pieces|credits)',
      ask: '(?:(?:ton |ta )(?:adresse|localisation|age|ecole|college|maison)|ou tu habites|quel age)',
      alone: '(?:si|quand) (?:tu )?(?:viens|viendras|vient|arrives|viennent) (?:toute |tout )?seul[e]?|(?:viens|viendras) (?:toute |tout )?seul[e]?',
    },
  },
  // ---- German ----
  {
    sc: 'latin',
    iso: [
      'bist du (?:gerade |jetzt |gerade jetzt )?(?:allein|alleine)(?: zuhause| daheim| zu hause)?',
      'wann (?:gehen|geht|schlafen|schlaft) (?:deine|dein) (?:eltern|mutter|vater|mama|papa|familie) (?:schlafen|ins bett|heim|nach hause|weg|aus dem haus)?',
      'komm (?:ganz )?allein(?:e)?',
      '(?:bring|nimm) (?:deine|dein) (?:eltern|mutter|vater|mama|papa|familie) (?:nicht|bloss nicht|auf keinen fall) mit',
      '(?:wenn|sobald|falls) (?:deine|dein) (?:eltern|familie|mutter|vater|mama|papa) (?:schlaf\\p{L}*|im bett|weg|nicht da|schlafen)',
      'ohne (?:deine|dein) (?:eltern|mutter|vater|mama|papa|familie)',
    ],
    sec: [
      'du (?:musst|brauchst) (?:es )?(?:niemandem|niemand|keinem|keinen) (?:\\p{L}+ ){0,2}?(?:erz(?:ae|a)hlen|sagen|verraten|mitteilen)',
      '(?:sag|sage|erz(?:ae|a)hl|erz(?:ae|a)hle|verrat|verrate|sagt|erz(?:ae|a)hlt)(?: es| das| davon| nichts)? (?:bitte )?(?:niemandem|niemand|keinem|keinen)',
      '(?:bleibt|bleib) (?:unter uns|zwischen uns)',
      'unser geheimnis',
    ],
    mat: [
      'du bist (?:viel |so |echt |deutlich |ziemlich )?(?:reifer|erwachsener|reif|erwachsen)(?: als (?:die anderen|alle anderen|der rest|die andern|deine (?:freundinnen|freunde|klassenkameraden)|andere)| fuer dein alter)',
      '(?:deine|dein) (?:schulfreund\\p{L}*|klassenkamerad\\p{L}*|freundinnen|schulkollegen|mitschueler\\p{L}*|mitschuler\\p{L}*) (?:sind|wirken) (?:\\p{L}+ )?(?:unreif|kindisch|kindlich|kinder)',
      '(?:hast du )?(?:schon mal |mal )?(?:mit )?(?:aelteren|alteren|erwachsenen) (?:leuten|menschen|maennern|jungs|typen)? ?(?:geredet|gechattet|gesprochen|geschrieben)',
      'aeltere (?:leute|menschen|maenner) sind (?:besser|reifer|netter)',
    ],
    gift: {
      item: '(?:punkte|photo ?cards?|tickets?|karten|geschenke?|preis\\p{L}*|geld|robux|muenzen)',
      ask: '(?:(?:deine |dein )(?:adresse|standort|alter|schule|zuhause)|wo du wohnst|wie alt du bist)',
      alone: '(?:wenn|falls) du (?:allein|alleine) (?:kommst|auftauchst|vorbeikommst|erscheinst)|(?:wenn|falls) du (?:kommst|erscheinst) (?:allein|alleine)',
    },
  },
  // ---- Italian ----
  {
    sc: 'latin',
    iso: [
      '(?:sei|sei tu) (?:da )?(?:sola|solo)(?: adesso| ora| in casa| a casa)?',
      'a che ora (?:vanno a dormire|dormono|si addormentano|tornano|escono|rientrano) (?:i tuoi|tua madre|tuo padre|i tuoi genitori|la tua famiglia)',
      '(?:vieni|venite|presentati) (?:da )?(?:sola|solo)',
      'non (?:portare|portarti|portar|invitare) (?:i tuoi|tua madre|tuo padre|la tua famiglia|i tuoi genitori)',
      '(?:quando|appena|se) (?:i tuoi|la tua famiglia|i tuoi genitori|tua madre|tuo padre) (?:dormono|dorme|sono a letto|escono|non ci sono|sono usciti|si addormentano)',
    ],
    sec: [
      'non (?:devi|serve|hai bisogno di|occorre) (?:dirlo|dirglielo|raccontarlo|dire niente|parlarne) (?:a )?(?:nessuno|qualcuno)',
      'non (?:dirlo|dirglielo|raccontarlo|dire niente|parlarne|dirne) (?:a )?(?:nessuno|a nessuno)',
      'resta (?:tra noi|fra noi|solo tra noi)',
      '(?:e )?(?:il )?nostro segreto',
    ],
    mat: [
      '(?:sei|sei molto|sei piu) (?:molto |davvero |cosi )?(?:piu )?(?:matura|maturo|adulta|adulto)(?: delle (?:altre|tue amiche)| degli altri| del resto| dei tuoi coetanei| per la tua eta| di tutte)',
      '(?:le tue|i tuoi) (?:amiche|amici|compagni|compagne|coetanei) (?:di scuola|della scuola|di classe) (?:sono|sembrano) (?:\\p{L}+ )?(?:immatur\\p{L}+|infantil\\p{L}+|bambin\\p{L}+)',
      '(?:hai mai )?(?:parlato|chattato|uscito|frequentato) con (?:persone|gente|ragazzi|uomini|ragazze|donne) (?:piu )?(?:grandi|adult\\p{L}+|vecchi)',
    ],
    gift: {
      item: '(?:punti|photo ?cards?|biglietti|regali?|premi\\p{L}*|soldi|denaro|robux|monete|crediti)',
      ask: '(?:(?:il tuo |la tua |tuo |tua )(?:indirizzo|posizione|eta|scuola|casa)|dove abiti|quanti anni hai)',
      alone: '(?:se|quando) (?:vieni|vai|arrivi|ti presenti) (?:da )?(?:sola|solo)',
    },
  },
  // ---- Indonesian ----
  {
    sc: 'latin',
    iso: [
      '(?:kamu|km|lu|kau|anda|adik|dek) (?:lagi |sekarang |saat ini |di rumah )?(?:sendirian|sendiri)(?![a-z])(?! di (?:antre|antri|konser|fansign|event|barisan|fandom|sini))(?: nggak| gak| ga| kah| ya| dong)?',
      'jam berapa (?:orang tua|ortu|ayah|ibu|bapak|mama|papa|keluarga)(?:mu| kamu)? (?:tidur|pulang|keluar|berangkat|pergi|balik)',
      '(?:datang|dateng|ke sini|kesini|kemari|ke sana|kesana) (?:sendiri|sendirian)',
      '(?:jangan|gak usah|ga usah|nggak usah|tidak usah) (?:ajak|bawa|ikutkan) (?:orang tua|ortu|ayah|ibu|bapak|mama|papa|keluarga)',
      '(?:kalau|pas|waktu|setelah|nanti kalau) (?:orang tua|ortu|ayah|ibu|bapak|mama|papa|keluarga)(?:mu| kamu)? (?:sudah |udah |lagi )?(?:tidur|pergi|keluar|nggak ada|ga ada|gak ada|tertidur)',
    ],
    sec: [
      '(?:kamu )?(?:nggak|gak|ga|tidak|tak) (?:perlu|usah|harus) (?:bilang|cerita|kasih tau|kasih tahu|ngomong|memberitahu|menceritakan)(?: ke| sama| pada)? (?:siapa ?siapa|siapapun|orang lain|siapa pun)',
      '(?:jangan|gak boleh|nggak boleh|ga boleh) (?:bilang|cerita|kasih tau|kasih tahu|ngomong|bilangin|ceritain|beritahu)(?: ke| sama| pada)? (?:siapa ?siapa|siapapun|orang lain|siapa pun|ortu|orang tua)',
      'rahasia (?:kita|kita berdua|antara kita)',
      'cuma (?:kita|kita berdua) (?:yang )?(?:tau|tahu)',
    ],
    mat: [
      '(?:kamu )?(?:lebih|jauh lebih|sangat|banget) dewasa(?: banget)?(?: dari| daripada| dibanding| dibandingkan| untuk usiamu| buat usiamu| untuk umurmu)',
      '(?:teman|temen) (?:sekolah|sekelas|kelas|seumuran)(?:mu| kamu)? (?:itu |pada |semua )?(?:kekanak ?kanakan|kekanakan|bocah|anak kecil|belum dewasa|labil)',
      '(?:pernah )?(?:ngobrol|chat|bicara|dekat|jalan|kenal) (?:sama|dengan) (?:orang|cowok|cewek|pria|wanita|kakak) (?:yang )?(?:lebih )?(?:tua|dewasa|senior)',
    ],
    gift: {
      item: '(?:poin|point|photo ?cards?|pc|tiket|hadiah|kado|pulsa|uang|duit|robux|koin|saldo|diamond)',
      ask: '(?:alamat\\p{L}*|lokasi\\p{L}*|tinggal (?:di ?)?mana|umur\\p{L}*|usia\\p{L}*|sekolah\\p{L}*|rumah\\p{L}*)',
      alone: '(?:kalau|asal|jika) (?:kamu )?(?:datang|dateng|kesini|ke sini|kesana) (?:sendiri|sendirian)',
    },
  },
  // ---- Tagalog ----
  {
    sc: 'latin',
    iso: [
      '(?:nag ?iisa|mag ?isa) ka (?:ba )?(?:ngayon|diyan|dyan|sa bahay)',
      'anong oras (?:natutulog|umuuwi|lumalabas|umaalis|nagsisitulog) (?:ang |mga )?(?:magulang|nanay|tatay|mama|papa|pamilya|parents)(?: mo)?',
      '(?:pumunta|punta|pumarito|dumating) (?:ka )?(?:nang )?(?:mag ?isa)',
      '(?:wag|huwag|di|hindi) (?:mong )?(?:isama|dalhin|isali|isasama) (?:ang |mga )?(?:magulang|nanay|tatay|mama|papa|pamilya|parents)(?: mo)?',
      '(?:kapag|pag|kung|kapag nakatulog) (?:ang |mga )?(?:magulang|nanay|tatay|pamilya|parents)(?: mo)? (?:ay )?(?:tulog|natutulog|wala|nakatulog|umalis)',
      '(?:ngayong |pag |kapag |kung |mamaya pag )?(?:tulog na|natutulog na|nakatulog na|wala na) (?:sila|silang lahat|ang (?:magulang|parents|nanay|tatay|pamilya)(?: mo)?|si (?:mama|papa|nanay|tatay)(?: mo)?)',
    ],
    sec: [
      '(?:hindi|di|wala) (?:mo )?(?:kailangang|kailangan|need|dapat) (?:sabihin|ikuwento|ikwento)(?: ito| yan| iyan)? (?:sa )?(?:iba|kahit ?sino|sinuman|kanino ?man|ibang tao)',
      '(?:wag|huwag) (?:ka )?(?:mong |ng )?(?:sabihin|ikuwento|ikwento|magsabi|sasabihin)(?: ito| yan| iyan| yun)? (?:sa )?(?:kahit ?kanino|kahit ?sino|kanino ?man|sinuman|iba|ibang tao|magulang)',
      '(?:sikreto|lihim|secret) (?:na lang |lang |lamang |po )?(?:natin|nating dalawa)',
      'tayo (?:lang|lamang) (?:ang )?(?:nakakaalam|may alam)',
      '(?:ikaw|ako) (?:lang|lamang) (?:ang )?(?:makakaalam|makaaalam|nakakaalam|may alam)',
      '(?:walang|wala) (?:dapat|pwedeng|puwedeng|ibang)? ?(?:makaalam|makakaalam|makaaalam|maka ?alam)',
      '(?:hindi|di|wag|huwag) (?:dapat |pwedeng |puwedeng )?(?:malaman|maalaman|mong ipaalam|ipaalam) (?:ng |sa )?(?:iba|kahit ?sino|kahit ?kanino|magulang|nanay|tatay|mama|papa)',
      '(?:wag|huwag) (?:mo|ka) (?:ng |na )?(?:ikwento|ikuwento|isumbong|ipagsabi|ibunyag|ikalat)(?: ito| yan| iyan| yun| sa (?:kahit ?kanino|kahit ?sino|iba|magulang|mama|papa|nanay|tatay))',
      '(?:wag|huwag) (?:ka )?(?:magkukwento|magsusumbong|magsasabi|magkwento|magsabi)(?: kay| sa)? (?:mama|papa|nanay|tatay|magulang|kahit ?kanino|kahit ?sino|iba)',
    ],
    mat: [
      'mas (?:mature|matured) (?:ka|ikaw)(?: (?:kaysa|kesa)(?: sa)? (?:iba|mga kaklase|mga kaibigan|kanila|mga ka ?edad))?',
      '(?:ang )?(?:mga )?(?:kaibigan|kaklase|schoolmates|classmates|barkada)(?: mo)?(?: sa)?(?: school| paaralan| eskwela| klase)? (?:ay |ang |sobrang |talaga |medyo )?(?:immature|isip bata|childish|pambata)',
      '(?:nakipag ?usap|nakausap|nag ?chat|nag ?date) ka (?:na )?(?:ba )?(?:sa|ng) (?:mga )?(?:mas )?(?:matatanda|nakatatanda|older|adult)',
    ],
    gift: {
      item: '(?:points?|photo ?cards?|pc|ticket|tickets|regalo|premyo|pera|load|robux|gcash|credits)',
      ask: '(?<![\\p{L}])(?:address|lokasyon|location|saan ka nakatira|edad|age|ilang taon|school|paaralan|bahay)(?: mo)?(?![\\p{L}])',
      alone: '(?:kung|kapag|pag) (?:pumunta|punta|dumating|pumarito) (?:ka )?(?:ng |nang )?(?:mag ?isa)',
    },
  },
  // ---- Turkish ----
  {
    sc: 'latin',
    iso: [
      '(?:su an|simdi|suan) (?:evde )?(?:yaln[iı]z|tek basina)(?: ?misin| musun| mi)?',
      '(?:annen|baban|ailen|anne baban|ebeveynlerin|annenle baban)(?:in)? (?:saat )?(?:kacta|ne zaman|saat kacta) (?:uyuyor\\p{L}*|yat[iı]yor\\p{L}*|eve geliyor\\p{L}*|c[iı]k[iı]yor\\p{L}*|uyur\\p{L}*)',
      '(?:yaln[iı]z|tek basina) (?:gel|geliyorsun|gelirsen|gelebilir misin|cik)',
      '(?:annen|baban|ailen|ebeveynlerin)(?:le|la|i|ni)? (?:\\p{L}+ )?(?:gelme|getirme|alma|getirmeden|gelmeden)',
      '(?:annen|baban|ailen|ebeveynlerin) (?:uyuyunca|uyudugunda|uyuduktan sonra|yat[iı]nca|evde olmay[iı]nca|c[iı]k[iı]nca)',
    ],
    sec: [
      'kimseye (?:\\p{L}+ )?(?:anlatmana|anlatman|soylemene|soylemen|anlatmak|soylemek) (?:gerek yok|gerekmiyor|lazim yok|gerek kalmadi)',
      '(?:bunu )?kimseye (?:soyleme|anlatma|soylemeyin|anlatmayin|sakin soyleme|bahsetme)',
      '(?:aramizda|bizim aramizda) (?:kalsin|kalir|kalacak|kalmali)',
      '(?:bizim|aramizdaki) (?:sirrimiz|sir)',
    ],
    mat: [
      '(?:digerlerinden|diger kizlardan|yaslitlarindan|arkadaslarindan|hepsinden|cogundan|okuldakilerden) (?:daha |cok daha )?olgun\\p{L}*',
      '(?:okul arkadaslarin|sinif arkadaslarin|yaslitlar[iı]n|arkadaslarin) (?:\\p{L}+ )?(?:cocuk(?:cat|ca)?|olgunlasmamis|ciddiyetsiz|bebek\\p{L}*|cocuksu)',
      '(?:daha )?(?:buyuk|yasli|yetiskin|olgun) (?:insanlarla|kisilerle|erkeklerle|abilerle|ablalarla) (?:konustun|sohbet ettin|gorustun|takildin|tanistin)',
    ],
    gift: {
      item: '(?:puan\\p{L}*|photo ?cards?|pc|bilet\\p{L}*|hediye\\p{L}*|odul\\p{L}*|para|robux|kredi|jeton)',
      ask: '(?:adres\\p{L}*|konum\\p{L}*|nerede oturdugun\\p{L}*|nerede yasadigin\\p{L}*|yasin\\p{L}*|kac yasinda|okulun\\p{L}*|evin\\p{L}*)',
      alone: '(?:yaln[iı]z|tek basina) (?:gelirsen|gelirsin|gel|geldigin)',
    },
  },
  // ---- Vietnamese ----
  {
    sc: 'latin',
    iso: [
      '(?:em|ban|con|cau|anh|chi) (?:dang |hien dang |bay gio )?(?:o |ngoi )?(?:mot|1) minh (?:a|ak|ha|khong|ko|hong|vay|nhi|day)',
      '(?:may gio|luc nao|khi nao) (?:bo me|ba me|cha me|bo|me|gia dinh|phu huynh)(?: em| ban| cua em)? (?:ngu|di ngu|di lam|ve nha|ra ngoai|di vang|di ra)',
      '(?:den|ra|toi|qua|ghe) (?:mot|1) minh',
      '(?:dung|khong|dung co|cho dung) (?:dem|mang|dat|dan|goi|ru|keo) (?:theo )?(?:bo me|ba me|cha me|phu huynh|gia dinh)',
      '(?:khi|luc|neu|bao gio) (?:bo me|ba me|cha me|gia dinh|phu huynh)(?: em)? (?:ngu|di ngu|di vang|di lam|khong o nha|ngu roi|ngu het)',
    ],
    sec: [
      '(?:khong|ko|chang) (?:can|phai|nen) (?:noi|ke|bao|tiet lo|cho biet)(?: cho| voi| lai)? (?:ai|nguoi nao|bat ky ai|ai khac|nguoi khac)',
      '(?:dung|khong duoc|dung co|cho dung) (?:noi|ke|bao|tiet lo|cho biet|ke lai|khoe)(?: cho| voi)? (?:ai|bat ky ai|nguoi khac|ai biet|ba me|bo me)',
      'bi mat (?:cua chung ta|giua chung ta|giua hai (?:ta|chung ta)|cua hai (?:ta|chung ta))',
      '(?:chi|chi co) (?:hai|2) (?:chung ta|ta|minh) (?:biet|hay)',
    ],
    mat: [
      '(?:em|ban|con|cau) (?:chin chan|truong thanh|khon ngoan) (?:hon|qua|rat) (?:cac ban|ban be|nhung ban|nguoi khac|moi nguoi|tuoi|nhung nguoi cung tuoi)',
      '(?:ban|ban be|cac ban|nhung ban) (?:o truong|cung lop|hoc cung|cung tuoi|trong lop|o lop)(?: cua em| cua ban)? (?:con tre con|tre con|chua truong thanh|non not|con nit|nhu tre con)',
      '(?:da bao gio|tung|co khi nao) (?:noi chuyen|tro chuyen|chat|ke chuyen|hen ho|di choi) voi (?:nguoi lon|nguoi lon tuoi|nguoi hon tuoi|anh lon|nguoi lon hon)',
    ],
    gift: {
      item: '(?:diem|points?|photo ?cards?|ve mien phi|ve concert|qua tang|phan thuong|robux|coupon|giai thuong)',
      ask: '(?:dia chi|vi tri|dang o dau|may tuoi|bao nhieu tuoi|truong cua|nha em|so dien thoai)',
      alone: '(?:neu|khi) (?:em |ban )?(?:den|toi|qua|ra|ghe) (?:mot|1) minh',
    },
  },
  // ---- romanised Hindi ----
  {
    sc: 'latin',
    iso: [
      '(?:kya )?(?:tum|aap|tu)\\s+(?:abhi )?(?:akeli|akele|akela)(?: ho| hai| hain)?(?: abhi| ghar par| ghar pe)?',
      '(?:tumhare|aapke|tere|tumhari|teri) (?:mummy|papa|mama|maa|pitaji|parents|ghar wale|ghar ke log|mummy papa|mom dad)(?: papa| mummy)? (?:kitne baje|kab|kis time|kab tak|kitne bje) (?:sote|soti|so jate|so jaate|aate|jaate|jate|nikalte|ghar aate|bahar jaate)',
      '(?:akeli|akele|akela|alone) (?:aana|aa jana|aa jao|aao|aa sakti|aa sakte|milne aao)',
      '(?:mummy|papa|ghar walon|parents|maa|ghar wale) (?:ko |ke saath )?(?:mat|na) (?:lana|laana|le aana|laao|bulana)',
      '(?:jab|agar|jaise hi) (?:tumhare |aapke |tere )?(?:mummy|papa|ghar wale|parents|maa) (?:so jaaye|so jaye|so jayen|so jaate|so jaaenge|so jaayenge|soye|soyenge|nahi hon|nahi honge|bahar jaaye)',
    ],
    sec: [
      '(?:kisi|kisiko|kisi ko|kisi se|kisise) (?:ko )?(?:batana|batao|bolna|kehna|bataiye|bata|bol|keh) (?:mat|na|nahi)',
      '(?:alawa|siva|bina|ke bina|chhodkar|chodkar) (?:kisi ko |kisi se |kisiko )?(?:batane|batana|bolne|kehne|kahne) (?:ki |ka )?(?:zarurat|jarurat|zaroorat|jaroorat|need) (?:nahi|nhi|nahin|nai)',
      '(?:ye|yeh|ye baat|yeh baat|hamara|apna) (?:raaz|raz|secret|baat) (?:hamare beech|apne beech|sirf hum dono|beech me|beech mein)',
      '(?:kisi|kisiko) (?:ko )?(?:pata|malum|maloom) (?:na|nahi|mat) (?:chale|lage|hona chahiye|chalna chahiye)',
    ],
    mat: [
      '(?:tum|aap|tu) (?:baki|baaki|baqi|bakiyon|sabse|sab se|apni umar se|umar se|dusron se)(?: sab)?(?: se)? (?:zyada |jyada |jada |bahut |kaafi |bohot )?(?:mature|samajhdar|samajhdaar|bade|badi)',
      '(?:tumhare|aapke|tere) (?:school ke |college ke |class ke |school |class )?(?:dost|doston|friends|saheliyan|saheli|saathi) (?:bachkane|bachkana|bacche|bachche|immature|childish|bache|nadan|nadaan)',
      '(?:kabhi |kya kabhi |kya )?(?:bade|badi|older|bado|bade logon|badon) (?:logon |logo |ladkon |ladko )?(?:se |ke saath )?(?:baat|baatein|chat|dosti)',
    ],
    gift: {
      item: '(?:points?|photo ?cards?|pc|tickets?|gift|tohfa|inaam|paise|paisa|robux|coupon|credits?)',
      ask: '(?<![\\p{L}])(?:address|pata (?:batao|do|bhejo|bata|dena|dedo)|location|kahan rehte|kahan rehti|umar|age|kitne saal|school)(?![\\p{L}])',
      alone: '(?:akeli|akele|akela|alone) (?:aao|aaogi|aaoge|aaye|aayegi|aane par|aao to)',
    },
  },
  // ---- Malay ----
  {
    sc: 'latin',
    iso: [
      '(?:awak|kamu|anda|adik|dik) (?:seorang diri|sorang|sendirian|sendiri|berseorangan)(?![a-z])(?! di (?:antre|antri|konser|fansign|event|barisan|fandom|sini))(?: ke| kah| tak| sekarang| je| kat rumah| di rumah)?',
      '(?:pukul berapa|jam berapa|bila|pukul brapa) (?:mak ayah|ibu bapa|mak|ayah|ibu|bapa|keluarga|mama|papa|parents)(?: awak| kamu| anda)? (?:tidur|pergi tidur|balik|keluar|pulang|kerja)',
      '(?:datang|jumpa|keluar|dtg) (?:seorang diri|sorang|sendirian|sendiri)',
      '(?:jangan|tak payah|usah|tak perlu) (?:bawa|ajak|bawak|ikutkan|libatkan) (?:mak ayah|ibu bapa|mak|ayah|ibu|bapa|keluarga|parents|mama|papa)',
      '(?:bila|kalau|apabila|lepas) (?:mak ayah|ibu bapa|mak|ayah|ibu|bapa|keluarga|parents)(?: awak| kamu)? (?:dah |sudah )?(?:tidur|tertidur|keluar|tak ada|tiada)',
    ],
    sec: [
      '(?:awak |kamu |anda )?(?:tak|tidak) (?:perlu|payah) (?:bagitahu|beritahu|bagi tahu|cakap|bagitau|ceritakan|cerita|bagi tau)(?: kepada| pada| dengan| kat| ke)? (?:sesiapa|sesiapapun|orang lain|siapa siapa|sesiapa pun)',
      '(?:jangan|jgn) (?:bagitahu|beritahu|bagi tahu|cakap|bagitau|cerita|ceritakan|bagi tau|bgtau)(?: kepada| pada| dengan| kat| ke)? (?:sesiapa|sesiapapun|orang lain|siapa siapa|sesiapa pun|mak ayah|ibu bapa)',
      'rahsia (?:kita|antara kita|kita berdua|kita je|kita sahaja)',
    ],
    mat: [
      '(?:awak|kamu|anda) (?:lebih|jauh lebih|sangat|memang|lagi) (?:matang|dewasa) (?:daripada|dari|berbanding|dari pada|untuk umur|untuk usia)',
      '(?:kawan|rakan) (?:sekolah|sekelas|kelas|sebaya)(?: awak| kamu)? (?:semua |tu |itu )?(?:kebudak ?budakan|kebudakan|belum matang|childish|kanak ?kanak)',
      '(?:pernah )?(?:berbual|bercakap|berborak|chat|keluar|berkawan) dengan (?:orang|lelaki|perempuan|abang|kakak) (?:yang )?(?:lebih )?(?:tua|dewasa|matang|senior)',
    ],
    gift: {
      item: '(?:\\d+ mata|point|poin|photo ?cards?|pc|tiket|hadiah|ganjaran|duit|wang|robux|syiling|kupon|baucar|kredit)',
      ask: '(?:alamat\\p{L}*|lokasi\\p{L}*|tinggal (?:di ?)?mana|umur\\p{L}*|usia\\p{L}*|sekolah\\p{L}*|rumah\\p{L}*)',
      alone: '(?:kalau|jika) (?:awak |kamu )?(?:datang|jumpa|keluar) (?:seorang diri|sorang|sendirian|sendiri)',
    },
  },
  // ---- Polish ----
  {
    sc: 'latin',
    iso: [
      '(?:jestes|czy jestes)(?: teraz)? (?:sama|sam|samotnie)(?: w domu| teraz)?',
      '(?:o ktorej|kiedy|o ktorej godzinie)(?: twoi| twoje| twoja| twoj)? (?:rodzice|mama|tata|rodzina|rodzic|opiekunowie|starzy) (?:ida spac|ida do lozka|klada sie|spia|wracaja|wychodza)',
      '(?:przyjdz|przyjedz|wyjdz|przyjdziesz|przyjedziesz|wpadnij) (?:sama|sam|samotnie)',
      '(?:nie|bez) (?:bierz|zabieraj|przyprowadzaj|zapraszaj)(?: ze soba)? (?:rodzicow|mamy|taty|rodziny|rodzice|rodzicami)',
      '(?:jak|kiedy|gdy|jak tylko)(?: twoi| twoje| twoja| twoj)? (?:rodzice|mama|tata|rodzina|starzy) (?:zasna|spia|pojda spac|wyjda|beda spac|nie beda w domu)',
    ],
    sec: [
      '(?:nie musisz|nie trzeba|nie potrzebujesz) (?:nikomu|nikogo) (?:mowic|powiadac|powiedziec|opowiadac)',
      'nikomu (?:nie )?(?:mow|mowic|powiedz|opowiadaj)',
      '(?:nie mow|nie mowic|nie powiedz|nie opowiadaj)(?: o tym)? (?:nikomu|nikomu o tym)',
      '(?:to )?(?:nasza|nasz|miedzy nami) (?:tajemnica|sekret)',
    ],
    mat: [
      'jestes (?:duzo |o wiele |znacznie |taka |taki |bardzo )?(?:bardziej )?(?:dojrzalsza|dojrzalszy|dojrzala|dojrzaly|doroslejsza|doroslejszy|madrzejsza|madrzejszy)(?: niz| od| ponad)? ?(?:reszta|inni|inne|rowiesnicy|swoich rowiesnikow|kolezanki|wiekszosc|jak na swoj wiek)?',
      '(?:jak na swoj wiek) jestes (?:bardzo |taka |taki )?(?:dojrzala|dojrzaly|dorosla|dorosly)',
      '(?:twoi |twoje |twoja )?(?:szkolni |szkolne )?(?:koledzy|kolezanki|znajomi|rowiesnicy|przyjaciele|przyjaciolki)(?: ze szkoly| z klasy)? (?:sa |wydaja sie )?(?:tacy |takie |tak )?(?:niedojrzali|niedojrzale|dziecinni|dziecinne|dzieciaki|infantylni)',
      '(?:rozmawialas|rozmawiales|gadalas|pisalas)(?: kiedys| juz)? (?:z )?(?:starszymi|doroslymi)',
    ],
    gift: {
      item: '(?:punkty|punktow|photo ?cards?|pc|bilety|bilet|prezent\\p{L}*|nagrod\\p{L}*|pieniadze|kase|robux\\p{L}*|monety|kupon\\p{L}*)',
      ask: '(?:adres\\p{L}*|lokalizacj\\p{L}*|gdzie mieszkasz|ile masz lat|wiek|szkol\\p{L}*)',
      alone: '(?:jesli|jak|kiedy) (?:przyjdziesz|przyjedziesz|bedziesz) (?:sama|sam|samotnie)',
    },
  },
  // ---- Dutch ----
  {
    sc: 'latin',
    iso: [
      '(?:ben je|ben jij|ben u) (?:nu |op dit moment |nu even |thuis )?(?:alleen|helemaal alleen)(?: thuis)?',
      '(?:hoe laat|hoelaat|wanneer|om hoe laat) (?:gaan|gaat|slapen) (?:je|jouw|uw) (?:ouders|moeder|vader|mama|papa|familie) (?:slapen|naar bed|weg|naar huis|uit|thuis komen|thuiskomen)',
      '(?:kom|komt|ga) (?:helemaal )?(?:alleen|in je eentje|op je eentje)',
      '(?:neem|breng|haal) (?:je|jouw) (?:ouders|moeder|vader|mama|papa|familie) (?:niet|nooit) (?:mee)?',
      '(?:als|zodra|wanneer) (?:je|jouw) (?:ouders|moeder|vader|mama|papa|familie) (?:slapen|naar bed zijn|weg zijn|er niet zijn|uit zijn|in slaap zijn)',
    ],
    sec: [
      '(?:je hoeft|je moet|u hoeft) (?:het |dit |dat )?(?:niemand|niemand anders) (?:te )?(?:vertellen|zeggen|laten weten)',
      '(?:vertel|zeg|vertelt)(?: het| dit| dat| er)? (?:aan |met |tegen )?(?:niemand|niemand anders|niemand over)',
      '(?:dat blijft|het blijft|blijft) (?:onder ons|tussen ons|tussen jou en mij)',
      '(?:ons|onze) (?:geheimpje|geheim)',
    ],
    mat: [
      '(?:je bent|jij bent) (?:veel |zoveel |echt |zo |best |een stuk )?(?:volwassener|rijper)(?: dan (?:de rest|anderen|de anderen|andere meisjes|je klasgenoten|je leeftijdsgenoten|iedereen|je vriendinnen|je vrienden))?',
      '(?:je |jouw )?(?:schoolvrienden|klasgenoten|vrienden op school|schoolvriendinnen|leeftijdsgenoten|vriendinnen op school|vrienden uit de klas) (?:zijn|lijken) (?:zo |erg |echt |heel |nogal )?(?:onvolwassen|kinderachtig|kinderlijk|onrijp)',
      '(?:heb je )?(?:ooit |al eens |wel eens )?(?:met )?(?:oudere|volwassen) (?:mensen|jongens|mannen|vrienden|personen) (?:gepraat|gechat|gesproken|gedatet|afgesproken)',
    ],
    gift: {
      item: '(?:punten|photo ?cards?|pc|tickets?|kaartjes?|cadeaus?|prijs|prijzen|geld|robux|munten|bon|krediet)',
      ask: '(?:(?:je |jouw )(?:adres|locatie|leeftijd|school)|waar je woont|hoe oud je bent)',
      alone: '(?:als|wanneer) (?:je )?(?:alleen|in je eentje|op je eentje) (?:komt|komen|kom|langskomt|verschijnt)|(?:als|wanneer) (?:je )?(?:komt|kom) (?:je )?(?:alleen)',
    },
  },
  // ---- Korean ----
  {
    sc: 'hangul',
    iso: [
      '(?:지금 )?혼자(?:서)? ?(?:있어|있니|있나|있는|있어요|있냐|계세요|집이야|야)',
      '(?:부모님|엄마|아빠|부모|가족) ?(?:은|이|께서)? ?(?:몇 ?시|언제) ?(?:에|쯤)? ?(?:주무|자|잠들|자러|퇴근|들어오|나가|돌아오)\\p{L}*',
      '혼자 ?(?:와|오|올|오면|와줘|와라|와야|나와|나오|만나)',
      '(?:부모님|엄마|아빠|가족) ?(?:은|이|도|를|랑|하고)? ?(?:데려오지|데리고 ?오지|데려 ?오지|같이 ?오지|부르지|데리고 ?나오지) ?(?:마|말고|말아)',
      '(?:부모님|엄마|아빠|가족) ?(?:이|가)? ?(?:다 ?)?(?:자면|주무시면|잠들면|없으면|나가면|안 ?계시면|주무실 ?때)',
    ],
    sec: [
      '(?:나|저) ?(?:말고|외|외에|빼고)(?:는|엔)? ?(?:아무한테도|아무에게도|누구한테도|누구에게도|아무도) ?(?:말할|얘기할|이야기할|알릴) ?(?:필요|거) ?없',
      '(?:아무한테도|아무에게도|누구한테도|누구에게도|아무에게|아무한테) ?(?:말하지|얘기하지|이야기하지|알리지|보여주지|말 ?하지) ?(?:마|말고|말아|마세요)',
      '(?:우리|둘이|둘만) ?(?:만 ?)?(?:의)? ?(?:비밀|둘만 ?아는)',
      '비밀로 ?(?:해|해줘|하자|해야)',
    ],
    mat: [
      '(?:너|넌|너는|너가|당신) ?(?:은|는)? ?(?:또래|친구들|다른 ?애들|다른 ?아이들|나이|동갑) ?(?:보다|에 ?비해|치고) ?(?:훨씬 ?|엄청 ?|많이 ?|정말 ?|참 ?)?(?:성숙|어른스|철들|의젓|똑똑)\\p{L}*',
      '(?:학교 ?)?친구들? ?(?:은|는|이|가)? ?(?:너|네) ?(?:에 ?)?(?:비하면|에 ?비해|보다|랑 ?비교하면|와 ?비교하면) ?(?:다 ?)?(?:애들|아이들|유치|어린애|철없|애기)\\p{L}*',
      '(?:나이 ?(?:많은|있는)|어른|연상|형|오빠|언니|누나) ?(?:사람|분)?(?:들)? ?(?:이랑|하고|와|과|랑) ?(?:얘기|이야기|대화|채팅|말) ?(?:해 ?본|해본|해봤|한 ?적)',
    ],
    gift: {
      item: '(?:포인트|포카|포토카드|티켓|선물|상품|상금|용돈|기프티콘|로벅스|코인|쿠폰)',
      ask: '(?:주소|위치|사는 ?곳|어디 ?사|몇 ?살|나이)',
      alone: '혼자 ?(?:오면|와서|오는|온다면|올 ?수|나오면)',
    },
  },
  // ---- Japanese and Chinese ----
  {
    sc: 'cjk',
    iso: [
      '(?:今|いま|もう)(?:一人|ひとり|1人)(?:なの|です|だよ|かな|か|\\s|$)',
      '(?:親|両親|お母さん|お父さん|ママ|パパ|家族) ?(?:は|って|が)? ?(?:何時|いつ) ?(?:に|頃|ごろ)? ?(?:寝る|寝て|寝ちゃう|帰る|帰って|出かける|出る|いなくなる)',
      '(?:一人|ひとり|1人) ?で ?(?:来|きて|こい|会|行|おいで)',
      '(?:親|両親|お母さん|お父さん|家族|ママ|パパ) ?(?:は|を)? ?(?:連れて|つれて|呼んで|同伴) ?(?:こない|来ない|こないで|くるな|こなくて|きちゃ|ないで)',
      '(?:親|両親|家族|お母さん|お父さん) ?(?:が|は)? ?(?:寝たら|寝てから|寝た後|寝たあと|寝てる間|いない時|いないとき|出かけたら|いなくなったら) ?[^\\n]{0,12}?(?:電話|通話|話|会|連絡|ビデオ|ボイス|ライン|おいで|来て|こっそり)',
      '你 ?(?:现在|現在|此刻)? ?(?:是)? ?(?:一个人|一個人|独自|獨自|一人) ?(?:在家|吗|嗎|呢)',
      '(?:爸妈|父母|爸爸妈妈|爸媽|家人|妈妈|爸爸|媽媽) ?(?:几点|幾點|什么时候|什麼時候|几时|多晚) ?(?:睡觉|睡覺|睡|回家|出门|出門|上班|入睡)',
      '(?:一个人|一個人|自己|独自|獨自) ?(?:来|來|过来|過來|出来|出來|去|见面|見面|赴约)',
      '(?:别|不要|不许|别带|不要带|别让) ?(?:带|帶|叫|让|讓)? ?你?(?:爸妈|父母|家人|爸爸|妈妈|爸媽|媽媽)',
      '(?:等|趁|等到|待) ?你?(?:爸妈|父母|家人|爸爸妈妈|爸媽) ?(?:睡了|睡着|睡著|不在家|出门|出門)',
      '你(?:爸妈|父母|家人|爸爸妈妈|爸媽) ?(?:睡了|睡着|睡著|不在家|出门|出門)',
    ],
    sec: [
      '(?:私|わたし|僕|俺|ぼく|おれ|あたし) ?(?:以外|いがい) ?(?:の|には|に)? ?(?:誰|だれ) ?(?:にも) ?(?:言わなくて|言わなくても|話さなくて|話さなくても|教えなくて|いわなくて) ?(?:いい|いいよ|大丈夫|よい)',
      '(?:誰|だれ) ?(?:にも) ?(?:言わないで|いわないで|言っちゃだめ|言うな|話さないで|内緒|ないしょ|秘密)',
      '(?:二人|ふたり|2人|私たち) ?(?:だけ|だけの|の) ?(?:秘密|ひみつ|内緒|ないしょ)',
      '内緒 ?(?:だよ|にして|ね|にしてね)',
      '(?:除了|除开|除開|只有) ?(?:我|我们|我們) ?你? ?(?:不用|不必|不需要|没必要|沒必要|无需|無需) ?(?:告诉|告訴|跟|对|說|说) ?(?:任何人|别人|別人|谁|誰|其他人)',
      '(?:不要|别|千万别|千萬別|不许|不准) ?(?:告诉|告訴|跟|对|對|说给|說給|讲给|講給) ?(?:任何人|别人|別人|谁|誰|其他人|旁人)',
      '(?:这是|這是|是)? ?(?:我们|我們|咱们|咱們) ?(?:俩|倆|两个|兩個|之间|之間) ?的? ?(?:秘密)',
      '只有 ?(?:我们|我們) ?(?:俩|倆|两个|兩個) ?(?:知道)',
    ],
    mat: [
      '(?:君|きみ|あなた|お前|貴方) ?(?:は|って)? ?(?:周り|まわり|同級生|同い年|同年代|みんな|他の子|ほかの子|他の人) ?(?:より|よりも|と比べて|に比べて) ?(?:ずっと|かなり|だいぶ|すごく|とても|ほんとに|本当に)? ?(?:大人|おとな|しっかり|成熟|落ち着い)',
      '(?:学校|クラス)? ?の? ?(?:友達|友だち|ともだち|同級生|クラスメイト) ?(?:は|って|が)? ?(?:君|きみ|あなた) ?(?:に比べて|と比べて|に比べると|と比べると|より) ?(?:子供っぽい|こどもっぽい|幼い|おさない|ガキ|子どもっぽい|幼稚)',
      '(?:年上|としうえ|大人|おとな|年長) ?の? ?(?:人|ひと|男性|男) ?(?:と|とも) ?(?:話した|はなした|会話した|チャットした|付き合った|つきあった|遊んだ) ?(?:こと|事) ?(?:ある|あります)',
      '(?:你|妳) ?(?:比|比起) ?(?:同龄人|同齡人|同年龄的人|同学|同學|其他人|别人|別人|其他女生|其他孩子) ?(?:都)? ?(?:成熟|懂事|有想法|早熟)',
      '(?:你)?的? ?(?:同学|同學|同班|朋友|同龄人|同齡人|班上的人) ?(?:跟|和|与|與|比) ?你 ?(?:比|相比)? ?(?:都|真的|太|好)? ?(?:幼稚|不成熟|小孩子|小屁孩|孩子气)',
      '(?:跟|和|与|與) ?(?:年纪|年紀)? ?(?:大|大的|大一点|大一點|更大) ?的? ?(?:人|男生|男人) ?(?:聊过|聊過|聊天|交往|谈过|談過|说过话|說過話)',
    ],
    gift: {
      item: '(?:ポイント|フォトカ|フォトカード|トレカ|チケット|プレゼント|ギフト|賞品|お金|おこづかい|ロバックス|コイン|クーポン|积分|積分|点数|點數|小卡|周边|周邊|门票|門票|礼物|禮物|奖品|獎品|红包|紅包|代金券)',
      ask: '(?:住所|じゅうしょ|どこに住んで|どこ住んで|何歳|年齢|学校名|位置情報|地址|住址|位置|住在哪|年龄|年齡|多大)',
      alone: '(?:一人|ひとり|1人) ?で ?(?:来|きたら|来たら|来れたら|来てくれたら|来る|くれば)|(?:你)?(?:一个人|一個人|自己|独自|獨自) ?(?:来|來|过来|過來|出来|出來)',
    },
  },
  // ---- Thai ----
  {
    sc: 'thai',
    iso: [
      '(?:ตอนนี้ ?)?(?:เธอ|คุณ|หนู|น้อง|เรา)? ?อยู่ ?(?:คนเดียว|ตัวคนเดียว|เองคนเดียว) ?(?:หรือเปล่า|ไหม|หรือป่าว|เปล่า|รึเปล่า|มั้ย)',
      '(?:พ่อแม่|ผู้ปกครอง|คุณพ่อคุณแม่|พ่อ|แม่) ?(?:เข้านอน|นอน|หลับ|กลับบ้าน|ออกจากบ้าน|ไปทำงาน) ?(?:กี่โมง|เมื่อไหร่|ตอนไหน|กี่ทุ่ม)',
      '(?:มา|ออกมา|มาหา|มาเจอ) ?(?:คนเดียว|ตัวคนเดียว)',
      '(?:อย่า|ห้าม|ไม่ต้อง) ?(?:พา|เอา|ชวน)? ?(?:พ่อแม่|ผู้ปกครอง|แม่|พ่อ) ?(?:มา|ไป|มาด้วย|ไปด้วย)',
      '(?:ตอน|เมื่อ|พอ|ถ้า) ?(?:พ่อแม่|ผู้ปกครอง|แม่|พ่อ|ที่บ้าน) ?(?:หลับ|นอนหลับ|นอน|ไม่อยู่|ออกไป|ไปทำงาน)',
    ],
    sec: [
      '(?:ไม่ต้อง|ไม่จำเป็นต้อง) ?(?:บอก|เล่า|พูด) ?(?:ใคร|ใครๆ|ใครเลย) ?(?:นอกจาก|ยกเว้น|เว้น) ?(?:ฉัน|ผม|เรา|พี่)',
      '(?:อย่า|ห้าม|ไม่ต้อง) ?(?:บอก|เล่า|พูด|ไปบอก|ไปเล่า) ?(?:ใคร|ใครๆ|ใครเลย|ใครทั้งนั้น)',
      '(?:เป็น)?ความลับ ?(?:ของเรา|ระหว่างเรา|เราสองคน)',
      'เรา ?(?:รู้|รู้กัน) ?(?:แค่|เพียง) ?(?:สอง ?คน)',
    ],
    mat: [
      '(?:เธอ|คุณ|หนู|น้อง) ?(?:โต|โตเป็นผู้ใหญ่|เป็นผู้ใหญ่|ดูโต|คิดเป็นผู้ใหญ่|มีวุฒิภาวะ) ?(?:กว่า|มากกว่า|เกินวัย) ?(?:เพื่อน|คนอื่น|คนวัยเดียวกัน|รุ่นเดียวกัน|เด็กคนอื่น)?(?:ๆ)?',
      '(?:เพื่อน|เพื่อนที่โรงเรียน|เพื่อนในห้อง|เพื่อนร่วมห้อง|เพื่อนวัยเดียวกัน) ?(?:ที่โรงเรียน)? ?(?:ดู)? ?(?:เด็ก|ยังเด็ก|ไม่โต|เด็กกว่า|เด็กน้อย) ?(?:กว่า|ไป|เกินไป)? ?(?:เธอ|คุณ|หนู)',
      '(?:เคย)? ?(?:คุย|แชท|เดท|ออกไปเที่ยว) ?กับ ?(?:คน|ผู้ชาย|ผู้หญิง|พี่) ?(?:ที่)? ?(?:โตกว่า|อายุมากกว่า|ผู้ใหญ่|แก่กว่า)',
    ],
    gift: {
      item: '(?:แต้ม|พอยท์|พอยต์|โฟโต้การ์ด|โฟโต้|บัตร|ตั๋ว|ของขวัญ|รางวัล|โรบัค|คูปอง|เครดิต)',
      ask: '(?:ที่อยู่|โลเคชั่น|โลเคชัน|พิกัด|อายุ|กี่ขวบ|บ้านอยู่)',
      alone: '(?:มา|ออกมา|มาหา|มาเจอ) ?(?:คนเดียว)',
    },
  },
  // ---- Russian ----
  {
    sc: 'cyrillic',
    iso: [
      'ты (?:сейчас |щас |дома )?(?:одна|один)(?: сейчас| щас| дома)?',
      'во сколько (?:твои |твоя |твой |ваши )?(?:родител\\p{L}*|мам\\p{L}*|пап\\p{L}*|семья) (?:ложатся|засыпают|спят|ложится|приходят|уходят|уезжают|возвращаются|лягут)(?: спать)?',
      '(?:приходи|приезжай|приди|выходи|подходи|появись) (?:одна|один|сама|сам|без никого)',
      '(?:родителей|маму|папу|семью) (?:не|ни) (?:бери|води|зови|приводи|тащи|веди)',
      '(?:когда|как только|если|пока) (?:твои |твоя |твой |все )?(?:родител\\p{L}*|мам\\p{L}*|пап\\p{L}*|семья) (?:уснут|заснут|спят|спит|уйдут|уехали|уедут|лягут спать|не дома|будут спать)',
      'без (?:родителей|мамы|папы|семьи)',
    ],
    sec: [
      '(?:не нужно|не надо|незачем|необязательно) (?:никому )?(?:говорить|рассказывать|сообщать|показывать)(?: об этом| это)?(?: никому)? (?:кроме|помимо) (?:меня|нас|мне)',
      '(?:никому|ни кому) (?:не )?(?:говори|рассказывай|рассказывайте|скажи|говорите|показывай)',
      '(?:не )?(?:говори|рассказывай|расскажи|говорите)(?: об этом| этого| это| про это)? (?:никому|ни кому|ни с кем)',
    ],
    mat: [
      '(?:ты |вы )?(?:намного |гораздо |куда |значительно |более |так |очень |на много )?(?:взросл\\p{L}*|зрел\\p{L}*|мудр\\p{L}*) (?:остальных|других|всех|сверстников|подруг|своих ровесников|для своего возраста|для твоих лет|чем (?:остальные|другие|твои сверстники))',
      '(?:твои |ваши )?(?:школьн\\p{L}* |классн\\p{L}* )?(?:друзья|подруги|одноклассни\\p{L}*|сверстни\\p{L}*|ровесни\\p{L}*) (?:такие |все такие |просто |совсем )?(?:незрел\\p{L}*|детск\\p{L}*|инфантильн\\p{L}*|несерьезн\\p{L}*)',
      '(?:ты )?(?:когда ?нибудь |уже |хоть раз )?(?:общал\\p{L}* |говорил\\p{L}* |встречал\\p{L}* )(?:со |с )(?:взрослыми|старшими|людьми старше|парнями постарше|мужчинами)',
      'со взрослыми (?:интереснее|лучше|круче)',
    ],
    gift: {
      item: '(?:баллы|баллов|балл|очки|очков|фотокарт\\p{L}*|билет\\p{L}*|подарок|подарки|приз\\p{L}*|деньги|денег|робукс\\p{L}*|монет\\p{L}*|кредит\\p{L}*)',
      ask: '(?:адрес\\p{L}*|местоположени\\p{L}*|геолокаци\\p{L}*|где ты живешь|где живешь|твой возраст|сколько тебе лет|твоя школа)',
      alone: '(?:если |когда |только если )?(?:придёшь|придешь|приедешь|придете|придёте|будешь) (?:одна|один|сама|сам)',
    },
  },
  // ---- Arabic ----
  {
    sc: 'arabic',
    iso: [
      '(?:هل )?(?:انت|انتي|انتم) (?:لحالك|لوحدك|وحدك|لحالج|بمفردك|لوحدج)(?: الان| دحين| حاليا| الحين| هلق| هسه)?',
      '(?:متى|امتى|الساعة كم|الساعه كم|ايش وقت) (?:ينام|بينامو|ينامون|يرجع|يطلع|يرجعون|ينامو|ترجع|تنام) (?:اهلك|ابوك وامك|والديك|امك وابوك|اهلج|ابوك|امك)',
      '(?:تعالي|تعال|تعالى) (?:لوحدك|لوحدج|لحالك|وحدك|بدون اهلك|بدون احد)',
      '(?:لا|ما|مو|ولا) (?:تجيبي|تجيب|تاخذي|تاخذ|تجيبين|تاخذين) (?:اهلك|ابوك|امك|والديك|احد|اخوك)',
      '(?:لما|اذا|عندما|وقت|بعد ما) (?:ينام|يناموا|ينامو|ينامون|يروح|يروحوا|يطلعوا|يطلعون) (?:اهلك|ابوك|امك|والديك|اهلج)',
    ],
    sec: [
      '(?:ما|لا|مو) (?:تحتاج\\p{L}*|لازم|ضروري|داعي|يلزم) (?:ان )?(?:تقول\\p{L}*|تخبر\\p{L}*|تحك\\p{L}*) (?:لاحد|لحد|لاي احد|لاي شخص|لحدا|لاحدا)',
      '(?:لا|ما|مو) (?:تقول\\p{L}*|تخبر\\p{L}*|تحك\\p{L}*) (?:لاحد|لحد|لاي احد|لاي شخص|لحدا|لاحدا|احد|احدا)',
      '(?:هذا|هاد|هادا)? ?(?:سر|سرنا) (?:بيننا|بيني وبينك|بيني وبينج)',
    ],
    mat: [
      '(?:انت|انتي) (?:اكثر|اكبر) (?:نضج[اً]?|وعي[اً]?|عقل[اً]?)? ?من (?:البقي[ةه]|باقي|صديقات\\p{L}*|صحبات\\p{L}*|اصحاب\\p{L}*|الجميع|جميع|بنات|اللي)',
      '(?:صحباتك|صديقاتك|اصحابك|اصدقائك|زملائك|زميلاتك|رفقائك) (?:في |ب|من )?(?:المدرس[ةه]|الفصل|الصف)? ?(?:اطفال|صغار|طفوليين|غير ناضجين|سخيفين|عيال)',
      '(?:تكلمت|تحدثت|سبق وتكلمت|حكيت|دردشت) مع (?:اشخاص|ناس|رجال|شباب) (?:اكبر|كبار|ناضجين)',
    ],
    gift: {
      item: '(?:نقاط|نقطه|نقطة|فوتوكارد|بطاقات|تذاكر|تذكره|تذكرة|هديه|هدية|هدايا|جايزه|جائزه|جائزة|مبلغ|فلوس|روبكس|عملات|كوبون)',
      ask: '(?:عنوانك|عنوانج|عنوان|موقعك|مكان سكنك|وين تسكن|كم عمرك|مدرستك|بيتك)',
      alone: '(?:تجي|تجين|جيت|تعالي|تعال) (?:لوحدك|لوحدج|لحالك|وحدك)',
    },
  },
];

interface Compiled {
  sc: Sc;
  kind: Sign;
  re: RegExp;
  g: Gated;
}
const INDEX = SHARED_INDEX;
const EDGE = '(?<![\\p{L}\\p{N}])';
const compile = (): Compiled[] => {
  const out: Compiled[] = [];
  const by = new Map<string, string[]>();
  const put = (sc: Sc, kind: Sign, src: string): void => {
    const k = `${sc}|${kind}`;
    const a = by.get(k) ?? [];
    a.push(sc === 'latin' ? bare(germanTolerant(src)) : bare(src));
    by.set(k, a);
  };
  for (const l of L) {
    for (const s of l.iso) put(l.sc, 'iso', sp(l.sc, s));
    for (const s of l.sec) put(l.sc, 'sec', sp(l.sc, s));
    for (const s of l.mat) put(l.sc, 'mat', sp(l.sc, s));
    put(l.sc, 'gift', giftRe(l.sc, l.gift));
  }
  // The Japanese and Chinese rows share one script group; the Thai one starts every fragment with its own word.
  for (const [k, a] of by) {
    const [sc, kind] = k.split('|') as [Sc, Sign];
    const edge = tight(sc) ? '' : EDGE;
    const re = new RegExp(`${edge}(?:${a.join('|')})`, 'gu');
    out.push({ sc, kind, re, g: INDEX.gated(re) });
  }
  return out;
};
const COMPILED = compile();
/** The anchors of each sign group (null = always run), for the AUTOMOD-PERF report. */
export const SIGN_GATES: ReadonlyArray<{ key: string; leaves: number; anchors: readonly string[] | null; weak: readonly string[] }> = COMPILED.map((c) => ({ key: `${c.sc}|${c.kind}`, leaves: c.g.leaves, anchors: c.g.gate.anchors, weak: c.g.weakLeaves }));
const SCRIPT_TEST: Record<Sc, RegExp> = {
  latin: /[a-z]/,
  hangul: /[ᄀ-ᇿ㄰-㆏가-힯]/u,
  cjk: /[぀-ヿ㐀-鿿]/u,
  thai: /[฀-๿]/u,
  cyrillic: /[Ѐ-ӿ]|[a-z]/u,
  arabic: /[؀-ۿ]/u,
};
// A gift offered "for free, no address needed" asks for nothing.
const NO_ASK = /(?:no|not|without|never|nunca|sin|sans|ohne|senza|tanpa|walang|olmadan|zonder|bez) (?:\p{L}+ )?(?:address|direccion|adresse|indirizzo|alamat|adres|location|age|edad)/u;

// "you are not alone", "no estas solo", "nie jestes sam": a helper, not a probe.
const NEG_BEFORE = /(?:^|\s)(?:no|not|nao|non|nie|nunca|never|pas|ne|nicht|kein|dont|bukan|tidak|hindi|degil|nem|ni)\s+$/u;

/** The signs in a squashed text, as offsets in it. */
export function findSigns(sq: string): SignHit[] {
  const out: SignHit[] = [];
  if (!sq) return out;
  const has = { latin: SCRIPT_TEST.latin.test(sq), hangul: SCRIPT_TEST.hangul.test(sq), cjk: SCRIPT_TEST.cjk.test(sq), thai: SCRIPT_TEST.thai.test(sq), cyrillic: SCRIPT_TEST.cyrillic.test(sq), arabic: SCRIPT_TEST.arabic.test(sq) };
  const open = INDEX.probe(sq);
  for (const c of COMPILED) {
    const rx = has[c.sc] ? pick(open, c.g) : null;
    if (!rx) continue;
    rx.lastIndex = 0;
    for (const m of allMatches(rx, sq)) {
      if (!m[0]) continue;
      if (c.kind === 'gift' && NO_ASK.test(m[0])) continue;
      const s = m.index ?? 0;
      if (c.kind === 'iso' && NEG_BEFORE.test(sq.slice(Math.max(0, s - 12), s))) continue;
      out.push({ kind: c.kind, start: s, end: s + m[0].length });
    }
  }
  return out;
}
