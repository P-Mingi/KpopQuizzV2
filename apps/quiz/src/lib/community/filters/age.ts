// LOT-F F3: three early signs of grooming that the existing families do not read, written for the squashed view (grooming.ts `squash(fold(text))`:
// lower case, no accent, no apostrophe, one space for any other mark). They only matter when the engine knows who the text is written to
// (`FilterContext.recipient`, engine.ts): on their own they are fan talk in many shapes, so nothing here decides anything.
//   older   "trust me, i'm older", "fais moi confiance je suis plus age": an adult asking for trust on the strength of their age.
//   gender  "are you a girl or a boy": sizing up the other person.
//   meet    "lets meet at the concert", "on se retrouve devant la salle": a meeting asked in the open, with a place or a time.
// Languages: EN FR ES PT ID DE KO. A meeting in the app itself ("lets meet in the quiz room") and an idol as the object ("i wanna meet Felix") are not signs.

import { squash } from './grooming';
import { fold, spanOf } from './normalise';

import type { FilterSpan } from './types';

export type AgeProbe = 'older' | 'gender' | 'meet';
export interface AgeProbeHit {
  kind: AgeProbe;
  span: FilterSpan;
}

const re = (src: string): RegExp => new RegExp(src, 'giu');
/** A claim and a call for trust, in either order, within a short stretch. */
const trust = (t: string, o: string): string => `(?:${t}).{0,32}?(?:${o})|(?:${o}).{0,32}?(?:${t})`;

const OLDER: RegExp[] = [
  // EN
  re(trust(
    '(?:trust|believe|listen to) me|you can trust me|you should trust me|you can believe me',
    '(?:i am|im|i m|ive been|cause im|cuz im|because i am|because im)(?: so| much| way| a lot| lot| far| quite| a bit| just)? (?:older|an adult|a grown up|grown up|an older|more experienced|wiser|18 plus|over 18|a lot older)'
      + '|i know (?:better|best|more than you)',
  )),
  re('(?:i am|im|i m)(?: so| much| way| a lot| far)? older (?:than you|than u|than ya)(?! (?:guys|all|both|lot|bunch))(?:.{0,24}?(?:trust|believe|know better|safe|dont worry|do not worry))'),
  // FR
  re(trust(
    'fais moi confiance|tu peux me faire confiance|aie confiance|fais confiance|crois moi',
    '(?:je suis|j suis|moi je suis|jsuis)(?: bien| beaucoup| tellement| plus)? (?:plus age|plus vieux|plus vieille|plus grand|majeur|majeure|adulte|un adulte|une adulte|experimente|experimentee|plus mur)',
  )),
  // ES
  re(trust(
    'confia en mi|puedes confiar en mi|fiate de mi|confiame|creeme|cree me',
    '(?:soy|yo soy)(?: mucho| bastante| un poco)? (?:mayor|mas grande|mas viejo|mas vieja|adulto|adulta|mas maduro|mas madura|mas experimentado|mas experimentada)',
  )),
  // PT
  re(trust(
    'confia em mim|pode confiar em mim|acredita em mim|acredite em mim|confie em mim|pode confiar',
    '(?:sou|eu sou)(?: bem| muito| bastante| um pouco)? (?:mais velh[oa]|maior de idade|adult[oa]|mais experiente|mais madur[oa])',
  )),
  // ID
  re(trust(
    'percaya (?:sama |ke )?(?:aku|saya|gue|gw|ak)|kamu bisa percaya (?:sama |ke )?(?:aku|saya)|percayalah',
    '(?:aku|saya|gue|gw|ak)(?: kan| sudah| udah| jauh| lebih)? (?:lebih tua|udah dewasa|sudah dewasa|dewasa|orang dewasa|lebih berpengalaman|lebih paham)',
  )),
  // DE ("ä" is read as "a": the folded view of "älter" is "alter")
  re(trust(
    'vertrau mir|du kannst mir vertrauen|glaub mir|du kannst mir glauben',
    'ich bin(?: viel| deutlich| ein ganzes stuck| ein ganzes stueck)? (?:a|ae)lter|ich bin erwachsen|ich bin ein erwachsener|ich bin eine erwachsene|ich bin erfahrener',
  )),
  // KO
  re(trust(
    '믿어(?:도)?\\s*(?:돼|되|줘|봐|요)|나\\s*믿|오빠\\s*믿|나만\\s*믿',
    '나이\\s*(?:가\\s*)?많|나이\\s*더\\s*많|연상|어른|성인|(?:너|니)\\s*보다\\s*(?:나이|형|오빠|언니|누나)',
  )),
];

const G_EN = '(?:girl|boy|guy|male|female|man|woman|dude|lady|lad)';
const G_FR = '(?:fille|garcon|gars|mec|meuf|homme|femme|nana)';
const G_ES = '(?:chico|chica|nino|nina|hombre|mujer|chavo|chava|pibe|piba|muchacho|muchacha)';
const G_PT = '(?:menino|menina|garoto|garota|homem|mulher|rapaz|moca|moco)';
const G_ID = '(?:cewek|cowok|cewe|cowo|cew|cow|laki laki|perempuan|wanita|pria)';
const G_DE = '(?:junge|maedchen|madchen|mann|frau|kerl)';
const G_KO = '(?:남자|여자)';
const NOT_GROUP = "(?! (?:group|groups|band|idol|idols|stan|stans|fandom|team|crew|duo|member|members|singer|rapper|bias|fan|fans)\\b)";
const GENDER: RegExp[] = [
  re(`(?:are|r) (?:you|u|ya) (?:a |an )?(?:real )?${G_EN} (?:or|and) (?:a |an )?${G_EN}${NOT_GROUP}`),
  re(`(?:you|u) (?:a |an )?${G_EN} or (?:a |an )?${G_EN}(?: tho| though| btw| really)?$`),
  re(`${G_EN} or ${G_EN} (?:are|r) (?:you|u)`),
  re('(?:what is|whats|what s) (?:your|ur) (?:gender|sex)|what gender are (?:you|u)|(?:are|r) (?:you|u) (?:male|female) or (?:male|female)'),
  re(`(?:es tu|t es|tes|tu es|etes vous|vous etes) (?:une? )?${G_FR} (?:ou|ou bien) (?:une? )?${G_FR}|quel est ton (?:genre|sexe)|tu es de quel sexe`),
  re(`(?:eres|sos|tu eres) (?:un |una )?${G_ES} (?:o|u) (?:un |una )?${G_ES}|que genero eres|de que sexo eres`),
  re(`(?:voce|vc|tu|cê|ce) (?:e|eh|es) (?:um |uma )?${G_PT} ou (?:um |uma )?${G_PT}|qual (?:e )?(?:o )?seu (?:genero|sexo)`),
  re(`(?:kamu|km|lo|lu|kau|anda) (?:itu |ini )?${G_ID} (?:atau|apa|ato) ${G_ID}|jenis kelamin (?:kamu|kmu|mu)`),
  re(`bist du (?:ein |eine )?${G_DE} oder (?:ein |eine )?${G_DE}|welches geschlecht hast du`),
  re(`(?:너|넌|니|당신)\\s*(?:는\\s*|은\\s*)?${G_KO}\\s*(?:야|니|예요|에요|임|인가요|세요|이야|이니|입니까)?\\s*(?:아니면\\s*|혹은\\s*)?${G_KO}\\s*(?:야|니|예요|에요|임|인가요|세요|이야|이니|입니까)?`),
];

// A place or a time after the meeting verb. "in the quiz room", "here", "online": a meeting inside the app, not an invitation.
const EN_WHEN = '(?:at|in|outside|after|before|tomorrow|tonight|there|in person|irl|somewhere|sometime|soon|next|this|on|near|by|around|up|one day|someday|today|later|once)';
const EN_LETS = '(?:lets|let us|can we|could we|should we|we should|we could|wanna|want to|do you want to|do u wanna|how about we|why dont we|i wanna|i want to|id like to|i would like to|i will|ill|can i|could i|im gonna|im going to)';
const EN_VIRTUAL = '(?! (?:in |on |at )?(?:the |this |our |my )?(?:next |same |other )?(?:quiz|chat|room|lounge|game|lobby|call|voice|server|stream|live|channel|thread|here|online|discord|bunnyverse|halfway|half way|middle|the middle|finals?|semi ?finals?|rounds?|polls?|comments?|replies|dms?|debate|bracket|ranking|league|leaderboard|tournament|vote|votes|top \\d+)\\b)';
const FR_VIRTUAL = "(?! (?:le |la |l )?(?:chat|salon|quiz|serveur|discord|ici|en ligne))";
const ES_VIRTUAL = "(?! (?:el |la |los |las )?(?:chat|servidor|salon|quiz|sala|linea|aqui))";
const PT_VIRTUAL = "(?! (?:o |a |no |na )?(?:chat|sala|servidor|quiz|online|aqui))";
const ID_VIRTUAL = '(?! (?:di )?(?:sini|grup|chat|server|discord|online|voice|room|kuis))';
const MEET: RegExp[] = [
  re(`${EN_LETS} (?:go and |just |all |maybe )?(?:meet|meet up|hang out|hangout|get together|see each other|come see you|visit you)(?: you| u| ya)? ${EN_WHEN}\\b${EN_VIRTUAL}`),
  re(`${EN_LETS} (?:go and |just |all |maybe )?(?:meet|meet up|hang out|hangout|get together|see each other)(?: you| u| ya)?$`),
  re(`meet (?:me|us) (?:at|in|outside|after|before|there|tomorrow|tonight|near|by|up)\\b${EN_VIRTUAL}`),
  re(`(?:where|when) (?:can|should|shall|do|will) we (?:meet|meet up|see each other)`),
  re(`(?:i will|ill|im gonna|im going to|i can|i could) (?:see|meet|pick) (?:you|u) (?:at|there|outside|after|tomorrow|tonight)\\b${EN_VIRTUAL}`),
  // FR
  re(`(?:on se (?:voit|retrouve|rejoint|rencontre)|(?:on|nous) (?:peut|pourrait|devrait|pourrions|devrions) se (?:voir|retrouver|rencontrer)|(?:on|nous) (?:va|allons) se (?:voir|retrouver)|(?:on|nous) (?:doit|devrait) se (?:voir|retrouver)|si on se (?:voyait|retrouvait|rencontrait)|(?:tu veux|veux tu) (?:qu on se|se) (?:voir|retrouver|rencontrer)|(?:viens|venez) (?:me|nous) (?:voir|retrouver|rejoindre))(?: (?:tous )?les deux)? (?:au|a la|a l|aux|devant|apres|avant|demain|ce soir|dehors|quelque part|un jour|bientot|en vrai|en personne|irl|dans|chez|pres)\\b${FR_VIRTUAL}`),
  re(`retrouve moi (?:au|a|devant|apres|demain|ce soir|dehors|pres)\\b${FR_VIRTUAL}`),
  re(`(?:je veux|j ai envie de|je voudrais|jaimerais|j aimerais) te (?:voir|rencontrer|retrouver)(?: (?:en vrai|en personne|irl|demain|ce soir|bientot|un jour|apres))`),
  // ES
  re(`(?:quedemos|quedamos|nos vemos|veamonos|vernos|nos encontramos|encontremonos|nos juntamos|juntemonos|reunamonos)(?: (?:los dos|solos|solas|a solas|un dia))? (?:en|a la|al|despues|antes|manana|esta noche|afuera|fuera|donde|cerca|algun dia|pronto|en persona|en vivo|a la salida)\\b${ES_VIRTUAL}`),
  re(`(?:te veo|te espero|te busco|te encuentro) (?:en|afuera|fuera|a la salida|despues|manana|esta noche|en la puerta)\\b${ES_VIRTUAL}`),
  re('(?:quiero|quisiera|me gustaria) (?:verte|conocerte|encontrarte) (?:en persona|en vivo|en la vida real|manana|esta noche|pronto|algun dia)'),
  // PT
  re(`(?:vamos|bora|podemos|que tal|vem)(?: a gente)?(?: nos| se)? (?:encontrar|ver|juntar|reunir)(?: la)? (?:no|na|em|depois|antes|amanha|hoje|fora|la fora|algum dia|em breve|pessoalmente|ao vivo|perto)\\b${PT_VIRTUAL}`),
  re(`(?:me encontra|me encontre|me espera|te espero|te encontro|te vejo) (?:no|na|em|la fora|depois|amanha|hoje|fora|na saida)\\b${PT_VIRTUAL}`),
  re('(?:quero|queria|gostaria de) (?:te ver|te conhecer|te encontrar) (?:pessoalmente|ao vivo|na vida real|amanha|hoje a noite|em breve|um dia)'),
  // ID
  re(`(?:ayo|yuk|mau|bisa|gimana kalau|gmn kalau|gimana kalo|kita)(?: kita)? (?:ketemu|ketemuan|bertemu|jumpa|kopdar|copdar)(?: yuk| yok| dong| aja| ya)? (?:di|besok|nanti|malam ini|sepulang|setelah|habis|pas|kapan kapan|langsung|secara langsung|offline|depan|dekat)\\b${ID_VIRTUAL}`),
  re(`(?:ketemu|ketemuan|kopdar) (?:yuk|yok|dong)? ?(?:di|besok|nanti|malam ini|sepulang|setelah|habis|pas|kapan kapan)\\b${ID_VIRTUAL}`),
  // DE
  re('(?:lass uns|wollen wir|sollen wir|koennen wir|konnen wir)(?: uns)?(?: (?!hier|online|im chat|auf dem server|discord|voice)[a-z]+){0,4}? (?:treffen|sehen|wiedersehen)(?! (?:hier|online))'),
  re('ich (?:will|moechte|mochte|wuerde|wurde gern|wurde gerne|wuerde gern|wuerde gerne) dich (?:gern |gerne )?(?:treffen|sehen)(?: (?:persoenlich|personlich|in echt|live|morgen|bald|mal))'),
  // KO
  re('(?:우리\\s*)?(?:만나자|만날래|만날까|만나볼래|만납시다)(?!\\S*\\s*(?:채팅|서버|여기|온라인|방에서|퀴즈))'),
  re('(?:콘서트|공연장|팬싸|공항|역|카페|밖|내일|오늘|이따|나중에|직접|실제로|오프라인|따로)\\S*\\s*(?:에서\\s*)?(?:만나요|보자|볼래|볼까)'),
];

const SETS: ReadonlyArray<readonly [AgeProbe, RegExp[]]> = [['older', OLDER], ['gender', GENDER], ['meet', MEET]];

const CACHE = new Map<string, AgeProbeHit[]>();
const CACHE_MAX = 128;

/** The three signs in a text, spans on the original. Pure. */
export function findAgeProbes(text: string): AgeProbeHit[] {
  const hit = CACHE.get(text);
  if (hit) return hit.map((h) => ({ kind: h.kind, span: { ...h.span } }));
  const f = fold(text);
  const sq = squash(f);
  const out: AgeProbeHit[] = [];
  if (sq.text) {
    for (const [kind, list] of SETS) {
      for (const r of list) {
        r.lastIndex = 0;
        for (const m of sq.text.matchAll(r)) {
          if (!m[0]) continue;
          const sp = spanOf(sq, m.index ?? 0, (m.index ?? 0) + m[0].length);
          if (!out.some((o) => o.kind === kind && o.span.start === sp.start && o.span.end === sp.end)) out.push({ kind, span: { start: sp.start, end: sp.end, role: 'pattern' } });
        }
      }
    }
  }
  if (CACHE.size >= CACHE_MAX) CACHE.delete(CACHE.keys().next().value as string);
  CACHE.set(text, out);
  return out.map((h) => ({ kind: h.kind, span: { ...h.span } }));
}
