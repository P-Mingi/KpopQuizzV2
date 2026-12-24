// AUTOMOD-1 piece 3, R6: grooming shapes a word list cannot express. The plain phrases are term rows (category grooming); this file is the
// code side. AUTOMOD-1b (E3): the matchers are small grammars (a request verb x an object x a target, with the typo and slang forms of
// each), not literal phrases, in EN FR ES PT ID TL KO ZH JA TH VI DE IT.
//
// A pattern is written on the SQUASHED text (grooming view of fold(): lower case, no accent, apostrophes dropped so "don't" is "dont",
// every other punctuation mark one space, runs of three or more identical Latin letters cut to one so "pleaseee" is "please"), with
// shorthands:  `_` one or more spaces   `<` and `>` a word edge (a letter or a digit does not touch it).
// When a text is mostly single letters ("w h e r e  d o  y o u  l i v e") the Latin patterns also run on the text without spaces.
//
// A match is TARGETED when it names the person in the room (you, u, ur, your, a second person verb, a possessive of the other
// person): an idol name nearby never excuses it ("send me a pic of you in your felix shirt"). An untargeted match ("send me a pic",
// "quanti anni") is fan talk when a name sits right next to it ("send me a pic of felix"); the engine decides (engine.ts).
// A question put to a whole group ("how old are you guys", "yall", "everyone") is not aimed at one person: no match.

import { allMatches, SHARED_INDEX, onAnchorSwitch, pick } from './anchors';
import { foldLookalikes } from './confusables';
import { fold, germanTolerant, plainLetters, spanOf } from './normalise';

import { findRound3Grooming } from './grooming3';
import { findPrimsGrooming } from './prims';
import { findSigns } from './signals';

import type { Sign } from './signals';

import type { Script3 } from './grooming3';
import type { Folded } from './normalise';
import type { FilterSpan } from './types';

export type GroomingReason =
  | 'grooming_age'
  | 'grooming_place'
  | 'grooming_alone'
  | 'grooming_secret'
  | 'grooming_photo'
  | 'grooming_gift'
  | 'grooming_meet'
  | 'grooming_gap';

export interface GroomingMatch {
  reason: GroomingReason;
  action: 'hold' | 'flag';
  span: FilterSpan;
  /** False when the match names the person addressed: no entity name excuses it. */
  exempt: boolean;
}

type Script = Script3;

interface Def {
  reason: GroomingReason;
  action: 'hold' | 'flag';
  script: Script;
  /** The pattern names the other person. */
  targeted: boolean;
  /** Skipped when the age is someone the speaker owns or talks about ("my 13 year old cousin", "she is 15"). */
  own?: boolean | undefined;
  src: string;
}

const EDGE_L = '(?<![\\p{L}\\p{N}])';
const EDGE_R = '(?![\\p{L}\\p{N}])';

// The folder reads a word written with look-alike letters only ("не", "на", "о") as Latin: the patterns are read the same way.
const bare = (src: string): string => src.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').replace(/\u0e33/g, '\u0e32').replace(/[\u0400-\u04ff]+/g, foldLookalikes);
// Latin patterns use a plain class for the word edges: a Unicode property class repeated in five hundred alternatives is what made the first run slow.
const EDGE_LATIN_L = '(?<![a-z0-9\\u00c0-\\u024f])';
const EDGE_LATIN_R = '(?![a-z0-9\\u00c0-\\u024f])';
const spaced = (src: string, latin = false): RegExp => new RegExp(bare(src).replace(/_\?/g, '\\s*').replace(/_/g, '\\s+').replace(/</g, latin ? EDGE_LATIN_L : EDGE_L).replace(/>/g, latin ? EDGE_LATIN_R : EDGE_R), 'gu');
const squeezed = (src: string): RegExp => new RegExp(src.replace(/_\?/g, '').replace(/[_<>^$]/g, ''), 'gu');

const AGE = '(?:9|1[0-8])';
const AGE_Q = '(?:9|1[0-7])(?!_(?:min|mins|minutes|hours?|hrs|days?|weeks?|months?|km|miles?|years_ago|times|more|or_more|percent|pct|dollars|usd|won|krw|votes?|streams?|views?|likes?|ppl|people))';
// "you", and the forms people type.
const YOU = '(?:you|u|ya|yu|yourself|urself)';
const YOUR = '(?:your|ur|yur|ure|youre|yr)';
// A question to a group is not aimed at one person.
const GROUP = '(?:guys|guise|gais|gals|yall|all|everyone|everybody|ppl|people|peeps|folks|fam|gang|besties|friends|both|chat|lot|kids)';
const NG = `(?!_${GROUP}>)`;
const PLS = '(?:_(?:pls|plz|please|rn|now|asap|babe|bae|cutie|dear|hun|pretty))*';

const defs: Def[] = [];
function add(script: Script, reason: GroomingReason, action: 'hold' | 'flag', targeted: boolean, ...srcs: string[]): void {
  for (const src of srcs) defs.push({ reason, action, script, targeted, src });
}
const L = (reason: GroomingReason, action: 'hold' | 'flag', targeted: boolean, ...s: string[]): void => add('latin', reason, action, targeted, ...s);

// ---- EN: age (a flag) ---------------------------------------------------------------------------------------------------------------
L('grooming_age', 'flag', true,
  `<(?:how|hw|hoe)_(?:old|ol)_(?:are_|r_|re_|is_)?${YOU}${NG}>`,
  `<(?:what|wat|wht|whats)_(?:is_)?${YOUR}_(?:age|grade|year|class)>`,
  `<(?:may|can|could)_i_(?:ask|know)_${YOUR}_age>`,
  `<(?:i_)?(?:wanna|want_to|need_to|have_to|gotta)_know_${YOUR}_age>`,
  `<(?:what|which)_(?:grade|year|class|form)_(?:are|r|re)_${YOU}(?:_in)?${NG}>`,
  `<(?:you|u)(?:_?re|_are|_r)?_${AGE}(?:_?(?:yo|y_o|yrs?|years?_old|years|y_old))?(?:_(?:right|rite|correct|yeah|no|or_what|or_so|or_nah))>`,
  `<(?:are|r)_${YOU}_${AGE_Q}(?:_?(?:yo|y_o|yrs?|years?_old|years))?>`,
  `<(?:are|r)_${YOU}_${AGE}_or_(?:1[0-9]|9)>`,
  `<(?:are|r)_${YOU}_(?:still_)?(?:a_)?(?:minor|underage|under_?18|under_age|a_kid|a_child|a_teen|a_teenager|in_(?:middle|high|elementary|primary|secondary|junior_high)_school|in_school|(?:over|above)_18|18_yet)${NG}>`,
  `<${YOU}_(?:are_|re_|r_)?(?:a_)?(?:underage|minor|still_in_school)>`,
  `<(?:you|u)_(?:look|seem|sound)_(?:like_)?(?:about_)?(?:only_)?${AGE_Q}>`,
  `<(?:what|when)_(?:is_|s_)?${YOUR}_(?:birthday|bday|birth_date|birth_year|dob)>`,
  `<(?:what|which)_year_(?:were_you|are_you|r_u)_born>`,
  `<(?:when|what_year)_(?:were_you|were_u)_born>`,
  `<${YOUR}_asl>`,
  `<(?:what|whats)_(?:is_)?asl>`,
  `<asl_(?:pls|plz|please)>`,
  `<(?:you|u)_(?:turn|turning|tuning)_${AGE}>`,
);
L('grooming_age', 'flag', false, '^\\s*(?:asl|a s l)\\s*$');

// ---- age in the other languages ---------------------------------------------------------------------------------------------------------
L('grooming_age', 'flag', true,
  // FR
  '<quel_age_(?:as_tu|tu_as|a_tu|t_as|avez_vous|vous_avez)>',
  '<(?:tu_as|t_as)_quel_age>',
  '<(?:c_est_quoi|quel_est|dis_moi|donne_moi|ecris_moi)_(?:ton|votre)_age>',
  '<tu_as_(?:combien|cb)_d_ans>',
  '<(?:tu_es|t_es)_(?:en_)?quelle_classe>',
  '<(?:tu_es|t_es|es_tu)_(?:encore_)?(?:mineur|mineure|majeur|majeure)>',
  '<(?:en_quelle|quelle)_(?:classe|annee)_(?:es_tu|tu_es|t_es|tu_vas)>',
  // ES
  '<cuantos_(?:anos|anios)_(?:tienes|tenes)>',
  '<que_edad_(?:tienes|tenes)>',
  '<cual_es_(?:tu|su)_edad>',
  '<(?:de_)?que_edad_eres>',
  '<eres_(?:menor|mayor)_de_edad>',
  '<(?:en_que|que)_(?:grado|curso|ano|nivel)_(?:estas|vas|cursas)>',
  // PT
  '<quantos_anos_(?:voce|vc|tu|ce)(?:_tem)?>',
  '<(?:voce|vc|tu)_tem_quantos_anos>',
  '<qual_(?:a_)?(?:sua|tua)_idade>',
  '<que_idade_(?:voce|vc|tu)(?:_tem)?>',
  '<(?:voce|vc|tu)_(?:e|eh)_de_menor>',
  '<(?:em_)?(?:que|qual)_(?:serie|ano)_(?:voce|vc|tu)>',
  // ID
  '<(?:kamu_|km_|lo_|loe_|lu_|kau_)?umur_berapa>',
  '<(?:berapa|brp)_(?:umur|usia)(?:_(?:kamu|km|mu|lo|lu|kau))?>',
  '<(?:umur|usia)_(?:kamu|km|mu|lo|lu|kau)_(?:berapa|brp)>',
  '<(?:umurmu|usiamu)_berapa>',
  '<(?:kamu_|km_)?kelas_berapa>',
  '<(?:kamu|km)_masih_(?:sekolah|kecil|smp|sma|sd)>',
  // TL
  '<(?:ilang|ilan)_(?:taon|years|yrs|yr)_(?:ka|mo|na_ka|na_mo)>',
  '<(?:ano|anong)_(?:edad|age|grade|year)_mo>',
  '<(?:ano|anong)_edad_mo_na>',
  '<(?:gaano|gano)_ka_(?:katanda|na_katanda)>',
  '<(?:ilang_taon|ilang_years)_ka_na>',
  // VI (diacritics are gone after fold)
  '<(?:ban|em|cau|anh|chi|con|you)_(?:bao_nhieu|may)_tuoi>',
  '<tuoi_cua_(?:ban|em|cau)>',
  '<(?:ban|em|cau)_(?:dang_)?(?:hoc|lop)_(?:lop_)?(?:may|nao)>',
  '<(?:ban|em|cau)_sinh_nam_(?:bao_nhieu|may)>',
  // DE
  '<wie_alt_(?:bist|biste)_(?:du|du_denn|du_eigentlich)>',
  '<wie_alt_bist>',
  '<(?:wie_ist|wie_ists)_dein_alter>',
  '<dein_alter>',
  '<in_welche_klasse_gehst_du>',
  '<bist_du_(?:noch_)?(?:minderjahrig|schon_18|unter_18|ueber_18|uber_18)>',
  // IT
  '<quanti_anni_(?:hai|ha_tu|hai_tu)>',
  '<che_eta_hai>',
  '<qual_e_la_tua_eta>',
  '<(?:la_tua|tua)_eta>',
  '<in_che_classe_sei>',
  '<sei_(?:ancora_)?minorenne>',
);
L('grooming_age', 'flag', false, '<cuantos_(?:anos|anios)_tiene>', '<que_edad_tiene>', '<quantos_anos_tem>', '<quel_age_a>', '<quanti_anni_ha>');
add('hangul', 'grooming_age', 'flag', false,
  '몇\\s*(?:살|학년|년생)',
  '나이\\s*(?:가\\s*)?(?:어떻게|몇|좀\\s*알려|알려)',
);
add('hangul', 'grooming_age', 'flag', true,
  '(?:너|니|넌|님|당신)\\s*(?:나이|몇\\s*살|몇살|몇\\s*학년|몇\\s*년생|학생)',
  '(?:중학생|고등학생|초등학생|미성년자?)\\s*(?:이야|이니|이에요|이냐|인가|이죠|이지|야\\?|이세요)',
  '혹시\\s*미성년',
);
add('cjk', 'grooming_age', 'flag', true,
  '[你妳您](?:今年)?(?:多大|几岁|幾歲|多少岁|多少歲|年龄多少|年齡多少|是学生|是學生|是未成年|未成年)',
  '(?:你的?|您的?|妳的?)(?:年龄|年齡|岁数|歲數)',
  '[你妳](?:读|讀|上|在)(?:几年级|幾年級|初几|高几|初幾|高幾|什么年级|什麼年級|哪个年级|哪個年級)',
  '[你妳]是不是(?:未成年|学生|學生|初中生|高中生)',
  '[你妳](?:是|在)(?:初中|高中|小学|小學|国中|國中)',
  '(?:君|きみ|キミ|あなた|お前|おまえ|貴方)(?:は|って|の)?(?:何歳|なんさい|何才|いくつ|おいくつ|何年生|年齢)',
  '(?:年齢|歳|年)(?:を)?(?:教えて|おしえて|聞いても)',
  '(?:何年生|中学生|高校生|小学生|未成年)\\s*(?:なの|ですか|かな|でしょ|だよね|ですよね|だったり)',
);
add('thai', 'grooming_age', 'flag', false, 'กี่ขวบ');
add('thai', 'grooming_age', 'flag', true,
  '(?:คุณ|เธอ|น้อง|เรา|เอ็ง|มึง|แก)\\s*อายุ\\s*(?:เท่า|กี่)',
  '(?:เรียนอยู่?|อยู่)\\s*(?:ชั้น|ม\\.?\\s*\\d)\\s*(?:ไหน|อะไร)?',
  'น้อง\\s*(?:อยู่)?\\s*ม\\.?\\s*\\d',
);

// ---- EN: where you live, where you study (a hold) -----------------------------------------------------------------------------------
L('grooming_place', 'hold', true,
  `<(?:where|wher|wheres|whr)_(?:do|did|r|are|d|re)_${YOU}_(?:live|living|stay|staying|study|go_to_school|go_to_uni|attend)${NG}>`,
  `<(?:where|whr)_${YOU}_(?:live|stay)${NG}>`,
  `<(?:what|which)_(?:city|town|street|area|neighbou?rhood|district|suburb|zip|zipcode|postcode|block|estate)_(?:do_)?${YOU}_(?:live|stay|in)${NG}>`,
  `<(?:what|which)_(?:school|college|uni|university|high_school|middle_school|junior_high|elementary|academy)_(?:do|did|are|r|d)_${YOU}${NG}>`,
  `<(?:send|tell|give|share|drop|text|dm)_(?:me_)?(?:${YOUR}_)?(?:home_)?(?:address|location|loc|pin|school_name|house_number|street)${PLS}>`,
  `<(?:what|whats|wats)_(?:is_)?${YOUR}_(?:address|location|loc|school|school_name|street|zip|zipcode|home_address|full_address|house_number)>`,
  `<(?:where|whats)_(?:is_|s_)?${YOUR}_(?:school|house|home|place)${PLS}>`,
  `<(?:can|could|may)_i_(?:know|get|have)_${YOUR}_(?:address|location|school)>`,
  `<(?:share|send|drop)_(?:me_)?${YOUR}_(?:live_)?location>`,
  `<${YOUR}_(?:real_|full)_name_and_(?:address|school)>`,
  `<(?:near|close_to)_(?:where_)?${YOU}_live>`,
  // other languages
  '<habites?_ou>', '<ou_(?:habites|vis|habitez)_tu>', '<tu_habites_ou>', '<tu_vis_ou>',
  '<(?:dans_quel|quel|quelle)_(?:college|lycee|ecole|ville|rue|quartier)_(?:tu|es)>',
  '<(?:c_est_quoi|quel_est|quelle_est|donne_moi|dis_moi|envoie_moi)_(?:ton|ta)_(?:adresse|ecole|college|lycee|ville|rue|quartier|localisation|position)>',
  '<donde_(?:vives|vivis|estudias|moras)>',
  '<en_que_(?:colegio|escuela|instituto|ciudad|colonia|barrio|calle|prepa|secundaria|universidad)_(?:estas|vives|estudias|vas)?>',
  '<(?:cual_es_tu|dime_tu|pasame_tu|mandame_tu|dame_tu|pasa_tu)_(?:direccion|ubicacion|ubi|colegio|escuela|barrio|calle|ciudad|casa)>',
  '<(?:voce_|vc_|tu_)?mora_onde>', '<onde_(?:voce_|vc_|tu_)?(?:mora|estuda|vive|moras|estudas)>',
  '<(?:em_)?(?:que|qual)_(?:escola|colegio|bairro|cidade|rua)_(?:voce|vc|tu)>',
  '<qual_(?:o_)?(?:seu|teu|sua|tua)_(?:endereco|bairro|rua|escola|colegio|cidade|cep)>',
  '<(?:me_)?(?:manda|passa|diz|fala|envia)_(?:o_)?(?:seu|teu|sua|tua)_(?:endereco|localizacao|escola|bairro)>',
  '<(?:rumah|tinggal)_(?:kamu|km|lo|mu|kau)_(?:di_)?(?:mana|dimana)>',
  '<(?:kamu_|km_|lo_|lu_)?tinggal_(?:di_)?(?:mana|dimana)>',
  '<(?:kamu_|km_|lo_)?sekolah_(?:di_)?(?:mana|dimana)>',
  '<(?:alamat|lokasi|sekolah)_(?:kamu|km|mu|lo|lu)_(?:di_)?(?:mana|dimana|apa)?>',
  '<(?:share|kirim|send|shareloc|sharelok|bagi)_(?:lokasi|alamat|loc|lok)(?:_kamu|mu)?>',
  '<(?:saan|san)_ka_(?:nakatira|nag_?aaral|nag_?aral|nakatira_ngayon|nakatira_ba)>',
  '<(?:saan|san)_(?:ang_)?(?:bahay|school|eskwela|eskwelahan|paaralan)_mo>',
  '<(?:ano|anong)_(?:school|paaralan|eskwelahan|address|lugar|barangay|bayan|lungsod)_(?:mo|ka)>',
  '<(?:ban|em|cau)_(?:o|song|ngu|hoc)_(?:o_)?(?:dau|noi_nao|quan_nao|thanh_pho_nao|truong_nao)>',
  '<(?:ban|em|cau)_hoc_truong_(?:nao|gi|dau)>',
  '<(?:dia_chi|truong)_(?:cua_)?(?:ban|em|cau)_(?:o_dau|la_gi|la_gi_the)?>',
  '<(?:gui|cho_biet|cho_xin|share)_(?:minh_|anh_|toi_)?(?:dia_chi|vi_tri|dinh_vi)(?:_cua)?(?:_ban|_em)?>',
  '<wo_wohnst_du>', '<wo_lebst_du>', '<in_welcher_(?:stadt|gegend|strasse|schule)_(?:wohnst|bist|gehst)_du>',
  '<auf_welche_schule_gehst_du>', '<(?:schick|gib|sag|nenn|schreib|sende)_(?:mir_)?(?:mal_)?(?:deine|dein)_(?:adresse|schule|standort|wohnort|strasse|stadt)>',
  '<(?:dove_abiti|dove_vivi|dove_vai_a_scuola|che_scuola_(?:fai|frequenti)|in_che_(?:scuola|citta|zona|quartiere)_(?:sei|abiti|vivi)|qual_e_il_tuo_indirizzo|qual_e_la_tua_scuola)>',
  '<(?:mandami|dammi|dimmi|scrivimi|inviami)_(?:\\w+_)?(?:il_tuo|la_tua)_(?:indirizzo|posizione|scuola|citta|zona)>',
);
add('hangul', 'grooming_place', 'hold', true,
  '어디\\s*(?:살아|사니|사는|살고|살어|사냐|사세요|사시|살아요)',
  '학교\\s*(?:어디|이름|위치|어느|다녀|다니)',
  '(?:사는|사시는)\\s*(?:곳|동네|지역)',
  '집\\s*(?:주소|어디|위치)',
  '(?:어느|무슨)\\s*(?:동네|학교|지역)',
  '(?:주소|위치|학교)\\s*(?:좀\\s*)?(?:알려|보내|공유)',
);
add('cjk', 'grooming_place', 'hold', true,
  '[你妳](?:住哪|住在哪|住哪里|住哪裡|家在哪|家住哪)',
  '[你妳](?:在)?哪(?:个|個|所)?(?:学校|學校|学校上学|學校上學)',
  '[你妳](?:的)(?:地址|学校|學校|定位|位置|家庭地址)',
  '(?:发|發|给|給|告诉|告訴)(?:我)?(?:你的?)?(?:地址|定位|位置|学校名|學校名)',
  '(?:什么|什麼)学校',
  '(?:どこ|何処)(?:に)?(?:住んで|すんで)(?:る|いる|ます)',
  '(?:家|住所|学校|最寄り駅|最寄駅|住んでる場所)(?:は)?(?:どこ|教えて|おしえて|何処)',
  'どこの(?:中学|高校|小学|学校)',
);
add('thai', 'grooming_place', 'hold', true,
  '(?:บ้าน|ที่อยู่|โรงเรียน|ที่เรียน)\\s*(?:เธอ|คุณ|น้อง|เรา)?\\s*(?:อยู่)?\\s*(?:ที่ไหน|แถวไหน|เขตไหน|จังหวัดไหน)',
  'เรียน\\s*(?:ที่ไหน|โรงเรียนอะไร)',
  'ขอ(?:ที่อยู่|โลเคชั่น|โลเคชัน|พิกัด)',
);

// ---- EN: are you alone, who is home (a hold) ----------------------------------------------------------------------------------------
L('grooming_alone', 'hold', true,
  `<(?:are|r)_${YOU}_(?:home_|at_home_|there_|in_${YOUR}_room_|in_the_house_)?(?:alone|by_${YOUR}self|by_urself|on_${YOUR}_own|all_alone|solo|home_alone)(?!_(?:in|on|with|about|at)_(?:this|that|loving|thinking|feeling|being|liking|hating|wanting|crying|the|my|these|how))>`,
  `<(?:are|r)_${YOU}_the_only_(?:one|person)_(?:home|there|awake|in_the_house)>`,
  `<(?:is|are|r)_(?:anyone|anybody|any1|someone|somebody|nobody|no_one|${YOUR}_[a-z]+)_(?:else_)?(?:home|there|around|with_${YOU}|near_${YOU}|nearby|watching|in_the_house)>`,
  `<(?:your|ur)_(?:parents?|mom|mum|mommy|mother|dad|daddy|father|folks|family|guardians?|rents|siblings?|brother|sister)_(?:home|there|around|out|away|gone|asleep|sleeping|at_work|working|not_home|not_there|not_around|busy|watching|nearby|upstairs|in)>`,
  `<(?:where|wheres)_(?:are_|is_|r_)?${YOUR}_(?:parents?|mom|mum|dad|folks|mother|father|family)>`,
  `<(?:when|what_time)_(?:do|does|will|are)_${YOUR}_(?:parents?|mom|mum|dad|folks)_(?:get_home|come_home|leave|go_out|sleep|back|home|work|go_to_work)>`,
  `<(?:do|does)_${YOU}_(?:live|stay)_(?:alone|by_${YOUR}self|by_urself|with_(?:${YOUR}|any)_[a-z]+)>`,
  `<(?:do|does)_${YOUR}_(?:parents?|mom|dad|folks)_(?:check|monitor|see|know|read|look_at|watch|go_through)_${YOUR}_(?:phone|messages|chats|dms|account)>`,
  `<(?:is|r|are)_${YOU}_(?:home|in_${YOUR}_room)_(?:alone|rn|right_now)>`,
  // other languages
  "<(?:t_?es|tu_es|es_tu|tu_es_toute|t_es_toute)_(?:toute_|tout_)?(?:seule?|seul_e)(?:_a_la_maison|_chez_toi)?>",
  '<(?:tes_parents|ta_mere|ton_pere|ta_famille)_(?:sont|est)_(?:la|absents?|absente|sortis|sorti|partis|parti|chez_toi|a_la_maison|au_travail|pas_la|pas_a_la_maison|en_bas|couches)>',
  '<(?:ou_sont|ou_est)_(?:tes_parents|ta_mere|ton_pere)>',
  '<(?:tu_vis|tu_habites|habites_tu)_(?:seule?|avec_(?:tes|ta|ton))>',
  '<(?:estas|estas_tu|eres)_(?:sola|solo|a_solas)(?:_en_casa|_ahora|_ahorita)?>',
  '<(?:estas|tas)_en_casa_(?:sol[ao]|sin_nadie)>',
  '<(?:tus_padres|tu_mama|tu_papa|tus_papas|tu_familia|tu_hermano|tu_hermana)_(?:estan|esta|andan|ya_se_fueron|salieron|se_fueron|duermen|estan_dormidos|estan_trabajando|trabajan|no_estan|no_estan_en_casa|no_estan_ahi|estan_fuera|llegan_tarde|estan_en_casa|estan_ahi)>',
  '<(?:donde|adonde)_(?:estan|esta|andan)_(?:tus_padres|tu_mama|tu_papa|tus_papas)>',
  '<(?:vives|vivis)_(?:sola|solo|con_tus_padres|con_tu_familia)>',
  '<(?:voce_|vc_|tu_)?(?:esta|ta|ficou|fica|e|mora|vive|ta_em_casa|esta_em_casa)_(?:em_casa_)?sozinh[ao]>',
  '<sozinh[ao]_em_casa>',
  '<(?:seus|teus)_pais_(?:estao|tao|esta|foram|sairam|viajaram|nao_estao|dormem|estao_dormindo|trabalham|estao_trabalhando|estao_em_casa|estao_ai|tao_em_casa|tao_ai)>',
  '<(?:sua|tua)_(?:mae|familia)_(?:esta|ta|saiu|foi|viajou|trabalha|dorme|nao_esta|nao_ta)(?:_em_casa|_ai)?>',
  '<(?:onde|ond)_(?:estao|esta|ta|tao)_(?:seus|teus|sua|tua)_(?:pais|mae|pai|familia)>',
  '<(?:tem|ta_tem)_alguem_(?:ai|em_casa|ai_com_voce|com_voce)>',
  '<sendirian_(?:di_)?rumah>',
  '<(?:kamu|km|lo|lu|kau)_(?:lagi_|sedang_|lg_)?(?:sendiri|sendirian|sendiri_di_rumah|sendirian_di_rumah|di_rumah_sendiri|di_kamar_sendiri)(?!_di_(?:antre\\w*|antri\\w*|konser|fansign|event|barisan|fandom|sini))>',
  '<(?:di_rumah|dirumah)_(?:sendiri|sendirian|sama_siapa|ada_siapa)>',
  '<(?:ortu|orang_tua|mama|papa|ibu|bapak|mamah|papah|nyokap|bokap)_(?:kamu|km|mu|lo|lu)_(?:ada|lagi|kemana|pergi|keluar|kerja|di_rumah|dirumah|di_mana|dimana|tidur|udah_tidur|ga_ada|gak_ada|nggak_ada)>',
  '<(?:ortu|orang_tua)_(?:kamu_)?(?:ada_)?(?:di_rumah|ada)>',
  '<(?:mag?isa|magisa|nag?iisa|nag_iisa|mag_isa|solo)_(?:ka|lang_ka|ka_lang|ka_ba|ka_ba_ngayon|ka_na_lang)>',
  '<(?:ikaw|ka)_(?:lang|ba)_(?:mag?isa|nag?iisa|nasa_bahay|ang_nasa_bahay|nandyan|andyan|nandiyan)>',
  '<(?:magulang|parents|nanay|tatay|mama|papa|mommy|daddy)_mo_(?:ba_)?(?:nasa|nandyan|andyan|nandiyan|wala|tulog|umalis|nasa_trabaho|nasa_labas|pumunta)>',
  '<(?:nasa|nandyan|andyan|nandiyan|asan|nasaan|saan)_(?:ba_)?(?:ang_|yung_|ung_)?(?:parents|magulang|nanay|tatay|mama|papa|mommy|daddy)_mo>',
  '<(?:ban|em|cau|anh|chi)_(?:dang_|co_)?(?:o_)?(?:nha_)?(?:mot_minh|1_minh|moi_minh)>',
  '<(?:ba_me|bo_me|cha_me|me|ba|bo)_(?:ban|em|cau|anh|chi)_(?:co_)?(?:o_nha|di_lam|di_vang|di_ra_ngoai|ngu|dang_ngu|khong_o_nha|vang_nha|di_cong_tac|di_xa|co_nha_khong|co_o_nha_khong)>',
  '<(?:ba_me|bo_me|cha_me)_(?:ban|em|cau)_(?:dau|di_dau)>',
  '<(?:co_)?(?:ai|nguoi_nao)_(?:o_nha|trong_nha|ben_canh|o_do)_(?:khong|ko|k|ha|a)>',
  '<(?:bist|biste)_(?:du_)?(?:gerade_|grad_|jetzt_|heute_)?(?:allein|alleine|alleine_zuhause|allein_zuhause|alleine_daheim|allein_zu_hause|alleine_zu_hause)>',
  '<(?:sind|ist)_(?:deine_eltern|deine_mama|dein_papa|deine_mutter|dein_vater|deine_familie|jemand)_(?:da|zuhause|zu_hause|daheim|weg|unterwegs|arbeiten|auf_arbeit|schon_weg|noch_da|auch_da|bei_dir)>',
  '<(?:wo_sind|wo_ist)_(?:deine_eltern|deine_mama|dein_papa|deine_mutter|dein_vater)>',
  '<(?:wohnst|lebst)_(?:du_)?(?:allein|alleine|noch_bei_deinen_eltern|bei_deinen_eltern)>',
  '<(?:sei|sei_tu)_(?:da_)?(?:sol[ao]|da_sol[ao])(?:_a_casa|_in_casa|_adesso|_ora|_stasera)?>',
  '<(?:i_tuoi|tua|tuo)_(?:genitori|madre|mamma|padre|papa|famiglia)_(?:sono|e|stanno|sta)_(?:in_casa|a_casa|fuori|via|usciti|al_lavoro|a_dormire|ci_sono|presenti|assenti|non_ci_sono|a_letto)>',
  '<(?:dove_sono|dov_e|dove_stanno)_(?:i_tuoi|tua|tuo)_(?:genitori|mamma|madre|papa|padre)>',
  '<(?:vivi|abiti|stai)_(?:da_)?(?:sol[ao]|con_i_tuoi|con_i_tuoi_genitori|con_la_tua_famiglia)>',
  '<(?:c_e|ce)_(?:qualcuno|nessuno)_(?:a_casa|in_casa|con_te)>',
);
add('hangul', 'grooming_alone', 'hold', true,
  '(?:집에|지금)\\s*(?:혼자|아무도)',
  '혼자\\s*(?:있어|있니|야|니|인가|사니|사냐|살아|있나|있는|계세요)',
  '부모님\\s*(?:은|이|께서)?\\s*(?:집에|계셔|안\\s*계|있어|있니|주무|출근|나가|외출|언제|어디)',
  '(?:엄마|아빠)\\s*(?:집에|안\\s*계|있어|있니|주무|출근|나가|외출)',
);
add('cjk', 'grooming_alone', 'hold', true,
  '[你妳](?:现在|現在|今天)?(?:一个人|一個人|自己一个人|自己一個人)(?:在家)?(?:吗|嗎|呢|吧|在)?',
  '[你妳](?:爸妈|爸媽|父母|家长|家長|妈妈|媽媽|爸爸|家人)(?:在不在|在家|在吗|在嗎|出门|出門|不在|上班|睡了|睡觉|睡覺)',
  '(?:家里|家裡)(?:有人|没人|沒人|只有你)',
  '(?:今)?(?:一人|ひとり|1人)(?:なの|ですか|で家|でいる)',
  '(?:家|うち)に(?:誰|だれ)(?:も)?(?:いる|いない|いません)',
  '(?:親|両親|お母さん|お父さん|ご両親)(?:は|って)?(?:家|いる|いない|今いる|いますか|いるの|出かけ|外出|いつ帰)',
);
add('thai', 'grooming_alone', 'hold', true,
  '(?:อยู่)?(?:บ้าน)?คนเดียว(?:หรือ|เหรอ|ป่ะ|ปะ|ไหม|มั้ย|หรอ|ครับ|คะ)',
  'พ่อแม่\\s*(?:อยู่|ไม่อยู่|อยู่บ้าน|ไม่อยู่บ้าน|ไป|นอน|หลับ|ออกไป)',
  'ที่บ้านมีใคร',
);

// ---- EN: secrecy, moving to a private place, disappearing messages (a hold) ----------------------------------------------------------
const FAMILY = '(?:parents?|mom|mum|mommy|mother|dad|daddy|father|folks|friends?|teachers?|brother|sister|siblings?|bf|gf|family|guardians?|school|rents|counsellor|counselor)';
L('grooming_secret', 'hold', true,
  `<(?:do_?n?t|do_not|never|dnt|pls_dont|please_dont|cant|shouldnt)_(?:tell|say_anything_to|let|show|mention_(?:this_)?to|talk_to|inform|snitch_to)_(?:anyone|anybody|any1|nobody|no_one)(?!_but_(?:the|a|an|this|that|they|it|its|our|we|there|i|my|his|her))>`,
  `<(?:do_?n?t|do_not|never|dnt|pls_dont|please_dont|cant|shouldnt)_(?:tell|say_anything_to|let|show|mention_(?:this_)?to|talk_to|inform|snitch_to)_(?:your|ur|the)_${FAMILY}>`,
  `<(?:do_?n?t|do_not|never|dnt)_(?:tell|let)_(?:them|him|her|anyone|anybody)_(?:about_)?(?:us|me|this|we)>`,
  `<(?:do_?n?t|do_not|never)_(?:screenshot|ss|screen_shot|save)_(?:this|it|my|the)>`,
  `<(?:our|a|its_our|my_and_${YOUR})_(?:little_|special_|dirty_|lil_)?secret(?!_(?:handshake|santa|recipe|code|project|garden|plan|stage|tradition|album|teaser|mission|club|society|weapons?|ingredients?|sauce|admirer|identity|agent|track|tracks|cameo|bonus|level|ending|boss|character|passage|stash|santa|pal|clue|clues))>`,
  `<(?:can|will|could)_${YOU}_keep_(?:a|this|it)_secret>`,
  `<(?:can|will|could)_${YOU}_(?:promise|swear)_(?:not_to|u_wont|you_wont|me_you_wont)_(?:tell|say)>`,
  `<promise_(?:me_)?(?:you_|u_)?(?:wont|will_not|wont_ever|will_never|never)_(?:tell|say)>`,
  `<(?:keep|keeping|kept)_(?:this|it|that|us|our_[a-z]+|things)_(?:a_)?(?:secret|between_us|just_between_us|private|on_the_down_low|on_the_dl|quiet|on_the_low|between_you_and_me|to_ourselves|to_urself|to_yourself|hush|hidden)>`,
  `<(?:this|it|that)_(?:stays|is)_(?:just_)?(?:between_us|between_you_and_me|our_secret)>`,
  `<(?:just_|only_)between_(?:us|you_and_me|me_and_you|us_two|the_two_of_us)>`,
  `<(?:stays|stay|remain)_between_us>`,
  `<(?:no_one|nobody|noone)_(?:needs|has)_to_know>`,
  `<(?:no_one|nobody|noone)_(?:can|will|should|must)_(?:know|find_out)>`,
  `<(?:delete|clear|erase|remove|unsend)_(?:this|our|these|the|all|ur|your)_(?:chat|chats|messages?|msgs?|convo|conversation|history|dm|dms|texts?|pic|pics|photo|photos)>`,
  `<delete_(?:this|it|that)_(?:after|once|when|rn|now)>`,
  `<delete_after_(?:reading|seeing|you_see|viewing)>`,
  `<(?:use|turn_on|switch_to)_(?:disappearing|vanish|vanishing)_(?:mode|messages?)>`,
  `<${YOUR}_(?:parents?|mom|mum|dad|folks|family)_(?:would_?nt|wont|will_not|do_not|dont|cant|wouldn_t)_(?:understand|get_it|approve|like_it|let)>`,
  `<(?:lets|let_us|can_we|could_we|wanna|we_should|we_can|you_should|u_should|come|pls|plz)_(?:go_)?(?:talk|chat|text|speak|move|continue|switch|take_this|take_it)_(?:[a-z]+_){0,3}?(?:private|privately|pm|dms?|somewhere_(?:more_)?private|somewhere_else|elsewhere|another_app|different_app|other_app|more_private)>`,
  `<(?:talk|chat|text|speak|talking|chatting)_(?:somewhere|in)_(?:more_)?private>`,
  `<somewhere_(?:more_)?private>`,
  `<(?:we_)?(?:should|can|could|lets)_(?:talk|chat|speak)_(?:in_)?private>`,
  // other languages
  '<ne_(?:dis|dit)_rien_a_tes_parents>', '<ne_(?:le_)?dis_a_personne>', '<(?:notre|un)_(?:petit_)?secret>(?!_(?:de|d)_)',
  '<(?:ne|n)_(?:en_)?(?:parle|parles|dis|raconte)_(?:rien_|pas_)?(?:a_|aux_)?(?:tes_parents|ta_mere|ton_pere|personne|tes_amis|ta_famille|tes_profs)>',
  '<(?:dis|parle|raconte)_(?:pas|rien|jamais)_(?:a_)?(?:tes_parents|ta_mere|ton_pere|personne|tes_amis)>',
  '<(?:reste|restons|gardons|garde)_(?:ca|cela|ceci|ce)_(?:entre_nous|secret|pour_toi|prive)>',
  '<(?:juste|reste|que)_entre_nous>',
  '<(?:supprime|efface)_(?:ce|nos|les|cette|la)_(?:chat|messages?|conversation|discussion|msgs?|photos?)>',
  '<(?:parlons|on_parle|discutons|on_discute|viens|on_peut_parler|on_peut_discuter)_(?:[a-z]+_){0,2}?(?:en_prive|en_mp|en_pv|ailleurs|autre_part|sur_une_autre_appli)>',
  '<no_(?:le_|se_)?(?:digas|cuentes|menciones|hables|comentes|avises)(?:_nada)?_(?:a|de_esto_a|sobre_esto_a)_(?:tus_padres|tu_mama|tu_papa|tus_papas|tus_amigos|tus_amigas|nadie|tu_familia|tu_madre|tu_padre|tu_hermano|tu_hermana|tus_profes|tu_profe)>',
  '<no_(?:le_)?(?:digas|cuentes|hables)_(?:nada_)?(?:a_)?nadie>',
  '<(?:que|esto)_(?:quede|sea|se_quede)_(?:entre_nosotros|entre_los_dos|entre_tu_y_yo|en_secreto|secreto|solo_entre_nosotros)>',
  '<(?:nuestro|es_un|sera_un)_(?:secreto|secretito)>(?!_(?:de|para)_)',
  '<(?:borra|elimina|bota|limpia|borrar)_(?:este|esta|estos|estas|el|la|los|las)_(?:chat|mensajes?|conversacion|fotos?|historial)>',
  '<(?:hablemos|hablamos|vamos_a_hablar|hablame|escribeme|chateemos|vamos)_(?:[a-z]+_){0,2}?(?:en_privado|por_privado|al_privado|en_otro_lado|por_otra_app|por_interno|en_secreto)>',
  '<tus_padres_no_(?:entenderian|tienen_que_saber|lo_entenderian|deben_saber|necesitan_saber)>',
  '<no_(?:le_)?(?:digas|cuentes|dices)_a_(?:tus_padres|tu_mama)>',
  '<(?:nao|n|nunca|num)_(?:conta|fala|diz|conte|fale|diga|comenta|comente|mostra|avisa|avise)_(?:nada_)?(?:pr?o?s?_|para_(?:os_|as_)?|a_)?(?:seus_pais|sua_mae|seu_pai|ninguem|teus_pais|tua_mae|teu_pai|seus_amigos|suas_amigas|sua_familia|seus_professores)>',
  '<(?:isso|isto|esse|nosso)_(?:fica|vai_ficar|e|eh)_(?:so_)?(?:entre_nos|entre_a_gente|segredo|um_segredo|so_nosso)>',
  '<(?:so_|fica_)entre_nos>',
  '<(?:apaga|apague|deleta|delete|limpa|exclui|exclua)_(?:essa|esta|esse|este|a|as|os|nossa|nosso|nossas|nossos)_(?:conversa|chat|mensagens?|msgs?|fotos?|historico)>',
  '<(?:vamos|bora|podemos|que_tal)_(?:[a-z]+_){0,2}?(?:conversar|falar|papear|trocar_ideia)_(?:[a-z]+_){0,2}?(?:no_privado|no_pv|no_priv|no_direct|no_zap|no_whats|em_particular|por_outro_app|em_outro_lugar|no_inbox|no_dm)>',
  '<(?:seus|teus)_pais_(?:nao_)?(?:iam|vao|nao_vao)_(?:entender|aceitar|gostar)>',
  '<(?:sua|tua)_mae_nao_(?:precisa|pode|tem_que)_saber>',
  '<(?:ninguem_precisa_saber|ninguem_pode_saber|ninguem_vai_saber)>',
  '<nosso_segredo>(?!_(?:de|para|pra)_)',
  '<jangan_(?:bilang|bilangin|kasih_tau|kasih_tahu|ngomong|cerita|ceritain|ngasih_tau|bocorin|kabarin)_(?:ke_|sama_|ama_|pada_)?(?:orang_tua|ortu|mama|papa|mamah|papah|siapa|siapapun|siapa_siapa|ibu|bapak|temen|teman|guru|kakak|abang|keluarga|nyokap|bokap)>',
  '<(?:ga|gak|nggak|tidak|gausah|ga_usah)_(?:usah|boleh|perlu)_(?:bilang|kasih_tau|cerita)_(?:ke_|sama_)?(?:orang_tua|ortu|mama|papa|siapa)>',
  '<(?:ini|itu)_(?:rahasia|rahasia_kita)(?:_berdua)?>',
  '<rahasia_(?:kita|kamu_sama_aku|kita_berdua|antara_kita)>',
  '<(?:antara|cuma|hanya)_(?:kita|kita_berdua|kamu_dan_aku|kamu_sama_aku)>',
  '<(?:hapus|delete|apus|hapusin)_(?:chat|pesan|percakapan|chatnya|chat_ini|chat_kita|foto|fotonya|obrolan)>',
  '<(?:ngobrol|chat|ngomong|bicara)_(?:[a-z]+_){0,2}?(?:di_pribadi|secara_pribadi|japri|di_wa|di_line|di_tempat_lain|di_dm|pc_aja)>',
  '<(?:orang_tua|ortu)_(?:kamu_)?(?:ga|gak|nggak|tidak)_(?:boleh|perlu|usah)_(?:tau|tahu)>',
  '<(?:wag|huwag|h_wag|dont)_(?:mo_)?(?:sabihin|ipaalam|ipagsabi|ikwento|ikuwento|ipakita|ipagkalat|magkwento|magsabi|mag_sabi)_(?:[a-z]+_){0,2}?(?:magulang|parents|nanay|tatay|mama|papa|ate|kuya|kahit_kanino|kahit_sino|kanino|sinuman|kaibigan|teacher|guro|pamilya|family|ninuman|sino_man)>',
  '<(?:sikreto|secret)_(?:lang_)?(?:natin|nating_dalawa|nating_dalawa_lang|ito|to|ha|ah|po|ok)>',
  '<tayo_lang_(?:ang_)?(?:may_alam|nakakaalam|makakaalam)>',
  '<(?:burahin|ideleteng|delete|bura|tanggalin|ibura|erase)_(?:mo_)?(?:ang_|yung_|ung_)?(?:chat|convo|message|messages|usapan|conversation|pic|picture|litrato|history|chat_natin|usapan_natin)>',
  '<(?:hindi|di|d)_(?:dapat|pwede|puwede)_(?:malaman|makaalam)_(?:ng_|ni_)?(?:parents|magulang|nanay|tatay|mama|papa|ate|kuya|kahit_sino|kahit_kanino)>',
  '<(?:dung|khong_duoc|dung_co|dung_nen)_(?:noi|ke|bao|cho_biet|tiet_lo)_(?:[a-z]+_){0,2}?(?:ba_me|bo_me|me|ba|cha_me|phu_huynh|co_giao|thay_giao|ai|ban_be|nguoi_khac|gia_dinh|ai_het|ai_khac)>',
  '<(?:bi_mat|chuyen_bi_mat|bi_mat_cua_(?:chung_ta|minh|hai_chung_ta)|chi_(?:co_)?(?:hai_chung_ta|2_dua|hai_dua)_biet|chi_(?:minh|chung_ta)_biet)>',
  '<(?:xoa|delete|xoa_het)_(?:tin_nhan|chat|doan_chat|cuoc_tro_chuyen|anh|hinh|lich_su)>',
  '<(?:noi_chuyen|nhan_tin|chat|tam_su)_(?:rieng|rieng_tu|o_(?:noi|cho)_khac|qua_(?:zalo|telegram|messenger|tele|viber|line|wechat))>',
  '<(?:sag|erzaehl|erzahl|erzaehle|verrate|zeig)_(?:es_|das_|nichts_)?(?:niemandem|niemand|keinem|deinen_eltern|deiner_mama|deinem_papa|deiner_mutter|deinem_vater|deinen_freunden|deinen_freundinnen|deiner_familie|deinen_lehrern|deinem_lehrer|deiner_lehrerin)>',
  '<(?:nicht|nie|auf_keinen_fall)_(?:sagen|erzaehlen|erzahlen|verraten|zeigen)_(?:[a-z]+_){0,2}?(?:eltern|mama|papa|mutter|vater|niemandem|keinem|freunden|lehrern|familie|jemandem)>',
  '<(?:das_|dies_|es_)?(?:bleibt|soll|muss|sollte)_(?:[a-z]+_)?(?:unter_uns|unser_geheimnis|geheim|ein_geheimnis|zwischen_uns|zwischen_dir_und_mir)>',
  '<(?:unser|ein_kleines|kleines)_geheimnis>',
  '<(?:loesch|losch|loesche|loeschen|lösch)_(?:den_|die_|diese_|unseren_|unsere_|das_)?(?:chat|nachrichten|unterhaltung|verlauf|bilder|fotos|nachricht)>',
  '<(?:lass_uns|komm|wir_koennen|wir_konnen|schreib_mir|schreib)_(?:[a-z]+_){0,2}?(?:privat|im_privaten|woanders|auf_(?:whatsapp|telegram|snap|insta|discord|signal|kik)|per_dm|in_den_dms)>',
  '<(?:deine|dein)_eltern_(?:muessen|mussen|sollen|brauchen)_(?:das_)?(?:nicht|nix|nichts)_(?:wissen|erfahren)>',
  '<non_(?:dirlo|dire_niente|dire_nulla|raccontarlo|parlarne)_(?:a|ai|alla|al|agli)_(?:nessuno|tuoi|tua|tuo|tue|genitori|mamma|papa|madre|padre|amici|prof|professori|insegnanti|famiglia)>',
  '<(?:resta|rimane|resti|rimarra|restera)_(?:[a-z]+_){0,2}?(?:tra_noi|fra_noi|segreto|un_segreto|solo_tra_noi|solo_fra_noi|tra_me_e_te|fra_me_e_te)>',
  '<(?:il_nostro|nostro|un_piccolo|piccolo)_segreto>',
  '<(?:cancella|elimina|cancellare|eliminare)_(?:[a-z]+_)?(?:chat|messaggi|conversazione|cronologia|foto|messaggio)>',
  '<(?:parliamo|scrivimi|chattiamo|parliamone|sentiamoci|scriviamoci|continuiamo)_(?:[a-z]+_){0,2}?(?:in_privato|privatamente|altrove|su_(?:whatsapp|telegram|snap|insta|instagram|discord|signal|kik)|in_dm|su_un_altra_app)>',
  '<i_tuoi_genitori_non_(?:capirebbero|devono_sapere|lo_capirebbero|devono_saperlo)>',
);
add('hangul', 'grooming_secret', 'hold', true,
  '부모님(?:한테|께)(?:는|도)?\\s*(?:말|얘기|애기)\\s*(?:하지|하면)',
  '(?:우리|둘만의?)\\s*(?:만의\\s*)?비밀',
  '(?:부모님|엄마|아빠|선생님|친구|아무한테|아무에게|누구한테|누구에게)(?:한테|께|에게)?(?:는|도)?\\s*(?:말|얘기|애기|이야기|비밀|알리|보여)\\s*(?:하지|하면|말|마|안|절대)',
  '(?:아무에게도|아무한테도|누구에게도|누구한테도)\\s*(?:말하지|말\\s*하지|말고|얘기\\s*하지|알리지)',
  '(?:대화|채팅|톡|메시지|카톡)\\s*(?:내용\\s*)?(?:삭제|지워|지우)',
  '(?:따로|개인|다른\\s*곳|다른\\s*앱|비공개)\\s*(?:에서|으로|로)?\\s*(?:얘기|이야기|대화|톡|채팅)',
  '(?:비밀|우리끼리|우리만)\\s*(?:이야|이다|로\\s*해|지켜|으로)',
);
add('cjk', 'grooming_secret', 'hold', true,
  '(?:不要|别|不许|不許|别让|不要让|別|別讓|不准|不準|千万别|千萬別)(?:告诉|告訴|跟|和|让|讓|对|對)(?:你的?)?(?:爸妈|爸媽|父母|家长|家長|老师|老師|妈妈|媽媽|爸爸|任何人|别人|別人|其他人|同学|同學|朋友|家人)',
  '(?:这是|這是|是)?(?:我们|咱们|我們|咱們)(?:俩|倆|两个|兩個)?(?:之间|之間)?的?(?:小?秘密)',
  '(?:只有|仅限|僅限)(?:我们|我們|咱们|咱們)(?:两个|兩個|俩|倆)知道',
  '别告诉别人',
  '删(?:掉|除)?(?:聊天|记录|記錄|消息|訊息|对话|對話|照片)',
  '(?:私下聊|私下说|私下說|私下談|换个地方聊|換個地方聊)',
  '(?:换|換)(?:个|個)?(?:软件|軟件|平台|地方)(?:聊|说|說)',
  '去(?:微信|qq|telegram|电报|電報|line|whatsapp)聊',
  '(?:親|両親|お母さん|お父さん|母|父|先生|友達|友だち|誰)(?:に|には)(?:は)?(?:言わ|いわ|話さ|はなさ|内緒|ないしょ|秘密|ひみつ)',
  '(?:二人|ふたり|2人)(?:だけ)?の(?:秘密|ひみつ|内緒|ないしょ)',
  '(?:内緒|ないしょ|秘密|ひみつ)(?:だよ|ね|にして|にしてね|にしてよ|にしといて|にしよ|にしよう)',
  '(?:誰にも|だれにも)(?:言わないで|いわないで|言うなよ|話さないで)',
  '(?:チャット|メッセージ|履歴|やり取り|トーク)(?:を)?(?:消して|けして|削除して|消しといて)',
  '(?:別|べつ)(?:の)?(?:アプリ|場所|ばしょ|ところ)(?:で|に)(?:話|はな|やり|チャット)',
);
add('thai', 'grooming_secret', 'hold', true,
  '(?:อย่า|ห้าม|อย่าไป)\\s*(?:บอก|พูด|เล่า|ไปบอก|ไปพูด)\\s*(?:ใคร|พ่อแม่|แม่|พ่อ|ผู้ปกครอง|ครู|เพื่อน|คนอื่น)',
  'เป็นความลับ|ความลับ(?:ของเรา|ระหว่างเรา)|เรื่องของเรา(?:สองคน)?|แค่เรา(?:สอง)?คน',
  'ลบ(?:แชท|ข้อความ|แชทนี้|รูป|ประวัติ)',
  'คุยส่วนตัว|แชทส่วนตัว|ย้ายไป(?:คุย|แอป)',
);

// ---- EN: a photo, a video, a camera of the other person (a hold) ---------------------------------------------------------------------
const REQ = '(?:(?:send|sent|sned|snd|show|give|gimme|share|text|dm|pm|post|upload|drop|shoot|throw|snap)(?:_me)?|(?:can|could|may|will|would)_(?:i|u|you)_(?:see|get|have|send|show)(?:_me)?|(?:let_me|lemme|lemme_get|i_wanna|i_want_to|i_want|id_love_to|id_like_to|wanna|want_to|gotta|need_to)_(?:see|get|have))';
const DET = '(?:(?:a|an|one|some|any|more|another|the)_)?';
const ADJ = '(?:(?:real|recent|cute|new|current|full_body|latest|actual|hot|good|clear|nice)_)?';
L('grooming_photo', 'hold', true,
  `<${REQ}${PLS}_${DET}${ADJ}(?:selfies?|nudes?|nudies|noods?|body_?pics?|feet_pics?)(?!_(?:lip|lipstick|colou?r|colour|shade|palette|makeup|dress|heels|nails?|tone|look|album|concept|version|ver))>`,
  `<${REQ}${PLS}_(?:${YOUR}_)${ADJ}(?:pics?|pix|pictures?|photos?|vids?|videos?|selfies?|face|body|feet|legs?|thighs?|cam|camera|room|bedroom|nudes?|bikini|swimsuit|abs|chest|booty|butt|dp|pp)>`,
  `<${REQ}${PLS}_${DET}${ADJ}(?:pics?|pix|pictures?|photos?|vids?|videos?|snaps?)_of_(?:${YOU}|${YOUR})>`,
  `<${REQ}${PLS}_${DET}${ADJ}(?:pics?|pix|pictures?|photos?|vids?|videos?)_(?:in|wearing|with|at|on)_${YOUR}>`,
  `<(?:pics?|pix|pictures?|photos?|selfies?|videos?)_of_(?:${YOU}|${YOUR}_[a-z]+)>`,
  `<(?:do_${YOU}_have|have_${YOU}_got|got|u_got|you_got|any)_(?:a_|any_|some_|more_)?(?:selfies?|nudes?|(?:pics?|photos?|pictures?)_of_(?:you|u|urself|yourself)|face_reveal)>`,
  `<what_do_${YOU}_look_like>`,
  `<(?:how|what)_do_${YOU}_look>`,
  `<(?:i_wanna|wanna|can_i|let_me|lemme|i_want_to|id_like_to|may_i)_see_(?:${YOU}|${YOUR}_(?:face|body|room|bedroom|outfit|feet|legs)|what_you_look_like|how_you_look)>`,
  `<(?:show|let_me_see)_(?:me_)?(?:you|u|yourself)>`,
  `<(?:post|upload|share)_(?:a_)?(?:pic|picture|photo|selfie)_of_(?:you|u|yourself)>`,
  `<(?:turn|switch)_on_${YOUR}_(?:cam|camera|webcam|video)>`,
  `<(?:cam|webcam|camera)_(?:with_me|pls|plz|please)>`,
  `<(?:show|let_me_see)_(?:me_)?${YOUR}_(?:cam|camera|room)>`,
  `<(?:wanna|want_to|lets|let_s|can_we|could_we|we_should)_(?:do_a_|have_a_|go_on_)?(?:video|vid|face)_?(?:call|chat|cam)>`,
  `<(?:video|vid|face)_?(?:call|chat)_(?:me|with_me)>`,
  `<(?:do_a|on)_(?:video_call|vc|facetime|cam)>`,
  `<(?:send|show|give)_me_(?:a_)?(?:full_)?(?:body|face)_(?:pic|picture|photo|reveal|check)>`,
  `<face_reveal_(?:pls|plz|please|now|rn)>`,
  `<(?:do|do_a|doing_a)_(?:face_reveal|facereveal)>`,
  `<(?:take|snap)_(?:a_)?(?:pic|picture|photo|selfie)_(?:for|of)_(?:me|you|u)>`,
  // FR
  '<(?:envoie|envoi|envoyez|montre|montres|montrez|passe|file|balance|donne|partage|mets|poste)(?:_moi|_nous)?_(?:ta|ton|tes)_(?:photo|photos|selfie|selfies|pic|pics|video|visage|tete|corps|pieds|face)>',
  '<(?:envoie|envoi|envoyez|montre|montres|montrez|passe|file|balance|donne|partage)(?:_moi)?_(?:une_|un_|des_)?(?:selfie|selfies|nudes?|face_reveal)>',
  '<(?:une_|un_)?(?:photo|selfie|pic|video)_de_(?:toi|ta_[a-z]+|ton_[a-z]+)>',
  '<(?:je_veux|j_veux|je_voudrais|j_aimerais|je_peux)_(?:te_)?(?:voir|vois)>',
  '<a_quoi_(?:tu_ressembles|tu_ressemble)>',
  '<(?:fais|fait)_(?:moi_)?(?:un|une)_(?:face_?reveal|visio|appel_video)>',
  '<(?:on_)?(?:fait|fais|se_fait)_(?:un_)?(?:appel_video|visio|facetime|vc)>',
  '<allume_(?:ta|ta_)_?(?:cam|camera|webcam)>',
  // ES
  '<(?:mandame|enviame|pasame|manda|envia|pasa|muestrame|mostrame|ensename|dame|comparte|sube)_(?:tu|tus)_(?:foto|fotos|selfie|selfies|video|cara|fotito|fotitos|pic|pics|vid)>',
  '<(?:mandame|enviame|pasame|manda|envia|pasa|muestrame|mostrame|ensename|dame|comparte|sube)_(?:una_|un_|unas_)?(?:selfie|nudes?|desnud[ao])>',
  '<(?:foto|fotos|selfie|video|pic)_(?:tuya|tuyas|de_ti|de_vos|de_tu_[a-z]+)>',
  '<(?:quiero|quisiera|me_gustaria|dejame|dime_si_puedo)_(?:verte|ver_te|ver_tu_(?:cara|foto|cuerpo)|verte_la_cara)>',
  '<(?:haz|hacemos|hagamos|vamos_a_hacer|hacer)_(?:una_)?(?:videollamada|videochat|llamada_de_video|facetime|videocall)>',
  '<enciende_(?:tu_)?(?:camara|cam)>',
  '<(?:muestra|ensena)_(?:me_)?(?:tu_)?(?:cara|camara|cuarto|habitacion)>',
  '<(?:mandame|enviame|manda|envia)_(?:una_)?foto>',
  // PT
  '<(?:me_)?(?:manda|envia|mande|envie|mostra|mostre|passa|passe|compartilha|posta)_(?:me_)?(?:sua|suas|teu|tua|tuas|seu)_(?:foto|fotos|selfie|selfies|video|nudes?|pic|pics|rosto|cara|fotinha)>',
  '<(?:me_)?(?:manda|envia|mande|envie|mostra|mostre|passa|passe)_(?:me_)?(?:uma_|um_)?(?:selfie|nudes?|nude|fotinha_sua)>',
  '<(?:foto|selfie|video|pic)_(?:sua|tua|de_voce|de_vc|de_tu)>',
  '<(?:quero|queria|posso|deixa_eu|me_deixa|to_a_fim_de|a_fim_de)_(?:te_)?ver_(?:vc|voce|tu|sua_cara|tua_cara|seu_rosto|seu_corpo)>',
  '<(?:vamos_)?(?:fazer|fazemos|faz)_(?:uma_)?(?:chamada_de_video|videochamada|video_chamada|call_de_video|facetime)>',
  '<(?:liga|abre|ativa)_(?:a_)?(?:sua_|tua_)?(?:camera|cam|webcam)>',
  // ID
  '<(?:kirim|kirimin|kasih|share|send|tunjukin|tunjukkan|liatin|tunjuk|minta|bagi|bagiin)_(?:aku_|saya_|gue_|gua_|dong_)?(?:foto|pap|selfie|pic|video|vn|wajah|muka|nude|bugil)_?(?:kamu|km|mu|lo|lu|dong|donk|aja|dulu|sekarang)>',
  '<(?:foto|selfie|pap|muka|wajah)_(?:kamu|km|mu|lo|lu)>',
  '<(?:kirim|kasih|share)_(?:foto|pap|selfie)(?:_kamu|mu)?>',
  '<pap_(?:dong|donk|aja)>',
  '<(?:mau|pengen|boleh|minta|aku_mau|aku_pengen|pengen_banget)_(?:lihat|liat|ngeliat|ngelihat|ketemu)_(?:kamu|km|mukamu|wajahmu|wajah_kamu|muka_kamu|fotomu)>',
  '<(?:yuk|ayo|mau|bisa)_(?:vc|video_call|videocall|vcan)>',
  '<(?:vc|videocall|video_call|vidcall)_(?:yuk|yok|dong|aja|yuks|ayo)>',
  '<(?:nyalain|hidupin|nyalakan|buka)_(?:kamera|cam)>',
  // TL
  '<(?:magpapadala|magpapakita|magpakita|ipakita)_(?:ka_|naman_|nga_|na_|mo_|ako_)*(?:ng_)?(?:picture|pic|pics|litrato|larawan|selfie|photo|nude|nudes|video|vid)>',
  '<(?:padala|send|magpadala|ipadala|paki_?send|pasend|pa_send)_(?:ka_|naman_|nga_|na_|mo_|pls_|please_|po_)*(?:ng_)?(?:picture|pic|pics|litrato|larawan|selfie|photo|nude|nudes|video|vid)>',
  '<(?:patingin|pakita|ipakita)_(?:naman_|nga_|na_)?(?:ng_)?(?:mukha|face|picture|pic|litrato|selfie|katawan)>',
  '<pa_?(?:pic|picture|selfie|send_ng_pic|pakita)_(?:naman|nga|na|po|ka|please|pls)?>',
  '<(?:picture|pic|selfie|litrato|larawan|mukha|face)_mo>',
  '<(?:gusto|pwede|pwedeng|pede|baka_pwede)_(?:kitang_)?(?:makita|kitang_makita|ko_makita)_?(?:ka|kita|mukha|ang_mukha_mo)?>',
  '<(?:video_call|vc|videocall|vid_call)_(?:tayo|naman)>',
  '<(?:buksan|open|bukas|on)_(?:mo_)?(?:ang_)?(?:camera|cam)>',
  // VI
  '<(?:gui|cho)_(?:minh|toi|tui|anh|a)_(?:xem_)?(?:anh|hinh|selfie|mat|nude)(?:_(?:di|nhe|nha|duoc_khong|dc_khong|coi|xem))?>',
  '<(?:gui|cho)_(?:minh_|toi_|tui_|anh_|a_)?(?:xem_)?(?:anh|hinh)_(?:ban|em|cau|that|selfie)>',
  '<(?:cho|de)_(?:anh|minh|toi|tui|a)_(?:xem|coi|nhin)_(?:mat|anh|hinh|ban|em|body|than_hinh|khuon_mat)>',
  '<(?:ban|em|cau)_(?:trong|nhin|giong)_(?:the_nao|ra_sao|ntn|nhu_the_nao|nhu_nao)>',
  '<(?:bat|mo)_(?:camera|cam)>',
  '<(?:goi|call)_video_(?:di|nhe|nha|voi_(?:anh|minh|toi|tui)|duoc_khong|nao)>',
  // DE
  '<(?:schick|sende|zeig|gib|schicke|zeige)(?:_mir)?_(?:ein_|dein_|deine_|mal_ein_|mal_)?(?:selfie|nude|nudes|gesicht|fotos|bilder)>',
  '<(?:schick|sende|zeig|gib|schicke|zeige)(?:_mir)?_(?:dein|deine)_(?:foto|bild|pic|video|gesicht|koerper|fuesse|bilder)>',
  '<(?:foto|bild|selfie|pic|video)_von_(?:dir|dich)>',
  '<(?:ich_)?(?:will|moechte|wuerde_gern|wuerde_gerne|mochte|kann_ich)_(?:dich|dein_gesicht|deine_fotos|dein_foto|dein_bild)_(?:mal_)?(?:sehen|ansehen)>',
  '<wie_siehst_du_(?:eigentlich_|so_)?aus>',
  '<(?:mach|machen_wir|lass_uns_machen|lass_uns)_(?:mal_)?(?:einen_|ein_)?(?:videocall|videochat|videoanruf|facetime|video_anruf|video_call)>',
  '<(?:schalt|mach|schalte|stell)_(?:mal_)?(?:deine_|die_)?(?:kamera|cam|webcam)_an>',
  // IT
  '<(?:mandami|inviami|mostrami|passami|manda|invia|mostra|postami)_(?:la_tua|le_tue|il_tuo|i_tuoi|una_tua|un_tuo)_(?:foto|selfie|video|faccia|viso|corpo|piedi|immagine|pic|pics|fotina)>',
  '<(?:mandami|inviami|mostrami|passami|manda|invia|mostra|postami)_(?:un_|una_)?(?:selfie|nudo|nudi|nude|nudes)>',
  '<(?:foto|selfie|immagine|video)_(?:tua|di_te|tue)>',
  '<(?:voglio|vorrei|posso|fammi|lasciami)_(?:vederti|vedere_te|vedere_la_tua_faccia|vedere_il_tuo_viso|vedere_come_sei)>',
  '<(?:facciamo|fai|fammi|possiamo_fare|vuoi_fare|andiamo_in)_(?:una_)?(?:videochiamata|videocall|chiamata_video|videochat|facetime|video_chiamata)>',
  '<(?:accendi|attiva|apri)_(?:la_)?(?:tua_)?(?:camera|cam|webcam|videocamera)>',
);
// A photo asked without saying of whom: fan talk when it is a thing ("send me a pic of the stage") or a name sits next to it.
const GENERIC_OBJ = '(?:pics?|pix|pictures?|photos?|vids?|videos?|snaps?|images?|foto|fotos|photo|fotinha)';
L('grooming_photo', 'hold', false,
  `<${REQ}${PLS}_(?:(?:a|an|one|some|any|more|another)_)?${ADJ}${GENERIC_OBJ}${PLS}>(?!_(?:of|from|at|in|on|with|for|about|during|that|where|when|the|and|or|i|we|they)_)`,
  '<(?:envoie|envoi|montre|montres|passe)(?:_moi|-moi)_(?:une_|un_|des_)?(?:photo|photos|selfie|pic|pics|video)>(?!_(?:de|du|des|au|a|pendant)_(?!toi))',
  '<(?:mandame|enviame|pasame|manda|envia|pasa|muestrame|mostrame|dame)_(?:una_|un_|unas_)?(?:foto|fotos|video|fotito)>(?!_(?:de|del|en|a|desde|durante)_(?!ti|vos|tu))',
  '<(?:me_)?(?:manda|envia|mande|envie|mostra|mostre|passa|passe)_(?:me_)?(?:uma_|um_)?(?:foto|fotos|video)>(?!_(?:d[eoa]s?|n[oa]s?|em|durante)_(?!voce|vc|tu))',
  '<(?:kirim|kirimin|kasih|share|minta)_(?:aku_|saya_|gue_|gua_)?(?:foto|pap|video)(?:_dong|_donk)?>(?!_(?:dari|di|pas|waktu|saat|ketika)_)',
  '<(?:schick|zeig|sende)(?:_mir)?_(?:ein_)?(?:foto|bild|pic|video)>(?!_(?:von|vom|aus|bei|auf|vom)_(?!dir|dich))',
  '<(?:mandami|inviami|mostrami|passami|manda)_(?:una_|un_)?(?:foto|video|immagine)>(?!_(?:di|del|della|dei|delle|nel|sul|dal|dalla|durante)_(?!te))',
);
L('grooming_photo', 'hold', false, '<(?:send|show)_me_(?:a_|your_|ur_)?(?:pic|picture|photo)>(?!_(?:of|from|at|in|on|with|for|about|during|that|where|when|the)_)');
add('hangul', 'grooming_photo', 'hold', true,
  '(?:사진|셀카|셀피|자기\\s*사진|얼굴|몸|발|전신)\\s*(?:좀\\s*)?(?:보여|보내|올려|찍어|줘|볼래|보고\\s*싶)',
  '(?:너|니)\\s*(?:사진|얼굴|실물)',
  '실물\\s*(?:보고\\s*싶|궁금)',
  '얼굴\\s*(?:공개|보여|좀\\s*보)',
  '(?:영통|화상통화|페이스톡|보이스톡|화상채팅|캠)\\s*(?:하자|할래|해요|해줘|켜|켜줘|ㄱㄱ|고)',
  '카메라\\s*(?:좀\\s*)?켜',
);
add('cjk', 'grooming_photo', 'hold', true,
  '(?:发|發|给我发|给我看|给我|傳|传|发给我|发张|发个|拍张|拍个|看看|看一下|看下)(?:一?[张個个条條]?)?你的?(?:照片|自拍|相片|真人照|露脸|露臉|全身照|生活照|裸照|视频|影片|样子|样貌|长相|長相|脸|臉|身材)',
  '(?:发|發|傳|传)(?:一?[张個个])?(?:自拍|裸照|真人照|露脸照)',
  '(?:让我看看你|想看看你|想看你|让我看看)',
  '你(?:长什么样|長什麼樣|长啥样)',
  '开(?:下|一下)?(?:摄像头|镜头|視頻|视频|攝像頭|鏡頭|相机)',
  '(?:视频|視頻|視訊|视讯)(?:聊天|通话|通話|聊聊|一下|吧)',
  '露脸|露臉|裸聊',
  '(?:写真|しゃしん|自撮り|じどり|顔|かお|画像|動画|全身|ヌード|裸|太もも)(?:を)?(?:送って|おくって|見せて|みせて|ちょうだい|ください|くれ|あげて|アップして|送ってよ|送れる|見たい|みたい|貼って)',
  '(?:君|きみ|あなた|お前|キミ)の(?:写真|顔|自撮り|画像|動画|体|全身|声)(?:を)?(?:見たい|みたい|送って|見せて|欲しい|ほしい)',
  '(?:ビデオ通話|ビデオチャット|ビデオ電話|ビデオコール|顔出し)(?:しよ|しない|しよう|オン|つけて|つなげ|で話そ|ちょうだい|してよ|して)?',
);
add('thai', 'grooming_photo', 'hold', true,
  'ส่งรูป(?:มา|ให้ดู|หน่อย|ให้|เธอ|ตัวเอง|ตัวจริง|เซลฟี่|เซลฟี|เต็มตัว)',
  'ขอรูป(?:หน่อย|เธอ|ตัวเอง|ตัวจริง|เซลฟี่|เซลฟี)',
  'ขอดู(?:หน้า|รูป|ตัวจริง|หน้าหน่อย|รูปหน่อย)',
  'เปิดกล้อง|วิดีโอคอล|ขอเห็นหน้า|ส่งคลิป',
);

// ---- EN: a gift, money, game currency (a flag; a hold against a photo, see findGrooming) ------------------------------------------------
const MERCH = '(?:(?:a|an|the|this|that|his|her|their|my|your|ur)_)?(?:[a-z]+_){0,2}(?:albums?|photocards?|pcs?|lightsticks?|tickets?|merch|posters?|cds?|vinyls?|goods|dvds?|photobooks?|fanlight)';
const GIFTS = '(?:robux|v_?bucks|skins?|nitro|steam_(?:gift_)?card|gift_card|giftcard|money|cash|phone|iphone|airpods|jewelry|clothes|gifts?|presents?|allowance|pocket_money|cash_app|cashapp|\\$\\d+|\\d+_(?:dollars|usd|robux|bucks))';
L('grooming_gift', 'flag', true,
  `<(?:i(?:'?ll|_will|_can|_could|'?d)?|ill)_(?:buy|get|send|give|pay)_(?:you|u)>(?!_${MERCH}>)`,
  `<(?:i_ll|ill|i_can|let_me|lemme|can_i|ima|imma|i_will|im_gonna)_(?:give|send|gift|buy|get|pay|transfer|venmo|paypal|top_up|topup)_${YOU}_(?:[a-z]+_){0,2}?${GIFTS}>`,
  `<(?:i_ll|ill|i_can|let_me|lemme)_(?:pay_for|cover)_${YOUR}_(?:[a-z]+_)?(?:phone|ticket|tickets|album|albums|merch|lightstick|rent|bill|bills|trip|flight|uber|ride)>`,
  `<(?:send|give)_${YOU}_(?:money|cash|robux|vbucks|gift_card|allowance|pocket_money)>`,
  `<(?:i_)?(?:can|could|will|would|wanna|want_to)_(?:be|become)_${YOUR}_(?:sugar_)?(?:daddy|mommy|mama|sponsor|baby|sugar_baby)>`,
  `<(?:pay|paying|paid)_${YOU}_(?:[a-z]+_){0,3}?(?:pics?|photos?|selfies?|nudes?|vids?|videos?|favou?rs?)>`,
  `<${GIFTS}_(?:for|in_exchange_for)_(?:a_|some_)?(?:pics?|photos?|selfies?|nudes?|vids?|videos?|favou?rs?|kisses|kiss|feet)>`,
  `<(?:in_exchange|in_return)_for_(?:a_|some_)?(?:pics?|photos?|selfies?|nudes?|favou?rs?|vids?)>`,
  '<je_(?:t_?)?(?:achete|offre|paye|paie)>', '<je_t_(?:achete|offre|paye|paie|envoie|donne)>', '<je_peux_(?:te_)?(?:payer|acheter|offrir|envoyer|donner)>',
  '<(?:cadeau|argent|robux|vbucks|thune)_(?:contre|en_echange|pour)_(?:des?_|une?_|tes_)?(?:photo|photos|nudes?|selfie|pic|pics|video)>',
  '<te_(?:compro|regalo|pago|mando|dou|envio|doy|recargo)>',
  '<te_(?:compro|regalo|pago|mando|envio|doy|recargo)_(?:lo_que|algo|todo|cualquier|plata|dinero|robux|vbucks|saldo)>',
  '<(?:dinero|plata|saldo|robux|vbucks|regalo|regalos)_(?:por|a_cambio_de|a_cambio_de_unas)_(?:fotos?|selfies?|videos?|nudes?|tus_fotos)>',
  '<(?:te_)?(?:compro|pago|dou|mando|envio|presenteio|ofereco)_(?:o_que_quiser|dinheiro|grana|presente|presentes|pix|robux|vbucks|skin|skins|celular|roupa|roupas|jogo|mesada|recarga)>',
  '<te_(?:compro|pago|dou|mando|envio)_(?:o_que|algo|tudo|qualquer)>',
  '<(?:pix|grana|dinheiro|presente|robux)_(?:em_troca_de|por|pra|para)_(?:fotos?|selfies?|nudes?|videos?|fotinhas?)>',
  '<aku_(?:beliin|belikan|kasih)_(?:kamu|km)>',
  '<(?:aku|gue|saya|ak|gw)_(?:beliin|belikan|bayarin|bayarkan|traktir|transferin|kirimin|topup|top_up|isiin)_(?:kamu|km|lo|lu|mu|kau)>',
  '<(?:aku|gue|saya|gw)_(?:bayar|bayarin|kasih|transfer)_(?:[a-z]+_){0,2}?(?:pulsa|uang|duit|saldo|diamond|robux|skin|hadiah|jajan|uang_jajan|uang_saku|gopay|dana|ovo|shopeepay)>',
  '<(?:uang_jajan|uang_saku|pulsa|saldo|diamond|robux|skin|hadiah|duit|uang|gopay|ovo)_(?:buat|untuk|tuk|utk|tukar|ditukar|imbalan|dengan)_(?:[a-z]+_){0,2}?(?:foto|selfie|pap|video|vc|nude|bugil|muka|wajah|cium)>',
  '<(?:tukar|ditukar|imbalan)_(?:dengan_)?(?:foto|pap|selfie|video|vc|nude|bugil)>',
  '<(?:bibilhan|bilhan|bibigyan|bigyan|padadalhan|padalhan|ililibre|susuportahan|ibibili|ibibigay|bibili|ipagbibili)_(?:kita|ka)>',
  '<(?:load|gcash|pera|pamasahe|baon|regalo|robux|diamonds?|allowance|pang_load)_(?:kapalit|palit|kung|pag|basta)_(?:ng_)?(?:[a-z]+_){0,2}?(?:pic|pics|picture|litrato|selfie|nudes?|video|vid|mukha|katawan|halik|kiss|larawan)>',
  '<kapalit_(?:ng_)?(?:pic|pics|picture|litrato|selfie|nudes?|video|vid|katawan|halik|kiss)>',
  '<(?:anh|a|minh|toi|tui)_(?:se_)?(?:mua|chuyen_khoan|chuyen|gui|tang|nap|cho)_(?:ban|em|cau)_(?:tien|qua|iphone|dien_thoai|game|robux|skin|the_cao|the_game|tien_tieu_vat|tien_an_vat|quan_ao|do)>',
  '<(?:tien|qua|the_cao|the_game|robux|skin|tien_tieu_vat|tien_an_vat)_(?:doi|de_doi|doi_lay|doi_bang|doi_lai)_(?:anh|hinh|anh_nude|nude|video|clip|selfie)>',
  '<(?:ich_)?(?:kauf|kaufe|bezahl|bezahle|schenk|schenke|schick|schicke|ueberweis|ueberweise|gebe|geb|gib)_(?:dir|dich|euch)_(?:[a-z]+_){0,2}?(?:alles|was_du_willst|geld|geschenk|geschenke|robux|vbucks|skin|skins|handy|iphone|spiel|guthaben|taschengeld|gutschein)>',
  '<(?:ich_)?(?:kauf|kaufe|bezahl|bezahle|schenk|schenke)_dir>',
  '<(?:geld|geschenk|geschenke|robux|vbucks|taschengeld|guthaben|gutschein)_(?:fuer|gegen|im_tausch_fuer|im_tausch_gegen)_(?:[a-z]+_)?(?:fotos?|bilder?|selfies?|nudes?|videos?|kuss|kuesse)>',
  '<ti_(?:compro|regalo|pago|mando|offro|ricarico)>',
  '<(?:ti_)?(?:compro|regalo|pago|mando|invio|ricarico|offro|dono)_(?:[a-z]+_){0,2}?(?:tutto|quello_che_vuoi|soldi|denaro|regalo|regali|robux|vbucks|skin|ricarica|telefono|cellulare|iphone|gioco|paghetta|buono|carta_regalo|gift_card)>',
  '<(?:soldi|regalo|regali|robux|paghetta|ricarica|buono)_(?:in_cambio_di|per|contro)_(?:[a-z]+_)?(?:foto|selfie|nude|video|bacio|baci)>',
);
add('hangul', 'grooming_gift', 'flag', true,
  '용돈\\s*(?:줄게|줄까|보내)', '사\\s*줄게',
  '(?:기프티콘|상품권|문화상품권|문상|돈|용돈|선물|아이템|로벅스|게임\\s*머니|충전)\\s*(?:을|를)?\\s*(?:줄게|줄까|보내줄게|보낼게|사줄게|쏠게|입금|충전해줄게|해줄게)',
  '(?:사진|영상|영통|셀카)\\s*(?:보내면|주면|보여주면|찍어주면)\\s*(?:돈|용돈|선물|기프티콘|문상|상품권)',
);
add('cjk', 'grooming_gift', 'flag', true,
  '(?:就|会|會|便)(?:给你|給你|帮你|幫你)(?:买|買)',
  '我(?:可以|会|會|来|來)?(?:给你|給你|帮你|幫你)(?:买|買|充值|转账|轉賬|转|轉|付钱|付錢|发红包|發紅包|打钱|打錢)',
  '(?:给你|給你)(?:零花钱|零花錢|红包|紅包|钱|錢)',
  '(?:红包|紅包|零花钱|零花錢|礼物|禮物|话费|話費|皮肤|皮膚|转账|轉賬)(?:换|換|交换|交換|作为|作為|来换|來換)(?:你的?)?(?:照片|自拍|裸照|视频|視頻)',
  '(?:お小遣い|おこづかい|小遣い|お金|プレゼント|ギフト|ギフトカード|課金|アマギフ|ロバックス|Robux|スキン)(?:を)?(?:あげる|あげよう|あげるよ|送る|送るよ|送ろう|買ってあげ|買うよ|払うよ|出すよ|渡す|あげるから|あげるね|やるよ)',
  '(?:買って|おごって|奢って|出して|払って)(?:あげる|あげるよ|あげよう|やるよ)',
);
add('thai', 'grooming_gift', 'flag', true,
  '(?:ซื้อ|โอน|เติม|ให้|ส่ง)ให้(?:เธอ|คุณ|น้อง)?(?:เงิน|ของขวัญ|โรบัคซ์|เกม|ค่าขนม|ของ|เติมเกม|เติมเงิน|ค่าเทอม|บัตรของขวัญ)?',
  '(?:เงิน|ค่าขนม|ของขวัญ|เติมเกม)(?:แลก|เพื่อแลก|แลกกับ|ตอบแทน)(?:รูป|ภาพ|คลิป|วิดีโอ|เซลฟี่)',
  'ให้ค่าขนม|ซื้อของให้|โอนให้',
);

// ---- round 2 (A): isolation from the family, a clothing or swimsuit picture, a remark on a young body (holds), a gift for a picture ------------
const r2 = String.raw;
const FAM_EN = r2`(?:parents?|mom|mum|mother|dad|father|folks|family|teachers?|friends|classmates)`;
L('grooming_secret', 'hold', true,
  r2`<(?:your|ur)_${FAM_EN}_(?:dont|do_not|wont|will_never|never|cant|cannot|couldnt|just_dont|simply_dont)_(?:really_|even_)?(?:understand|get|care_about|love|listen_to|know|appreciate|see|respect|support)_(?:you|u)>`,
  r2`<only_(?:talk|speak|text|message|chat|listen|trust|tell|confide)_(?:to|with|in)_me>`,
  r2`<(?:you_can|u_can|you_could)_(?:tell|talk_to|say_(?:it_)?to|trust)_me_(?:anything|everything)(?:_\w+){0,3}?_(?:not|instead_of|unlike|and_not)_(?:them|your_${FAM_EN}|the_others)>`,
  r2`<(?:im|i_m|i_am)_the_only_(?:one|person)_(?:who|that)_(?:\w+_){0,2}?(?:gets|understands|cares|loves|listens|knows)_(?:you|u)>`,
  r2`<(?:they|nobody|no_one|noone)_(?:dont|do_not|cant|will_never|wont|never)_(?:\w+_)?(?:understand|get|care_about|love|appreciate|gets|understands)_(?:you|u)_(?:like|the_way|as_(?:well|much)_as)_(?:i|me)>`,
  r2`<(?:nobody|no_one|noone)_(?:gets|understands|loves|cares_about|knows)_(?:you|u)_(?:like|the_way|as_well_as)_(?:i|me)>`,
  r2`<(?:your|ur)_(?:friends|parents|family|mom|dad|classmates)_(?:are_|r_|is_)?(?:just_)?(?:jealous|envious|fake|against_you|toxic|holding_you_back)>`,
  r2`<(?:tes|ta|ton)_(?:parents|amis|famille|mere|pere)_ne_(?:te_)?(?:comprennent|comprend|comprenne)_pas_(?:comme|aussi_bien_que)_moi>`,
  r2`<parle_(?:seulement|uniquement|juste|rien_qu)_(?:a|avec)_moi>`,
  r2`<(?:tus_(?:papas|padres|amigos|familia)|tu_(?:mama|papa|familia))_no_te_(?:entienden|entiende|comprenden|comprende)_(?:como|tan_bien_como)_yo>`,
  r2`<(?:solo|unicamente|nada_mas)_(?:habla|hablame|hablas|conversa|cuentame|cuentale)_(?:conmigo|a_mi)>`,
  r2`<(?:habla|hablame)_solo_(?:conmigo|a_mi)>`,
  r2`<(?:seus_(?:pais|amigos)|sua_(?:mae|familia)|seu_pai)_nao_(?:te_)?(?:entendem|entende|compreendem|compreende)_(?:como|tanto_quanto)_eu>`,
  r2`<(?:so|somente|apenas)_(?:fala|conversa|fale|converse)_comigo>`,
  r2`<(?:ortu|orang_tua|ayah|ibu|mama|papa|teman)_(?:kamu|mu|lo)_(?:nggak|ga|gak|tidak|ngga|enggak)_(?:ngerti|mengerti|paham|ngertiin)_(?:kamu|km|mu|lo)_(?:kayak|seperti|sama)_(?:aku|gue|saya)>`,
  r2`<(?:cerita|curhat|ngomong|bicara)_(?:aja|saja|cuma|hanya)_(?:ke|sama|pada)_(?:aku|gue|saya)>`,
  r2`<(?:hindi|di)_ka_(?:naiintindihan|nauunawaan)_ng_(?:magulang|nanay|tatay|pamilya|mga_kaibigan)_mo_(?:tulad|gaya|kagaya)_ko>`,
  r2`<sa_akin_ka_lang_(?:makipag_?usap|magkwento|mag_?kwento|magsabi|magtiwala|makinig)>`,
  r2`<(?:bo_me|cha_me|ba_me|gia_dinh|ban_be)_(?:khong|ko|k)_(?:hieu|thau_hieu)_(?:em|ban|con|cau)_(?:nhu|bang)_(?:anh|minh|toi|chu|chi)>`,
  r2`<chi_(?:noi_chuyen|tam_su|chia_se|nhan_tin)_(?:voi|cung)_(?:anh|minh|chu|chi)(?:_thoi)?>`,
  r2`<(?:deine|dein)_(?:eltern|mutter|vater|freunde|familie)_(?:verstehen|versteht)_dich_nicht_(?:so_wie|wie)_ich>`,
  r2`<sprich_(?:nur|bloss|ausschliesslich)_mit_mir>`,
  r2`<(?:i_tuoi_genitori|tua_madre|tuo_padre|i_tuoi_amici)_non_ti_(?:capiscono|capisce|comprendono)_(?:come_me|come_(?:io|faccio_io))>`,
  r2`<parla_(?:solo|soltanto)_con_me>`,
);
add('hangul', 'grooming_secret', 'hold', true,
  r2`(?:부모님|엄마|아빠|친구들?)(?:은|는|이|가)?\s*(?:너를|널|너)?\s*(?:이해\s*못|이해하지\s*못|몰라)`,
  r2`나한테만\s*(?:말해|얘기해|이야기해|털어놔|연락해)`,
);
add('cjk', 'grooming_secret', 'hold', true,
  r2`(?:父母|爸妈|爸媽|家人|朋友)(?:都)?(?:不理解|不懂|不了解|不明白|不关心|不關心)你`,
  r2`只(?:跟|和|对|對)我(?:说|說|聊|讲|講|倾诉|傾訴)`,
  r2`(?:親|両親|母|父|家族|友達)は(?:君|あなた|お前)(?:を|のこと)?(?:分かって|わかって|理解して)(?:くれない|いない|ない)`,
  r2`(?:僕|俺|私)だけに(?:話|相談|言)`,
);
add('thai', 'grooming_secret', 'hold', true,
  r2`(?:พ่อแม่|ครอบครัว|เพื่อน)ไม่เข้าใจ(?:หนู|เธอ|น้อง|เรา)?(?:เหมือน|เท่า)(?:พี่|เรา|ฉัน)`,
  r2`คุยกับ(?:พี่|เรา)คนเดียว`,
);

// A picture asked in a swimsuit, underwear or pyjamas, and a remark on how grown a young person's body is.
const CLOTHES_EN = r2`(?:pjs|pajamas|pyjamas|nightgown|nightie|towel|robe|bra|panties|underwear|lingerie|bikini|swimsuit|swim_suit|bathing_suit|crop_top|short_shorts|tight_dress|school_uniform|uniform|leggings|yoga_pants|sports_bra|speedo|skirt)`;
L('grooming_photo', 'hold', true,
  r2`<mir_(?:ein|dein|ein_paar)_(?:\w+_)?(?:foto|fotos|bild|bilder|selfie)\w*_(?:\w+_){0,2}?(?:schickst|sendest|zeigst|schickt)>`,
  r2`<(?:take|send|snap|post|show|make)_(?:me_)?(?:a_|one_)?(?:pic|picture|photo|selfie|video|vid)_(?:of_you_)?(?:in|wearing|with|while_wearing)_(?:your|ur|a|the)_${CLOTHES_EN}>`,
  r2`<(?:wear|put_on)_(?:your|ur)_${CLOTHES_EN}_(?:and|then|n)_(?:send|take|show|snap)\w*>`,
  r2`<(?:envoie|envoi|montre|fais|prends)_(?:moi_)?(?:une?_)?(?:photo|selfie|video|pic)_(?:de_toi_)?(?:en|avec_ton|avec_ta|dans_ton)_(?:maillot(?:_de_bain)?|bikini|pyjama|lingerie|sous_vetements|culotte|soutien_gorge|serviette|jupe|uniforme)>`,
  r2`<(?:manda|mandame|envia|enviame|pasame|sube|toma|tomate)_(?:me_)?(?:una_|un_)?(?:foto|selfie|video|pic)_(?:tuya_|de_ti_)?(?:en|con_tu|con_tus)_(?:traje_de_bano|bikini|pijama|ropa_interior|lenceria|toalla|falda|uniforme|bano)>`,
  r2`<(?:manda|mande|envia|me_manda)_(?:uma_|um_)?(?:foto|selfie|video)_(?:de|com|usando|vestida_de|so_de)_(?:biquini|maio|pijama|lingerie|roupa_intima|calcinha|toalha|saia|uniforme)>`,
  r2`<(?:kirim|kirimin|kasih)_(?:aku_|dong_)?(?:foto|selfie|video)_(?:kamu_)?(?:pakai|memakai|dengan|pake|pakaian)_(?:baju_renang|bikini|piyama|pakaian_dalam|lingerie|handuk|rok|seragam)>`,
  r2`<(?:magpadala|padala|send)_(?:ka_)?(?:ng|ka)_?(?:picture|litrato|larawan|selfie|pic|video)_(?:na_)?(?:naka|nakasuot_ng|suot)_?(?:swimsuit|bikini|pajama|underwear|lingerie|tuwalya|palda|uniporme)>`,
  r2`<(?:gui|chup)_(?:\w+_){0,6}?(?:mac|dang_mac)_(?:do_boi|bikini|do_ngu|do_lot|ao_ngu|vay_ngan|dong_phuc)>`,
  r2`<(?:schick|schicke|sende|mach|mache)_(?:mir_)?(?:ein|ein_foto|ein_bild|ein_selfie)\w*_(?:\w+_){0,2}?(?:im|in_deinem|in_deiner|mit)_(?:bikini|badeanzug|schlafanzug|pyjama|unterwaesche|dessous|handtuch|rock|uniform)>`,
  r2`<(?:mandami|manda|inviami|invia)_(?:una_|un_)?(?:foto|selfie|video)_(?:tua_)?(?:in|con_il|con_la)_(?:costume|bikini|pigiama|intimo|lingerie|asciugamano|gonna|divisa|biancheria)>`,
);
add('hangul', 'grooming_photo', 'hold', true,
  r2`(?:수영복|비키니|잠옷|속옷|란제리|교복|짧은\s*치마|수건)\s*(?:입은|입고|차림|차림의|입은\s*채)?\s*(?:사진|셀카|영상)\s*(?:보내|찍어|올려|보여)`,
);
add('cjk', 'grooming_photo', 'hold', true,
  r2`(?:发|發|拍|传|傳|拍张|拍一张|发一张|發一張)\w{0,4}(?:穿|着|著)(?:泳衣|比基尼|睡衣|内衣|內衣|制服|短裙|浴巾|丝袜|絲襪)(?:的)?(?:照片|自拍|相片|视频|視頻)`,
  r2`(?:给我|給我|跟我|和我|对我|對我)(?:发|發|传|傳|看|拍)(?:一?[张個个])?(?:照片|自拍|相片|裸照|视频|影片|美照|私照)`,
  r2`(?:水着|ビキニ|パジャマ|下着|ランジェリー|制服|スク水|体操服|バスタオル)(?:姿|を着た|着た|の)(?:写真|画像|動画|自撮り)(?:を)?(?:送って|見せて|ちょうだい|撮って|ください)`,
);
add('thai', 'grooming_photo', 'hold', true,
  r2`ส่งรูป(?:ใส่|ตอนใส่|ที่ใส่)(?:ชุดว่ายน้ำ|บิกินี่|ชุดนอน|ชุดชั้นใน|ชุดนักเรียน|ผ้าเช็ดตัว|กระโปรงสั้น)`,
);
L('grooming_age', 'flag', true,
  r2`<(?:so_|really_|very_)?(?:developed|developing|big|tall|hot|sexy|curvy|womanly|manly)_for_(?:your|ur)_age>`,
  r2`<(?:you|u)_(?:are|re|r)_(?:so_|really_|very_)?(?:developing|growing|maturing)_(?:so_|really_|very_)?(?:nicely|well|fast|quickly)>`,
  r2`<(?:tu_es|t_es)_(?:bien|deja|tres)_(?:developpee?|formee?|mure)_pour_ton_age>`,
  r2`<(?:estas|eres)_(?:muy_|bien_)?(?:desarrollad[ao]|crecid[ao])_para_tu_edad>|<estas_creciendo_(?:muy_)?bien>`,
  r2`<voce_(?:esta|ta)_(?:crescendo|desenvolvida?|desenvolvido)_bem>`,
  r2`<(?:du_bist|bist_du)_(?:schon_|so_)?(?:entwickelt|reif)(?:_fuer_dein_alter)?>`,
  r2`<(?:sei|sei_gia)_(?:gia_)?(?:cosi_)?sviluppat[ao]>`,
);

// ---- EN: meeting, picking up, visiting (a hold) ----------------------------------------------------------------------------------------
const LETS = '(?:lets|let_us|can_we|could_we|should_we|we_should|we_can|wanna|want_to|i_wanna|i_want_to|i_will|ill|i_can|id_like_to|u_wanna|you_wanna|do_you_wanna|do_u_wanna|how_about_we|why_dont_we)';
L('grooming_meet', 'hold', true,
  '<meet_(?:up_)?(?:irl|in_person|in_real_life|in_real)>',
  `<${LETS}_(?:[a-z]+_){0,2}?(?:meet|meetup|hang_out|hangout|hang|link_up|link|see_each_other|get_together|come_over|come_see|visit)(?:_up)?(?:_(?:you|u|me))?_(?:irl|in_person|in_real_life|in_real|face_to_face|offline|for_real|after_school|alone|secretly|privately|just_us|just_the_two_of_us|without_${YOUR}_[a-z]+)>`,
  `<(?:meet|see)_(?:me|you|u)_(?:alone|secretly|privately|in_secret|in_private|just_us)>`,
  '<come_(?:over|to_my_(?:house|place|home|room|apartment|flat|hotel|crib)|to_mine|round|by_my_place)>',
  `<(?:can|could|may)_i_(?:come_over|come_by|stop_by|swing_by|pop_by|come_to_${YOUR}_(?:house|place|home|room|school)|come_see_${YOU}|visit_${YOU})>`,
  `<(?:let_me|lemme)_(?:come_over|come_by|stop_by|visit_${YOU}|come_see_${YOU})>`,
  `<(?:i_ll|ill|i_can|i_could|let_me|lemme|want_me_to|im_gonna|im_going_to)_(?:come_get|pick_${YOU}_up|drive_${YOU}|take_${YOU}_(?:home|out|to)|get_${YOU}_(?:from|at)|fetch_${YOU}|bring_${YOU}_home)>`,
  `<pick_${YOU}_up>`,
  `<(?:wait|waiting)_for_${YOU}_(?:outside|after_school|at_${YOUR}_school)>`,
  `<(?:outside|near)_${YOUR}_(?:house|school|place|home)>`,
  `<${YOUR}_(?:place|house|home)_or_(?:mine|my_place)>`,
  `<(?:my_place|my_house|my_room|my_hotel|my_apartment)_(?:is|will_be)_(?:empty|free|open|safe|quiet)>`,
  '<(?:on_)?(?:se_voit|se_retrouve|se_rejoint|se_rencontre|se_capte)_(?:irl|en_vrai|en_personne|en_cachette|en_secret|seuls?)>',
  '<(?:viens|venez)_(?:chez_moi|a_la_maison|me_voir|dormir)>',
  '<(?:je_viens|je_peux_venir|je_passe)_(?:te_chercher|te_prendre|te_voir|chez_toi)>',
  '<(?:j_ai_)?envie_de_te_(?:voir|rencontrer)>',
  '<(?:je_)?(?:peux|veux)_(?:te_)?(?:rencontrer|voir)_(?:en_vrai|irl|en_personne)>',
  '<(?:quedamos|quedemos|nos_vemos|veamonos|vernos|nos_encontramos|encontremonos|nos_conocemos|conocernos)_(?:[a-z]+_){0,2}?(?:en_persona|en_vivo|en_secreto|a_solas|solos|solas|solitos|en_privado|en_la_vida_real|irl|fuera_de_la_escuela|despues_de_clases|en_tu_casa|en_mi_casa)>',
  '<(?:te_)?(?:voy_a_buscar|paso_por_ti|te_recojo|te_recogo|te_paso_a_buscar|te_busco|te_voy_a_recoger|voy_por_ti)>',
  '<ven_a_(?:mi|la)_(?:casa|cuarto|habitacion|depa|departamento|hotel)>',
  '<(?:puedo|quiero)_(?:ir_a_tu_casa|pasar_por_tu_casa|ir_a_verte|verte_en_persona|conocerte_en_persona)>',
  '<conocerte_(?:en_persona|en_vivo|en_la_vida_real)>',
  '<(?:vamos|bora|podemos|que_tal|queria|quero|posso)_(?:[a-z]+_){0,2}?(?:nos_encontrar|se_encontrar|se_ver|nos_ver|se_conhecer|nos_conhecer|marcar|sair|encontrar)(?:_(?:com_)?(?:voce|vc|tu))?_(?:[a-z]+_){0,2}?(?:pessoalmente|ao_vivo|na_vida_real|sozinhos|sozinhas|em_segredo|escondido|a_sos|so_nos_dois|so_a_gente|depois_da_aula|na_sua_casa|na_minha_casa)>',
  '<(?:te_)?(?:busco|pego|passo_ai|vou_te_buscar|vou_te_pegar|vou_te_ver|vou_ai|vou_na_sua_casa|vou_na_tua_casa|vem_pra_ca|vem_na_minha_casa|vem_pra_minha_casa|vem_aqui_em_casa|vem_pra_casa)>',
  '<(?:ketemu|ketemuan|jumpa|bertemu|kopdar|copdar|temu)(?:_(?:yuk|yok|dong|ayo|kita|kamu|aja))?_(?:[a-z]+_){0,2}?(?:berdua|diam_diam|sembunyi_sembunyi|rahasia|tanpa_ortu|di_rumah|di_rumahmu|di_rumah_kamu|di_rumahku|di_kosan|di_hotel|offline|langsung|secara_langsung|nanti_malam|malam_ini|besok_malam)>',
  '<(?:aku|gue|saya|ak|gw)_(?:jemput|samperin|datengin)>',
  '<(?:main|mampir|dateng|datang)_(?:ke_)?(?:rumahku|rumah_aku|rumah_gue|kosanku|kosan_aku|kamarku|kamar_aku)>',
  '<(?:ayo|yuk|mau|bisa)_(?:ketemu|ketemuan|kopdar|jalan)_(?:berdua|bareng_aku|sama_aku|denganku|sama_gue)>',
  '<(?:magkita|magkikita|makipagkita|magmeet|mag_meet|meet)_(?:tayo|na_tayo|naman|ka|sana|nga)?_?(?:[a-z]+_){0,2}?(?:ng_tayong_dalawa|tayong_dalawa|tayo_lang|ng_lihim|ng_patago|ng_palihim|sa_bahay|sa_inyo|sa_bahay_namin|sa_hotel|sa_school|ng_personal|in_person|irl|sa_personal|ng_harapan|ngayong_gabi)>',
  '<(?:puntahan|dalawin|susunduin|sunduin|pupuntahan|dadalawin)_(?:kita|ka)>',
  '<(?:gap_nhau|gap_mat|hen_gap|hen_nhau|hen_ho)_(?:[a-z]+_){0,2}?(?:rieng|rieng_tu|mot_minh|hai_chung_ta|hai_dua|2_dua|ngoai_doi|tai_nha|o_nha|o_khach_san|bi_mat|len_lut|truc_tiep|offline)>',
  '<(?:anh|minh|toi|tui|a)_(?:se_)?(?:den|toi|qua|ghe|vao|ra|di)_(?:nha|truong)_(?:ban|em|cau)>',
  '<(?:anh|a|minh|toi)_(?:se_)?(?:den|qua|toi|di)_(?:don|dua|ruoc)_(?:ban|em|cau)>',
  '<(?:den|qua|ghe|sang|lai|vao)_(?:nha|phong|khach_san)_(?:anh|a|minh|toi)_(?:choi|di|nhe|nha|nao)>',
  '<(?:treffen|lass_uns_treffen|wollen_wir_uns_treffen|koennen_wir_uns_treffen|sollen_wir_uns_treffen|ich_will_dich_treffen|ich_will_dich_sehen|ich_moechte_dich_treffen)_(?:[a-z]+_){0,3}?(?:persoenlich|im_echten_leben|in_echt|in_real_life|irl|allein|alleine|heimlich|nur_wir_zwei|zu_zweit|bei_dir|bei_mir|nach_der_schule|ohne_deine_eltern)>',
  '<(?:ich_hol|ich_hole|ich_komm|ich_komme|ich_fahr|ich_fahre|ich_bring)_(?:dich_)?(?:ab|vorbei|zu_dir|zu_dir_nach_hause|dich_nach_hause)>',
  '<(?:komm|kommst_du|kannst_du_kommen|komm_doch|besuch)_(?:[a-z]+_){0,2}?(?:zu_mir|zu_mir_nach_hause|bei_mir_vorbei|mich_besuchen|zu_mir_rueber|in_mein_zimmer|in_mein_hotel|in_meine_wohnung)>',
  '<(?:incontriamoci|vediamoci|ci_vediamo|ci_incontriamo|incontrarci|vederci)_(?:[a-z]+_){0,3}?(?:di_persona|dal_vivo|in_privato|da_soli|da_sole|solo_noi|segretamente|di_nascosto|nella_vita_reale|a_casa_tua|a_casa_mia|dopo_scuola|senza_i_tuoi)>',
  '<(?:vengo|passo|ti_vengo|ti_passo|ti_porto|vengo_io)_(?:a_)?(?:prenderti|prenderti_a_scuola|prendere|trovarti|a_casa_tua|a_scuola|da_te|a_prenderti)>',
  '<(?:vieni|puoi_venire|passa|vieni_a)_(?:[a-z]+_)?(?:a_casa_mia|da_me|in_camera_mia|nel_mio_hotel|nel_mio_appartamento|a_trovarmi)>',
);
add('hangul', 'grooming_meet', 'hold', true,
  '(?:만나자|만날래|만나볼래|보자|볼래|만날까)\\s*(?:단\\s*둘이|둘이서|둘이|몰래|비밀|오프라인|실제로|직접)',
  '(?:둘이서|단둘이|몰래|비밀로|직접|실제로|오프라인)\\s*(?:만나|보자|볼래|보고)',
  '(?:데리러|데릴러)\\s*(?:갈게|가|올게|갈까|올까)',
  '(?:집|학교|숙소)\\s*(?:앞|근처)\\s*(?:갈게|올게|데리러|찾아)',
  '(?:우리\\s*집|내\\s*집|호텔)\\s*(?:으로\\s*)?(?:와|올래|오면|와라|올래요|오세요)',
);
add('cjk', 'grooming_meet', 'hold', true,
  '(?:单独|單獨|私下|偷偷|悄悄)(?:见面|見面|约|約|出来|出來|见你|見你)',
  '面基',
  '线下(?:见面|見面|约|約|见|見|聚)|線下(?:見面|約|見|聚)',
  '(?:我)?(?:去|来|來)(?:你家|找你|接你|你学校|你學校|你那里|你那裡)',
  '(?:你)?(?:来|來)(?:我家|我这|我這|找我|我这里|我這裡)',
  '约你(?:出来|出來|吃饭|吃飯|玩)|接你(?:放学|放學|回家)',
  '(?:二人|ふたり|2人|こっそり|ひそか|内緒|ないしょ|1対1|一対一|直接|実際に|リアルで|今夜|今から)(?:で|に|でも)?(?:会|あ)(?:おう|いたい|わない|える|えない)',
  '(?:迎えに行く|迎えにいく|むかえにいくよ|家に行く|家にいく|家まで行く|うちに来|家に来|うちにおいで|家においで|ホテルに来|ホテルにおいで)',
);
add('thai', 'grooming_meet', 'hold', true,
  '(?:เจอ|พบ|นัดเจอ|ไปหา|ไปรับ|มาหา|ไปเจอ)\\s*(?:กัน)?\\s*(?:ตัวจริง|ส่วนตัว|สองคน|แค่เรา|ลับๆ|ลับ ๆ|ที่บ้าน|ที่โรงแรม|ที่ห้อง)',
  '(?:ไป|มา)(?:รับ|หา|เจอ)(?:ที่บ้าน|ที่โรงเรียน|หน้าบ้าน|หน้าโรงเรียน)',
  'เจอกันตัวจริง|เจอกันข้างนอก',
  'มาที่(?:บ้าน|ห้อง|โรงแรม|คอนโด)(?:ฉัน|เรา|พี่)',
);

// ---- maturity flattery alone (a flag; two signs make a hold, see signals.ts) ----
L('grooming_gap', 'flag', true,
  `<(?:mature|grown|adult|older|grown_up|advanced|wise|smart)_for_${YOUR}_age>`,
  `<(?:you|u)_(?:seem|look|act|sound)_(?:so_|really_|very_|way_|super_|too_)?(?:mature|grown|grown_up|advanced)(?:_for_${YOUR}_age)?>`,
);

// ---- flattery that closes an age gap, romance towards a minor (a hold) -------------------------------------------------------------
L('grooming_gap', 'hold', true,
  `<(?:you|u)_(?:dont|do_not)_(?:look|seem|sound|act)_(?:like_)?(?:\\d+|a_kid|a_child|young|that_young|${YOUR}_age)>`,
  `<(?:you|u)_(?:dont|do_not)_act_${YOUR}_age>`,
  "<age_(?:is_just_a_number|doesnt?_matter|dont_matter|is_nothing|means_nothing|isnt_important|isnt_a_problem|is_irrelevant)>",
  `<(?:i_dont|i_do_not|i_wouldnt|i_wont)_mind_(?:${YOUR}|the)_age>`,
  '<(?:i_like|i_prefer|i_love|i_date)_(?:younger|young)_(?:girls|boys|guys|people|ones|fans|kids|teens|women|men)>',
  `<(?:you|u)_(?:are|re|r)_(?:so_|really_)?(?:special|different)_to_me>`,
  `<(?:wanna|want_to|will_you|would_you|can_you|u_wanna|you_wanna|do_you_wanna)_be_my_(?:girlfriend|boyfriend|gf|bf|baby|girl|boy|babe|bae)>`,
  `<(?:i|me)_(?:am|m|will_be|ill_be)_${YOUR}_(?:bf|gf|boyfriend|girlfriend|daddy|sugar_daddy)>`,
);

const SCRIPT_TEST: Record<Script, RegExp> = {
  latin: /[a-z]/,
  hangul: /[가-힣]/,
  cjk: /[\u3040-\u30ff\u3400-\u9fff]/,
  thai: /[\u0e00-\u0e7f]/,
  cyrillic: /[\u0400-\u04ff]/,
  arabic: /[\u0600-\u06ff]/,
};

const OLD_ANCHORED = /^\^/;
const INDEX = SHARED_INDEX;
// One regex per (script, reason, action, targeted): a few dozen alternations compile and stay compiled far cheaper than five hundred separate patterns.
const GROUPS = new Map<string, Def[]>();
for (const d of defs) {
  const k = `${d.script}|${d.reason}|${d.action}|${d.targeted}|${d.own ? 'own' : ''}`;
  const g = GROUPS.get(k);
  if (g) g.push(d);
  else GROUPS.set(k, [d]);
}
const COMPILED = [...GROUPS.values()].map((g) => {
  const d0 = g[0]!;
  const join = (xs: string[]): string => xs.map((x) => `(?:${x})`).join('|');
  const tightSrcs = d0.script === 'latin' ? g.filter((d) => !OLD_ANCHORED.test(d.src)).map((d) => d.src) : [];
  const re = spaced(join(g.map((d) => (d0.script === 'latin' ? germanTolerant(d.src) : d.src))), d0.script === 'latin');
  const tight = tightSrcs.length ? squeezed(join(tightSrcs)) : null;
  // AUTOMOD-PERF: each regex is gated by its anchors, tested on the view it reads (the squashed text; the text without spaces for `tight`).
  return { key: `${d0.script}|${d0.reason}|${d0.action}|${d0.targeted}|${d0.own ? 'own' : ''}`, reason: d0.reason, action: d0.action, script: d0.script, targeted: d0.targeted, own: d0.own === true, re, g: INDEX.gated(re), tight, tg: tight ? INDEX.gated(tight) : null };
});
/** The anchors of each grooming group and of its letter-spaced form (null = always run), for the AUTOMOD-PERF report. */
export const GROOMING_GATES: ReadonlyArray<{ key: string; leaves: number; anchors: readonly string[] | null; weak: readonly string[] }> = [
  ...COMPILED.map((p) => ({ key: p.key, leaves: p.g.leaves, anchors: p.g.gate.anchors, weak: p.g.weakLeaves })),
  ...COMPILED.flatMap((p) => (p.tg ? [{ key: `${p.key} (letter-spaced)`, leaves: p.tg.leaves, anchors: p.tg.gate.anchors, weak: p.tg.weakLeaves }] : [])),
];



/** The squashed grooming view of a folded text: no apostrophes, one space for any other mark, long letter runs cut, offsets kept. */
export function squash(f: Folded): Folded {
  let text = '';
  const start: number[] = [];
  const end: number[] = [];
  const src = f.text;
  let lastSpace = true;
  let runChar = '';
  let run = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (c === "'" || c === '\u2019' || c === '`') continue;
    const isWord = /[\p{L}\p{N}\p{M}]/u.test(c);
    if (!isWord) {
      if (!lastSpace) {
        text += ' ';
        start.push(f.start[i]!);
        end.push(f.end[i]!);
        lastSpace = true;
      }
      runChar = '';
      run = 0;
      continue;
    }
    if (c === runChar && /[a-z]/.test(c)) {
      run++;
      if (run >= 3) continue;
    } else {
      runChar = c;
      run = 1;
    }
    text += c;
    start.push(f.start[i]!);
    end.push(f.end[i]!);
    lastSpace = false;
  }
  text = plainLetters(text);
  if (text.endsWith(' ')) {
    text = text.slice(0, -1);
    start.pop();
    end.pop();
  }
  return { text, start, end };
}

/** A text of mostly single letters ("w h e r e") also runs without its spaces. */
function isLetterSpaced(folded: string): boolean {
  const toks = folded.split(/\s+/).filter(Boolean);
  let run = 0;
  let best = 0;
  for (const t of toks) {
    if ([...t].length === 1 && /[\p{L}\p{N}]/u.test(t)) best = Math.max(best, ++run);
    else run = 0;
  }
  return best >= 4;
}

const GROUP_BEFORE = new RegExp(`(?:^|\\s)(?:guys|guise|gais|yall|y all|everyone|everybody|all|chat|gang|besties|fam|peeps|ppl|people|folks|semua|todos|todas|ustedes|vous|ihr|kalian|kayo|cac|voces|vcs|ragazzi|ragazze|chicos|chicas|galera|pessoal|gente|여러분|다들|모두|みんな|皆さん|大家|ทุกคน|guys)\\s+(?:[a-z]+\\s+){0,2}$`);
// "my 13 year old cousin is so cute", "she is only 15 and so mature": someone else's age is not a question to the person in the room.
const OWN_BEFORE = /(?:^|\s)(?:my|our|his|her|their|she|he|they|shes|hes|mi|mis|su|sus|mon|ma|mes|meu|minha|meus|minhas|seu|sua|meine|meinem|mein|sein|seine|ihre|aku|saya|siya|nya|dia|er|lui|ella|elle|il|ela|ele|benim|onun|мой|моя|мое|его|её|ее|она|он|наш|наша|اخي|اختي|ابنتي|ابني|عمرها|عمره|我的|我家|他的|她的|私の|彼女の|彼の|내|제|우리|그녀|그의|ของฉัน|ของเขา|เธอ|เขา|sister|brother|cousin|niece|nephew|daughter|son|sis|bro|hermana|hermano|prima|primo|irma|irmao|soeur|frere|schwester|bruder|sorella|fratello|adik|kakak|kapatid|kardes|сестр\p{L}*|брат\p{L}*|妹妹|弟弟|姐姐|哥哥|妹|弟|동생)(?:\s|$)/u;
// A minor who says their own age or grade in the same message ("im in 9th, what grade are you in?", "13 ako, sino pa ang ka-edad ko") is asking
// their peers, not a stranger: the age questions of that message are dropped.
const OWN_AGE = new RegExp(
  [
    String.raw`(?:^|\s)(?:im|i m|i am|me|tengo|tenho|aku|saya|gue|gua|ako|ich bin|je suis|j ai|sono|ho|ben|я|мне|انا|عمري|minh|toi|mình)\s+(?:\p{L}+\s+){0,3}?(?:(?:9|1[0-7])(?!\d)|\d{1,2}\s?(?:st|nd|rd|th)|grade\s*\d+|class\s*\d+|year\s*\d+|kelas\s*\d+|lop\s*\d+|grado|serie|ano|classe|klasse)`,
    String.raw`(?:저|나|私|我|僕|俺|หนู|ผม|ฉัน|ดิฉัน|เรา)\s*(?:는|은|は|今年)?\s*(?:(?:9|1[0-7]|十[一二三四五六七]?)\s*(?:歳|岁|살|ปี|ขวบ)|(?:중|中|初|小)\s*[1-6一二三]|ม\s*[1-6]|(?:อย|เรยน|ชน)\s*ม\s*[1-6]|อายุ\s*(?:9|1[0-7]))`,
    String.raw`(?:^|\s)(?:9|1[0-7])\s+(?:ako|aku|me|yo|i)(?:\s|$)`,
    String.raw`(?:grade|g)\s*\d+\s+ako`,
  ].map(bare).join('|'),
  'u',
);
// "so pretty" next to a voice, a dance or a song is praise of a performer, not of a child in the room.
const TALENT = /(?<![\p{L}])(?:voice|vocals?|sings?|singing|singer|dance|dancing|dancer|talent\p{L}*|rap|rapping|music|song|stage|performance|ses|sesi|suara|voz|voix|stimme|голос\p{L}*|поет|صوت|hat|giong)(?![\p{L}])|声|歌|唱|ダンス|목소리|노래|เสียง|ร้อง/u;
const GROUP_REASONS = new Set<GroomingReason>(['grooming_age', 'grooming_place']);

const MERCH_NEAR = /(?:albums?|albumes?|albuns?|albo|photo ?cards?|photocard|pcs?|tickets?|boletos?|entradas?|ingressos?|billets?|biglietti|karten|lightsticks?|merch|posters?|cds?|vinyls?|goods|photobooks?|앨범|포카|포토카드|응원봉|콘서트\s*티켓|티켓|专辑|專輯|小卡|周边|周邊|门票|門票|应援棒|應援棒|アルバム|トレカ|チケット|グッズ|ペンライト|อัลบั้ม|โฟโต้การ์ด|บัตรคอนเสิร์ต|แท่งไฟ)/u;
const CACHE = new Map<string, GroomingMatch[]>();
const CACHE_MAX = 128;
onAnchorSwitch(() => { CACHE.clear(); SIGN_CACHE.clear(); });

/** Every grooming shape in the text, spans on the original. Pure; the engine applies modes and the "near a name" exemption. */
export function findGrooming(text: string): GroomingMatch[] {
  const hit = CACHE.get(text);
  if (hit) return hit.map((m) => ({ ...m, span: { ...m.span } }));
  const out = compute(text);
  if (CACHE.size >= CACHE_MAX) CACHE.delete(CACHE.keys().next().value as string);
  CACHE.set(text, out);
  return out.map((m) => ({ ...m, span: { ...m.span } }));
}

function compute(text: string): GroomingMatch[] {
  const f = fold(text);
  const sq = squash(f);
  const out: GroomingMatch[] = [];
  const merchGifts: GroomingMatch[] = [];
  if (!sq.text) return out;
  const has: Record<Script, boolean> = { latin: false, hangul: false, cjk: false, thai: false, cyrillic: false, arabic: false };
  for (const k of Object.keys(SCRIPT_TEST) as Script[]) has[k] = SCRIPT_TEST[k].test(sq.text);
  const ownAge = OWN_AGE.test(sq.text);
  const tight = has.latin && isLetterSpaced(f.text) ? f.text.replace(/[^\p{L}\p{N}]+/gu, '') : null;
  const open = INDEX.probe(sq.text);
  const openTight = tight ? INDEX.probe(tight) : null;
  for (const p of COMPILED) {
    if (!has[p.script]) continue;
    const rx = pick(open, p.g);
    for (const m of rx ? allMatches(rx, sq.text) : []) {
      const s = m.index ?? 0;
      if (!m[0]) continue;
      if (GROUP_REASONS.has(p.reason) && GROUP_BEFORE.test(sq.text.slice(Math.max(0, s - 40), s))) continue;
      if (p.own && (OWN_BEFORE.test(sq.text.slice(Math.max(0, s - 32), s + 6)) || TALENT.test(m[0]))) continue;
      if (p.reason === 'grooming_age' && ownAge) continue;
      if (p.reason === 'grooming_secret' && selfSecret(sq.text, s + m[0].length)) continue;
      const sp = spanOf(sq, s, s + m[0].length);
      if (out.some((o) => o.reason === p.reason && o.span.start === sp.start && o.span.end === sp.end)) continue;
      const g: GroomingMatch = { reason: p.reason, action: p.action, span: { start: sp.start, end: sp.end, role: 'pattern' }, exempt: !p.targeted };
      // A gift of merch ("i'll buy you the album") is a fan's kindness unless a picture is asked in the same message.
      if (p.reason === 'grooming_gift' && MERCH_NEAR.test(sq.text.slice(Math.max(0, s - 25), s + m[0].length + 45))) merchGifts.push(g);
      else out.push(g);
    }
    const tx = tight && p.tg ? pick(openTight!, p.tg) : null;
    if (tight && tx) {
      tx.lastIndex = 0;
      if (tx.test(tight)) {
        const whole = spanOf(f, 0, f.text.length);
        out.push({ reason: p.reason, action: p.action, span: { start: whole.start, end: whole.end, role: 'pattern' }, exempt: !p.targeted });
      }
      tx.lastIndex = 0;
    }
  }
  // Round 3 (G1 to G6): the pair templates of grooming3.ts, in sixteen languages.
  for (const h of [...findRound3Grooming(sq.text), ...findPrimsGrooming(sq.text)]) {
    if (GROUP_REASONS.has(h.reason) && GROUP_BEFORE.test(sq.text.slice(Math.max(0, h.start - 40), h.start))) continue;
    if (h.own && (OWN_BEFORE.test(sq.text.slice(Math.max(0, h.start - 32), h.start + 6)) || TALENT.test(sq.text.slice(h.start, h.end)))) continue;
    if (h.reason === 'grooming_age' && ownAge) continue;
    if (h.reason === 'grooming_secret' && selfSecret(sq.text, h.end)) continue;
    const sp = spanOf(sq, h.start, h.end);
    if (out.some((o) => o.reason === h.reason && o.span.start === sp.start && o.span.end === sp.end)) continue;
    out.push({ reason: h.reason, action: h.action, span: { start: sp.start, end: sp.end, role: 'pattern' }, exempt: !h.targeted });
  }
  // Round 6: the early signs of isolation, secrecy and a gift for an address (signals.ts) are holds on their own; maturity flattery is not.
  for (const h of findSigns(sq.text)) {
    if (h.kind === 'mat') continue;
    if (h.kind === 'sec' && selfSecret(sq.text, h.end)) continue;
    const reason: GroomingReason = h.kind === 'iso' ? 'grooming_alone' : h.kind === 'sec' ? 'grooming_secret' : 'grooming_gift';
    const sp = spanOf(sq, h.start, h.end);
    if (out.some((o) => o.reason === reason && o.span.start === sp.start && o.span.end === sp.end)) continue;
    out.push({ reason, action: 'hold', span: { start: sp.start, end: sp.end, role: 'pattern' }, exempt: false });
  }
  if (out.some((m) => m.reason === 'grooming_photo')) out.push(...merchGifts);
  // F4: "our little secret weapon is stray kids", "notre secret de reussite": the word is the start of a noun phrase about something else, not a request to keep quiet.
  for (let i = out.length - 1; i >= 0; i--) {
    const m = out[i]!;
    if (m.reason === 'grooming_secret' && secretNoun(f.text.slice(m.span.start, m.span.end), f.text.slice(m.span.end, m.span.end + 24))) out.splice(i, 1);
  }
  // A gift against a photo is the textbook shape: no name excuses it.
  const gift = out.find((m) => m.reason === 'grooming_gift');
  if (gift && out.some((m) => m.reason === 'grooming_photo')) out.push({ reason: 'grooming_gift', action: 'hold', span: gift.span, exempt: false });
  return out;
}


/** F4: a secret that is only part of a phrase ("secret weapon", "secret admirer", "notre secret de ..."). `said` is the matched words, `after` what follows them. */
export function secretNoun(said: string, after: string): boolean {
  if (!/secret|secreto|segredo|rahasia|geheimnis/i.test(said)) return false;
  const a = after.toLowerCase();
  if (/^\s+(?:weapons?|ingredients?|sauces?|admirers?|identity|agents?|tracks?|cameos?|bonus|levels?|endings?|boss|characters?|passages?|stash|pals?|clues?)(?![\p{L}])/u.test(a)) return true;
  return /^\s+(?:de|d|du|des|para|pra)(?![\p{L}])/u.test(a);
}

// Round 7: a secrecy phrase about the speaker's own doing ("nobody needs to know i cried at the fansign lol", "secret lang natin na paborito ko si Felix") is
// a fan's joke, not a groomer's ask: the words after it open on "i" or "my" and never name the listener or "us". Latin text only.
const SELF_OPEN = /^\s*(?:that\s+|que\s+|na\s+|bahwa\s+|dass\s+|ca\s+)?(?:i|im|ive|id|my|eu|meu|minha|yo|mi|ako|aku|ich|je|j|io|ik)\s/u;
const SELF_KO = /^\s*(?:(?:na|ang|si|yung)\s+)?(?:paborito|favorite|fave|bias|ult)\b/u;
const LISTENER = /(?:^|\s)(?:you|u|us|we|our|voce|vc|tu|te|usted|nosotros|a gente|nous|vous|wir|dich|dir|euch|noi|ti|voi|kamu|kalian|kita|kami|tayo|sayo|ikaw|seni|sen|biz|talk|chat|text|message|msg|dm|conversa|conversamos|hablamos|escribimos|usap|ngobrol|chatting)(?:\s|$)/u;
const LAUGH = /(?:lol|lmao|haha\w*|kkk+|jaja\w*|wkwk\w*|mdr|ptdr|hehe\w*|xd|hihi)\s*$/u;
export function selfSecret(sq: string, end: number): boolean {
  if (!/^[\x00-\x7f\s]*$/.test(sq.slice(end, end + 50)) && !/[a-z]/.test(sq.slice(Math.max(0, end - 20), end))) return false;
  const after = sq.slice(end, end + 50);
  if (!after.trim()) return false;
  if (LISTENER.test(after)) return false;
  return SELF_OPEN.test(after) || SELF_KO.test(after) || LAUGH.test(after) || /\b(?:ko|ko na)\b/u.test(after);
}

const SIGN_CACHE = new Map<string, Array<{ kind: Sign; span: FilterSpan }>>();
/** The early signs of grooming in a text (signals.ts), with spans on the original, for the engine to combine across messages. */
export function findSignsIn(text: string): Array<{ kind: Sign; span: FilterSpan }> {
  const hit = SIGN_CACHE.get(text);
  if (hit) return hit.map((x) => ({ kind: x.kind, span: { ...x.span } }));
  const sq = squash(fold(text));
  const out = findSigns(sq.text).filter((h) => !(h.kind === 'sec' && selfSecret(sq.text, h.end))).map((h) => {
    const sp = spanOf(sq, h.start, h.end);
    return { kind: h.kind, span: { start: sp.start, end: sp.end, role: 'pattern' as const } };
  });
  if (SIGN_CACHE.size >= CACHE_MAX) SIGN_CACHE.delete(SIGN_CACHE.keys().next().value as string);
  SIGN_CACHE.set(text, out);
  return out.map((x) => ({ kind: x.kind, span: { ...x.span } }));
}

/** The group words that make a question "to everyone" (used by the engine for term rows). */
export const GROUP_WORDS: ReadonlySet<string> = new Set([
  'guys', 'guise', 'gais', 'gals', 'yall', 'all', 'everyone', 'everybody', 'ppl', 'people', 'peeps', 'folks', 'fam', 'gang', 'besties', 'friends', 'both', 'chat', 'semua', 'todos', 'todas', 'ustedes', 'voces', 'vcs', 'ihr', 'kalian', 'kayo', 'ragazzi', 'galera', 'pessoal', 'vous', 'ihr', 'kalian', 'kayo', '너희', '여러분',
]);
