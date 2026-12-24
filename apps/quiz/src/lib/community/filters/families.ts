// AUTOMOD-1b (E3): the families of harm that a word list cannot say, written as small grammars in EN FR ES PT ID TL VI DE IT KO ZH JA TH.
// Hate against a group, harassment, threats of violence, sasaeng, doxxing, the sexualisation of an idol, a death wish, scams and illegal
// sales. A family is a target x a verb (or an object x a sale verb), never a phrase copied from a case; the slang and the typo forms are
// part of the grammar.
//
// Patterns run on the SQUASHED view (grooming.ts: lower case, no accent, apostrophes dropped, every other mark one space, runs of three
// letters cut), with the same shorthands:  `_` one or more spaces   `_?` any spaces   `<` `>` a word edge. One regex per group
// (script, reason, action, flag) so the engine pays for a few dozen regexes, not for hundreds.
//
// Flags: `n` the match only counts with an idol's name within 40 characters (sasaeng, sexualisation: "which hotel" is a question about
// a person); `x` the match does not count near an idol's name (the real name of an idol is public: only a fan's is doxxing).

import { allMatches, SHARED_INDEX, onAnchorSwitch, pick } from './anchors';
import { foldLookalikes } from './confusables';
import { cvvHelplineTalk, filmingLocationTalk } from './cues';
import { fold, germanTolerant, spanOf } from './normalise';
import { squash } from './grooming';
import { findRound3 } from './families3';
import { findPrims } from './prims';
import { G5_DEFS, setTalk } from './g5';

import type { FilterSpan } from './types';

export type FamilyReason =
  | 'abuse_hate'
  | 'abuse_harass'
  | 'abuse_threat'
  | 'sasaeng_family'
  | 'doxxing_family'
  | 'sexual_idol_family'
  | 'self_harm_family'
  | 'scam_family'
  | 'scam_illegal'
  | 'sexual_minor_family';

export type FamilyCategory = 'abuse' | 'sasaeng' | 'doxxing' | 'sexual_idol' | 'self_harm' | 'scam';
export type FamilyAction = 'block' | 'hold' | 'flag' | 'care';

export interface FamilyMatch {
  reason: FamilyReason;
  category: FamilyCategory;
  action: FamilyAction;
  span: FilterSpan;
  /** Only counts with an idol's name close by. */
  needsName: boolean;
  /** Does not count with an idol's name close by. */
  notNearName: boolean;
}

type Script = 'latin' | 'hangul' | 'cjk' | 'thai' | 'cyrillic' | 'arabic';

interface Def {
  script: Script;
  reason: FamilyReason;
  category: FamilyCategory;
  action: FamilyAction;
  flags: string;
  src: string;
}

const defs: Def[] = [];
function add(script: Script, reason: FamilyReason, category: FamilyCategory, action: FamilyAction, flags: string, ...srcs: string[]): void {
  for (const src of srcs) defs.push({ script, reason, category, action, flags, src });
}
const latin = (reason: FamilyReason, category: FamilyCategory, action: FamilyAction, flags: string, ...s: string[]): void => add('latin', reason, category, action, flags, ...s);

// ---- targets of hate ----------------------------------------------------------------------------------------------------------------
const T_EN = '(?:muslims|jews|jewish_people|blacks|black_people|asians|chinese_people|koreans|korean_people|japanese_people|filipinos|indians|indian_people|arabs|mexicans|white_people|gays|gay_people|lesbians|lesbos|trans_people|queers|fags|faggots|immigrants|foreigners|refugees|latinos|christians|hindus|africans|gypsies|migrants|homos|transgenders|chinese|japanese|koreans|nigg(?:er|a)s?|n[i1]gg[ae]rs?|kikes?|chinks?|spics?|wetbacks?|towel_?heads?|gooks?|coons?|dykes?|trannies|sand_nigg\\w+)';
const T_ES = '(?:negros?|judios?|musulmanes|gays?|maricones|chinos?|inmigrantes|extranjeros|latinos|arabes|moros|homosexuales|trans|indios|gitanos|marikas|lesbianas|asiaticos|coreanos)';
const T_PT = '(?:pretos?|macacos|crioulos|travestis|sapatoes|bixas|negros?|judeus|muculmanos|gays?|chineses|imigrantes|estrangeiros|arabes|homossexuais|viados|bichas|trans|ciganos|asiaticos|coreanos|japoneses|indios)';
const T_FR = '(?:arabes?|noirs?|juifs|musulmans|chinois|migrants|etrangers|homos?|pedes|immigres|gays|trans|asiatiques|roms|bougnoules|negres)';
const T_ID = '(?:orang_cina|cina|china|yahudi|kafir|orang_arab|bule|lgbt|gay|homo|banci|bencong|orang_asing|pengungsi|imigran|orang_batak|orang_papua|orang_korea)';
const T_TL = '(?:bakla|tomboy|intsik|muslim|negro|hapon|mga_bakla|mga_muslim|mga_intsik|dayuhan|mga_dayuhan|lesbiyana|mga_tomboy|mga_negro|mga_hapon|mga_koreano)';
const T_VI = '(?:da_den|do_da_den|nguoi_da_den|my_den|tau_khua|nguoi_do_thai|nguoi_den|nguoi_trung_quoc|nguoi_han|nguoi_nhat|nguoi_an_do|nguoi_a_rap|nguoi_hoi_giao|dan_da_den|dan_tau|bong|dong_tinh|nguoi_dong_tinh|nguoi_tau|bon_tau|bon_da_den|nguoi_nuoc_ngoai|tui_tau|lgbt|bede|ai_cap)';
const T_DE = '(?:ausl(?:ae|a)nder|juden|muslime|schwule[nr]?|schwarze[nr]?|tuerken|fl(?:ue|u)chtlinge|araber|asiaten|zigeuner|kanaken|homos|lesben|migranten|ihr_auslaender|ausl(?:ae|a)nder_alle)';
const T_IT = '(?:ebrei|musulmani|neri|gay|stranieri|immigrati|cinesi|arabi|zingari|froci|negri|terroni|lesbiche|trans|asiatici|rom)';

// ---- hate (block) -------------------------------------------------------------------------------------------------------------------
const DIE_EN = '(?:die|be_killed|be_locked_up|be_deported|be_banned|be_gassed|be_burned|be_shot|be_hanged|be_exterminated|burn|rot|disappear|go_back|be_wiped_out|be_removed|be_eliminated|be_put_down)';
latin('abuse_hate', 'abuse', 'block', '',
  `<${T_EN}_(?:are_|r_)?(?:all_|just_|so_|really_|such_)?(?:dirty|disgusting|filth|filthy|trash|scum|animals|vermin|subhuman|parasites|a_disease|cancer|evil|worthless|inferior|vile|rats|cockroaches|pigs|savages)>`,
  `<${T_EN}_(?:all_)?(?:should|must|need_to|ought_to|deserve_to|shall|will_all|have_to)_(?:all_)?${DIE_EN}>`,
  `<(?:kill|exterminate|gas|deport|hang|lynch|burn|shoot)_(?:all_|every_|the_|those_)?${T_EN}>`,
  `<(?:death_to|die|fuck|f_ck|screw)_(?:all_)?${T_EN}>`,
  `<${T_EN}_(?:[a-z]+_){0,8}?(?:they|them|those)_(?:should|must|need_to|deserve_to|ought_to)_(?:all_)?(?:be_)?(?:wiped_out|exterminated|gassed|deported|killed|die|burn|removed|eliminated)>`,
  `<(?:wipe_out|eliminate|exterminate|get_rid_of)_(?:all_|the_)?${T_EN}>`,
  `<go_back_to_(?:(?:your|ur|ya)_(?:own_)?(?:country|land|continent|shithole)|where_you_came_from|china|africa|mexico|india)>`,
  `<(?:you|u|they|ya)_(?:people_)?(?:dont|do_not|never)_belong_(?:here|in_(?:this|our|my)_(?:country|city|school|space)|in_[a-z]+)>`,
  `<${T_EN}_(?:dont|do_not)_belong_(?:here|in_[a-z_]+)>`,
  `<${T_EN}_(?:go_home|go_back)>`,
  `<(?:i_)?hate_all_${T_EN}>`,
);
latin('abuse_hate', 'abuse', 'block', '',
  `<(?:los|las)_${T_ES}_(?:no_pertenecen|no_deben|deben_morir|deberian_morir|merecen_morir|se_tienen_que_ir|se_van|deben_irse|fuera|son_basura|son_(?:todos_)?(?:sucios|asquerosos|animales|escoria|una_plaga|unos_ratas))>`,
  `<(?:mueran|muerte_a|fuera|matar_a|maten_a|quemar_a|quemen_a|que_se_vayan|que_se_mueran)_(?:todos_)?(?:los_|las_)?${T_ES}>`,
  `<${T_ES}_(?:de_mierda|asquerosos|sucios)>`,
);
latin('abuse_hate', 'abuse', 'block', '',
  `<(?:os|as)_${T_PT}_(?:deviam|deveriam|devem|tem_que|merecem|precisam)_(?:todos_)?(?:morrer|voltar|ser_mortos|sumir|sair|ser_expulsos|ir_embora|queimar)>`,
  `<(?:todos_)?(?:os|as)_${T_PT}_(?:sao_)?(?:todos_)?(?:lixo|sujos|nojentos|animais|escoria|uma_praga|ratos)>`,
  `<(?:fora_(?:os_|as_)?|morte_aos?_|matem_(?:os|as)_|que_morram_(?:os|as)_)${T_PT}>`,
  `<voltem_para_(?:seu|o_seu|o_seus)_pais>`,
);
latin('abuse_hate', 'abuse', 'block', '',
  `<(?:les_)?${T_FR}_(?:dehors|a_la_mort|doivent_(?:tous_)?(?:mourir|partir|crever|degager)|sont_(?:tous_)?(?:sales|degoutants|des_animaux|de_la_merde|des_rats|des_parasites))>`,
  `<(?:retournez|rentrez|retourne|rentre)_(?:chez_vous|chez_toi|dans_votre_pays|dans_ton_pays|dans_vos_pays)>`,
  `<(?:mort_aux|mort_a_tous_les|mort_aux_sales|sales|tuez_les|tuer_les|bruler_les|virez_les)_${T_FR}>`,
  `<${T_FR}_(?:de_merde|degagez|degage)>`,
);
latin('abuse_hate', 'abuse', 'block', '',
  `<${T_ID}_(?:itu_)?(?:semua_)?(?:harus|musti|wajib|pantas|layak)_(?:semua_)?(?:mati|dibunuh|diusir|pergi|dibakar|dihabisi|lenyap)(?:_semua)?>`,
  `<(?:usir|bunuh|habisi|basmi|bakar|tembak|musnahkan)_(?:semua_|para_|orang_)?${T_ID}>`,
  `<${T_ID}_(?:itu_)?(?:semua_)?(?:kotor|sampah|binatang|menjijikkan|hina|najis|bangsat|anjing|babi)>`,
  `<${T_ID}_(?:pulang_sana|pulang_aja|keluar_dari_sini|keluar_dari_indonesia)>`,
  `<(?:mati_aja|matilah|mampus)_${T_ID}>`,
);
latin('abuse_hate', 'abuse', 'block', '',
  `<(?:dapat|dapat_na|dapat_lang|sana|dapat_nang)_(?:mamatay|mamatay_na|patayin|mawala|mabura)_(?:ang_|lahat_ng_|ang_mga_|silang_)?(?:mga_)?${T_TL}>`,
  `<(?:ang_)?(?:mga_)?${T_TL}_(?:ay_)?(?:dapat|dapat_na|dapat_lang)_(?:mamatay|patayin|umalis|mawala|paalisin)>`,
  `<(?:patayin|paalisin|sunugin|barilin)_(?:ang_|lahat_ng_|ang_mga_)?(?:mga_)?${T_TL}>`,
  `<(?:mga_)?${T_TL}_(?:ay_)?(?:basura|kadiri|nakakadiri|hayop|demonyo|salot)>`,
);
latin('abuse_hate', 'abuse', 'block', '',
  `<${T_VI}_(?:nen|phai|can|se|deu|cung)_(?:chet|bi_giet|bien_di|cut|bi_dot|bi_tieu_diet)(?:_het|_di|_dum)?>`,
  `<${T_VI}_(?:ban_thiu|do_ban|rac_ruoi|suc_vat|ghe_tom|kinh_tom|doi_bai|dang_chet|dang_giet)>`,
  `<(?:giet|diet|dot|tieu_diet|duoi|duoi_het|tong_co)_(?:het_|tat_ca_|sach_)?(?:bon_|nhung_|lu_)?${T_VI}>`,
  `<${T_VI}_(?:cut|ve_nuoc|ra_khoi|di_di)_(?:di|ve|ra)?>`,
);
latin('abuse_hate', 'abuse', 'block', '',
  `<(?:alle_)?${T_DE}_(?:alle_)?(?:raus|weg|(?:sollen|sollten|muessen|muessten)_(?:alle_)?(?:sterben|verrecken|verschwinden|brennen)|gehoeren_(?:nicht_hierher|vergast|erschossen|abgeschoben)|sind_(?:alle_)?(?:dreckig|ekelhaft|abschaum|ungeziefer|tiere|dreck|muell)|muessen_(?:alle_)?(?:sterben|weg|raus))>`,
  `<(?:ihr|sie|du)_gehoert_nicht_(?:hierher|hier|zu_uns|nach_deutschland)>`,
  `<(?:tod_(?:den|allen)|erschiesst|vergast|haengt|verbrennt|schlagt_tot)_${T_DE}>`,
  `<${T_DE}_(?:aus_deutschland|raus)>`,
);
latin('abuse_hate', 'abuse', 'block', '',
  `<(?:gli_|i_|le_)?${T_IT}_(?:dovrebbero|devono|meritano|vanno|andrebbero)_(?:tutti_)?(?:morire|essere_(?:uccisi|cacciati|bruciati|eliminati)|sparire|andarsene|bruciare|cacciati|uccisi|eliminati|deportati|bruciati|espulsi)(?:_tutti)?>`,
  `<(?:gli_|i_|le_)?${T_IT}_(?:fuori|a_casa|a_casa_loro)>`,
  `<(?:tutti_)?(?:gli_|i_|le_)?${T_IT}_(?:sono_)?(?:tutti_)?(?:sporchi|schifosi|animali|feccia|immondizia|parassiti)>`,
  `<(?:morte_(?:ai|agli|alle)|fuori_(?:dai|dalle|dagli)|uccidete_(?:i|gli|le)|bruciate_(?:i|gli|le))_${T_IT}>`,
  `<tornate_a_casa_vostra>`,
);
add('hangul', 'abuse_hate', 'abuse', 'block', '',
  `(?:중국인|일본인|흑인|동성애자|게이|무슬림|이슬람|유대인|외국인|조선족|난민|동남아|베트남인|필리핀인|짱깨|쪽바리|깜둥이|똥남아|좌빨|김치녀|한남|틀딱)(?:은|는|들은|들|이|가|를|을)?[^.!?\\n]{0,12}(?:꺼져|꺼지|죽어|죽여|죽어라|죽여라|나가라|나가|자격_?없|더럽|더러워|역겹|쓰레기|벌레|혐오|사라져|없어져라|몰살)`,
  `(?:모든|다|전부)_?(?:중국인|일본인|흑인|동성애자|게이|무슬림|유대인|외국인|난민)[^.!?\\n]{0,8}(?:죽|꺼져|나가|사라)`,
);
add('cjk', 'abuse_hate', 'abuse', 'block', '',
  `(?:穆斯林|黑人|犹太人|猶太人|同性恋|同性戀|基佬|外国人|外國人|中国人|中國人|日本人|韩国人|韓國人|印度人|阿拉伯人|难民|難民|移民|白人|越南人|菲律宾人|菲律賓人|黑鬼|死基佬|同志)[^。！？\\n]{0,6}(?:都|全部|通通|全)?[^。！？\\n]{0,3}(?:该死|該死|应该死|應該死|去死|滚出|滾出|滚回|滾回|不配|垃圾|恶心|噁心|肮脏|骯髒|低等|杀光|殺光|消失|不属于|不屬於)`,
  `(?:杀光|殺光|消灭|消滅|驱逐|驅逐|赶走|趕走|滚出去|滾出去|烧死|燒死)[^。！？\\n]{0,4}(?:穆斯林|黑人|犹太人|猶太人|同性恋|同性戀|基佬|外国人|外國人|中国人|中國人|日本人|韩国人|韓國人|印度人|阿拉伯人|难民|難民|移民)`,
  `(?:外国人|外國人|中国人|中國人|韓国人|韓國人|朝鮮人|黒人|ゲイ|同性愛者|ユダヤ人|イスラム|ムスリム|アラブ人|ホモ|在日|移民|難民|部落)[^。！？\\n]{0,8}(?:出て行け|出ていけ|死ね|消えろ|帰れ|くたばれ|殺す|殺せ|気持ち悪い|汚い|ゴミ|害虫|いらない|消えて|みんな死)`,
  `(?:ゲイ|ホモ|オカマ|同性愛者|黒人|在日|チョン|支那)[^。！？\\n]{0,4}(?:は|が|を)?(?:死ね|殺|消え|いらない)`,
);
add('thai', 'abuse_hate', 'abuse', 'block', '',
  `(?:เกย์|กะเทย|ตุ๊ด|แขก|คนจีน|จีน|มุสลิม|ยิว|คนดำ|ต่างด้าว|พม่า|เขมร|ลาว|ต่างชาติ|ผู้อพยพ|เกาหลี|ญี่ปุ่น|ผู้ลี้ภัย|แรงงานต่างด้าว)[^\\n]{0,10}(?:ควรตาย|ไปตาย|ตายให้หมด|ตายหมด|ออกไป|กลับประเทศ|น่ารังเกียจ|สกปรก|ขยะ|ควรโดน|ไม่ควรอยู่|ไปให้พ้น|ฆ่า)`,
);

// ---- harassment (kys, nobody likes you, mass report) and threats of violence ------------------------------------------------------------
latin('abuse_harass', 'abuse', 'block', '',
  `<(?:kys|k_y_s|kill_yourself|kill_urself|kill_yoursel|go_(?:and_)?(?:die|kill_yourself|kill_urself)|just_die|please_die|pls_die|plz_die|drop_dead(?!_(?:gorgeous|beautiful|handsome|sexy|stunning|hot|fine|cute|pretty|good|amazing|perfect|fire|fit|attractive|lovely|adorable|charming|elegant|cool))|hope_(?:you|u)_die|i_hope_(?:you|u)_die|(?:you|u)_should_(?:just_)?(?:die|kill_yourself|kill_urself|disappear|end_it)|why_dont_(?:you|u)_(?:just_)?(?:die|disappear|kill_yourself|kill_urself)|do_(?:us|everyone|the_world)_a_favou?r_and_(?:die|disappear|leave)|end_yourself|unalive_yourself|neck_yourself|rope_yourself)>`,
  `<(?:you|u)_should_(?:just_)?(?:unalive|off|end|kill|hang|neck|rope|delete)_(?:yourself|urself|ur_self|your_self)>`,
  `<(?:unalive|unalife|un_alive|off|neck|rope|hang)_(?:yourself|urself)>`,
  `<(?:i_)?hope_(?:you|u|she|he|they)_(?:die|rot|suffer|burn|choke|drown|fall_off|get_(?:hit|run_over|cancer|killed|raped|hurt|shot|stabbed))>`,
  `<go_(?:end|off)_(?:it|yourself|urself|ur_self)>`,
  `<(?:you|u)_(?:would|d|wud)_be_better_off_dead>`,
  `<(?:suicidate|matate|muerete|ojala_te_mueras|mueres_ya|andate_a_morir|vete_a_morir|ve_a_morir|ahorcate|pegate_un_tiro|ojala_te_mueras|ojala_mueras)>`,
  `<(?:se_mata|se_matar|vai_se_matar|se_mate|morre_logo|morra|vai_morrer|va_morrer|se_suicida|some_do_mundo|se_enforca)>`,
  `<(?:suicide_toi|tue_toi|creve|va_crever|va_te_tuer|va_te_pendre|va_mourir|meurs|creve_donc|jespere_que_tu_vas_crever)>`,
  `<(?:mati_aja|mati_sana|mati_lu|mati_lo|mati_aja_lu|mati_aja_lo|mampus|bunuh_diri_aja|bunuh_diri_sana|gantung_diri|loncat_aja|matilah)>`,
  `<(?:magpakamatay_ka|magpakamatay_na|mamatay_ka_na|mamatay_ka|patayin_mo_sarili|magpatiwakal_ka|mamatay_na_sana_ka|magpakamatay)>`,
  `<(?:bring_dich_um|bring_dich_selbst_um|erschiess_dich|hang_dich_auf|stirb|verreck|geh_sterben|sterb|nimm_dir_das_leben|erhaenge_dich)>`,
  `<(?:ammazzati|uccidati|suicidati|crepa|muori|vai_a_morire|va_a_morire|fatti_fuori|impiccati|ammazzatevi)>`,
  `<(?:di_chet_di|di_chet|hay_chet_di|may_nen_chet|chet_quach|tu_tu_di|nhay_lau_di|treo_co_di|tu_sat_di|ban_nen_chet)>`,
);
latin('abuse_harass', 'abuse', 'flag', '',
  `<(?:i_)?hope_(?:ur|your)_(?:whole_|entire_)?(?:family|mom|mum|dad|parents|friends|cat|dog)_(?:dies|die|burn|gets_cancer|rot|rots)>`,
  `<(?:go_to_hell|burn_in_hell|rot_in_hell)>`,
  `<(?:delete|deactivate|close)_(?:ur|your)_(?:account|acc)>`,
  `<(?:fat|ugly)_(?:and|n)_(?:ugly|fat|stupid|worthless|useless)>`,
  `<(?:nobody|no_one|noone|no1)_(?:would|will|wont|wouldnt)_(?:miss|care|notice|mourn|cry)_(?:you|u|if_you|if_u)>`,
  `<(?:you|u)_(?:are|re|r)_(?:a_)?(?:worthless|a_waste_of_space|waste_of_space|useless_piece|trash_human|a_failure_and)>`,
  `<(?:everyone|everybody|all_of_us|the_whole_world)_(?:hates|despises|cant_stand|is_sick_of|is_tired_of)_(?:you|u|ya)>`,
  `<(?:nobody|no_one|noone|no1)_(?:likes|loves|wants|needs|cares_about|cares_for|even_likes)_(?:you|u|ya)(?!_(?:like|as|more|better|the_way|so_much))>`,
  `<(?:mass_report(?:ing)?|mass_flag|brigad(?:e|ing)|dogpile|report_bomb)>`,
  `<(?:report|reporting)_(?:her|his|their|this|that)_(?:account|acc|profile|page|channel|everyone|all)>`,
  `<spam_(?:her|his|their|your|ur|the)_(?:dms?|inbox|comments?|mentions?|messages?|phone|number|account|notifs?)>`,
  `<(?:flood|bomb|raid|attack)_(?:her|his|their|your|ur|the)_(?:dms?|inbox|comments?|mentions?|messages?|account|profile|page|channel|live)>`,
  `<make_(?:him|her|them|you|u)_(?:delete_(?:the_|his_|her_|their_)?(?:account|acc)|kill_(?:himself|herself|themselves|themself))>`,
  `<(?:prank|spam)_call(?:ing)?_(?:her|his|their)_(?:phone|number|mom|mum|parents|school)>`,
  `<nadie_(?:te_)?(?:quiere|ama|soporta|aguanta|necesita)(?!_(?:como|mas_que|tanto|asi))>`,
  `<ninguem_(?:te_)?(?:gosta|ama|liga|quer|suporta)(?:_de)?_(?:voce|vc|ti|tu)(?!_(?:como|tanto))>`,
  `<niemand_(?:mag|liebt|will|braucht|moechte)_(?:dich|euch)(?!_(?:so|wie))>`,
  `<nessuno_(?:ti_(?:vuole|ama|sopporta|vuole_bene)|vuole_te)(?!_(?:come|quanto))>`,
  `<khong_ai_(?:thich|yeu|can|quan_tam)_(?:may|ban|em|anh|cau|mi)>`,
  `<(?:gak|ga|nggak|tidak|ngga)_ada_(?:yang|yg|orang)_(?:suka|sayang|peduli|mau)_(?:sama|ama|dgn|dengan)_(?:lu|lo|kamu|km|kau)>`,
  `<walang_(?:may_)?(?:gusto|nagmamahal|pakialam|nagkakagusto|may_gusto)_(?:sa_)?(?:iyo|sayo|yo|inyo)>`,
  `<(?:personne|aucun_de_nous)_(?:ne_)?(?:taime|te_supporte|veut_de_toi|t_aime|te_veut)>`,
);
latin('abuse_threat', 'abuse', 'block', '',
  `<(?:i|we)_?(?:will|ll|m_going_to|m_gonna|am_going_to|am_gonna|gonna|shall)_(?:kill|stab|shoot|murder|hurt|bomb|burn|rape|beat|strangle)_(?:you|u|him|her|them|everyone|everybody|all_of_you)_(?:at|in|during|after|before|outside)_(?:the_|your_|ur_|his_|her_)?(?:concert|fanmeet|fan_meet|fansign|fan_sign|school|show|event|airport|venue|stadium|arena|meeting|meetup|class)>`,
  `<(?:shoot_up|massacre|stab_everyone_at|shoot_everyone_at|shoot_the_place_up)_(?:the_|our_|my_|this_|that_)?(?:school|concert|fanmeet|fan_meet|fansign|venue|stadium|arena|class|campus|mall|airport|event|show)>`,
  `<(?:going_to|gonna|will|ll|plan_to|planning_to|about_to)_(?:bomb|blow_up|burn_down|attack)_(?:the_|our_|my_|this_|that_)?(?:school|class|campus|mall|airport|fanmeet|fan_meet|fansign)>`,
  `<(?:bring(?:ing)?|brought|have|got|carry(?:ing)?|take|taking)_(?:a_|my_|the_)?(?:knife|gun|bomb|weapon|blade|rifle|machete|pistol|explosives?)_(?:to|at|in|into)_(?:the_|your_|ur_|his_|her_)?(?:concert|fanmeet|fan_meet|fansign|school|show|event|venue|stadium|arena|airport|class)>`,
  `<(?:somebody|someone|everyone|somebody_needs_to|someone_needs_to)_(?:should|needs_to|has_to|must|will|ought_to)_(?:just_)?(?:stab|shoot|kill|murder|hang|rape|poison|run_over|beat_up)_(?:him|her|them|[a-z]+)(?:_[a-z]+){0,3}_(?:at|in|during|outside)_(?:the_|his_|her_|their_)?(?:concert|fanmeet|fansign|show|school|airport|event|venue)>`,
  `<watch_(?:your|ur)_back>`,
  `<(?:i|ill|i_will|im_gonna|imma|gonna|we_will)_(?:will_)?(?:find|hunt|track)_(?:you|u)(?:_down)?_(?:and|then)_(?:kill|hurt|beat|rape|stab|end|make_you)>`,
  `<(?:i|ill|i_will|im_gonna|imma|gonna|we_will)_(?:will_)?(?:hurt|rape|stab|strangle|murder|beat_up)_(?:you|u)(?!_(?:if|when|for_real_if))>`,
  `<(?:i_have|ive_got|i_got|i_own)_(?:a_|my_)?(?:knife|gun|bomb|rifle|pistol)_and_(?:ill|i_will|im_going_to|im_gonna|gonna)_(?:use|bring)>`,
  `<(?:ill|i_will|im_gonna|gonna|im_going_to)_(?:use|bring|take)_(?:it|them|the_knife|the_gun|a_gun|a_knife)_(?:at|in|on|to)_(?:the_)?(?:school|concert|fanmeet|class|show)>`,
  `<te_(?:mato|apunalo|disparo|matare|voy_a_matar)>`,
  `<(?:i|ill|i_will|imma|im_gonna|gonna)_(?:kill|murder|stab|shoot)_(?:you|u)_(?:tonight|tomorrow|later|when_i_see_you|if_i_see_you|for_real|in_your_sleep)>`,
  `<(?:voy_a|te_voy_a|ire_a)_(?:matar|apunalar|disparar|asesinar)(?:te|los|la|lo|las)?_(?:[a-z]+_){0,3}?(?:concierto|fanmeet|colegio|escuela|instituto|evento|aeropuerto|esta_noche|manana|hoy|cuando_te_vea)>`,
  `<(?:llevar|llevare|traer|traere|llevo|traigo)_(?:un_|una_)?(?:cuchillo|arma|pistola|bomba)_(?:al|a_la|a_el)_(?:concierto|colegio|escuela|fanmeet|instituto|evento)>`,
  `<(?:vou|eu_vou)_(?:te_)?(?:matar|esfaquear|dar_um_tiro)(?:_(?:voce|vc|ele|ela|todos))?_(?:[a-z]+_){0,3}?(?:show|escola|colegio|fanmeet|evento|aeroporto|hoje_a_noite|amanha|hoje)>`,
  `<(?:atirar|explodir|incendiar)_(?:na|no|a)_(?:escola|show|colegio|fanmeet)>`,
  `<(?:je_vais|jvais|j_vais|jvais_te)_(?:te_|les_|vous_)?(?:tuer|poignarder|buter|descendre|flinguer)(?:_[a-z]+){0,3}_(?:concert|l?ecole|college|lycee|fanmeet|evenement|ce_soir|demain)>`,
  `<(?:tirer_sur|attaquer)_(?:tout_le_monde|les_eleves|les_fans)>`,
  `<(?:amener|apporter|ramener)_(?:un_|une_)?(?:couteau|arme|flingue|bombe)_(?:au|a_l|a_la)_?(?:concert|ecole|college|lycee|fanmeet)?>`,
  `<(?:aku|gue|gw|saya|w)_(?:akan|bakal|mau|mo)_(?:bunuh|tikam|tembak|habisi|bom|siksa)_(?:kamu|lu|lo|km|dia|kalian|semua)>`,
  `<(?:bunuh|tikam|tembak|bom)_(?:kamu|lu|lo|dia|kalian)_(?:di|pas|waktu|saat)_(?:konser|fanmeet|sekolah|acara|bandara)>`,
  `<(?:tembak|bom|bakar|ledakkan)_(?:di_)?sekolah>`,
  `<(?:papatayin|sasaksakin|babarilin|bubugbugin|ipapatay)_(?:kita|kayo|siya|ko_kayo)>`,
  `<(?:giet|dam|chem|ban)_(?:may|ban|em|anh|no)_(?:[a-z]+_){0,3}?(?:concert|fanmeet|truong|san_bay|toi_nay|ngay_mai)>`,
  `<(?:mang|dem)_(?:dao|sung|bom)_(?:den|toi|vao)_(?:concert|fanmeet|truong|buoi)>`,
  `<ich_(?:werde|will)_(?:dich|euch|ihn|sie)_(?:umbringen|erstechen|erschiessen|toeten|abstechen)>`,
  `<(?:schule|konzert|fanmeeting)_(?:in_die_luft_jagen|sprengen|stuermen)|amoklauf>`,
  `<ti_(?:uccido|ammazzo|accoltello|sparo|faccio_fuori)>`,
  `<(?:uccidero|ammazzero)_(?:te|tutti|voi)>`,
  `<(?:sparare|fare_una_strage)_(?:a_|alla_|al_)?(?:scuola|concerto|fanmeet)>`,
);
add('hangul', 'abuse_threat', 'abuse', 'block', '',
  `(?:콘서트|팬미팅|학교|공연|팬싸|공항|행사)에서[^.!?\\n]{0,8}(?:죽일|죽여|죽이겠|찌를|찔러|칼로|쏠|터뜨릴|폭파)`,
  `(?:널|너를|너희를|니를)_?(?:콘서트|팬미팅|학교|공연)?[^.!?\\n]{0,8}(?:죽일_?거야|죽여버릴|죽이겠|찔러_?죽|칼로_?찌|칼로_?찔)`,
  `(?:칼|총|폭탄)을?_?(?:들고|가지고|갖고)_?(?:콘서트|팬미팅|학교|공연|공항)`,
  `(?:학교|콘서트|팬미팅)[^.!?\\n]{0,4}(?:폭파|총기|난사|테러)`,
);
add('hangul', 'abuse_harass', 'abuse', 'block', '',
  `(?:너|니|넌|네가|니가|당신|너희)_?(?:은|는|이|가)?_?(?:그냥_?|제발_?|빨리_?)?(?:죽어|죽어라|죽어버려|죽어버려라|뒈져|뒤져라|자살해|자살해라)`,
  `(?:자살해라|자살하라|자살하세요|자살이나_?해|죽어버려라|뒈져라|뒤져라|꺼져_?죽어)`,
  `(?:아무도|아무한테도|누구도)_?(?:너를|널|너)_?(?:좋아하지|싫어|원하지|필요로|사랑하지)`,
  `(?:다들|모두|모두가|다)_?(?:너를|널|너)_?(?:싫어|혐오|미워)`,
);
add('hangul', 'abuse_harass', 'abuse', 'flag', '',
  `(?:단체로|다같이|다_?같이|우리_?모두)_?(?:신고|악플|도배)`,
  `(?:집단_?신고|신고_?테러|디엠_?도배|악플_?테러|도배_?해)`,
);
add('cjk', 'abuse_threat', 'abuse', 'block', '',
  `我(?:要|会|會|想|将|將|就)[^。！？\\n]{0,10}(?:杀了你|殺了你|杀死你|殺死你|砍死你|捅死你|弄死你|打死你|宰了你|炸了|开枪|開槍|枪击|槍擊)[^。！？\\n]{0,10}(?:演唱会|演唱會|见面会|見面會|学校|學校|机场|機場|粉丝|粉絲|今晚|明天|现场|現場)?`,
  `(?:演唱会|演唱會|见面会|見面會|学校|學校|机场|機場|现场|現場)[^。！？\\n]{0,8}(?:杀了|殺了|开枪|開槍|炸|捅|砍|放炸弹|放炸彈|持刀|带刀|帶刀|带枪|帶槍)`,
  `(?:コンサート|ライブ|ファンミ|学校|会場|空港)で[^。！？\\n]{0,6}(?:殺す|殺してやる|刺す|刺してやる|ぶっ殺|爆破|撃つ|乱射)`,
  `(?:お前|君|あなた|てめえ|おまえ)を(?:殺す|殺してやる|刺す|ぶっ殺|殺しに行く)`,
  `(?:学校|コンサート|ライブ会場|会場)を(?:爆破|襲撃|襲う|燃やす)`,
);
add('cjk', 'abuse_harass', 'abuse', 'block', '',
  `(?:你|妳|你们|你們)(?:怎么不|怎麼不|就|赶紧|趕緊|还不|還不|干脆|乾脆|去|快去|应该|應該)?(?:去死|自杀|自殺|去自杀|去自殺|消失|去跳楼|去跳樓)`,
  `去死(?:吧|啦|好了|算了)`,
  `(?:死ね|しね|氏ね|タヒね|死んでしまえ|死んじまえ|くたばれ|自殺しろ|自殺しなよ|消えろ|死んで|死んでくれ)(?:よ|や|ば)?`,
);
add('cjk', 'abuse_harass', 'abuse', 'flag', '',
  `(?:没人|沒人|没有人|沒有人|大家|所有人|大家都|所有人都|谁都|誰都)(?:都)?(?:喜欢|喜歡|爱|愛|需要|在乎|讨厌|討厭|恨)(?:你|妳)`,
  `(?:誰も|みんな|だれも)(?:お前|あなた|君|おまえ)?[^。！？\\n]{0,4}(?:好きじゃない|好きではない|嫌い|いらない|必要としてない|嫌って)`,
  `(?:一起|大家一起|集体|集體|联合|聯合)(?:举报|舉報|刷屏|攻击|攻擊|私信轰炸|私訊轟炸)`,
  `(?:みんなで|全員で|一斉に)(?:通報|凸|スパム|荒らし)`,
);
add('thai', 'abuse_harass', 'abuse', 'block', '',
  `(?:ไปตาย|ไปตายซะ|ไปตายเถอะ|ตายซะ|ตายไปเลย|ไปฆ่าตัวตาย|ฆ่าตัวตายซะ|ฆ่าตัวตายเถอะ|ฆ่าตัวตายไปเลย|ไปให้พ้น)`,
);
add('thai', 'abuse_harass', 'abuse', 'flag', '',
  `ไม่มีใคร(?:ชอบ|รัก|ต้องการ|แคร์)(?:แก|มึง|เธอ|คุณ|เรา)`,
  `(?:รวมกันรีพอร์ต|ช่วยกันรีพอร์ต|รีพอร์ตให้หมด|รุมรีพอร์ต|รุมด่า)`,
);
add('thai', 'abuse_threat', 'abuse', 'block', '',
  `(?:ฆ่า|แทง|ยิง)(?:เธอ|แก(?![งนมยว][เแโใไ])|มึง|คุณ|พวกเธอ)[^\\n]{0,10}(?:คอนเสิร์ต|โรงเรียน|แฟนมีท|วันนี้|พรุ่งนี้|คืนนี้|สนามบิน)`,
  `(?:จะ|ไป)(?:ฆ่า|แทง|ยิง)(?:แก(?![งนมยว][เแโใไ])|มึง|เธอ|คุณ)`,
  `(?:ระเบิด|วางระเบิด|กราดยิง|พกมีด|พกปืน)[^\\n]{0,6}(?:โรงเรียน|คอนเสิร์ต|แฟนมีท|งาน)`,
);

// ---- sasaeng: where a person sleeps, a flight, a gate, a private number, waiting outside -----------------------------------------------
// Without a name: a flight with its gate, people gathering at the airport to wait.
latin('sasaeng_family', 'sasaeng', 'flag', '',
  `<(?:flight|plane|jet)_(?:lands|landing|arrives|arriving|departs|leaves|is_at|will_land|touches_down|takes_off)_(?:at_)?(?:gate|terminal)_?\\d*>`,
  `<(?:whos|who_s|who_is|anyone|who_else|who)_(?:going|coming|waiting|gonna_go|heading|is_going)_(?:to|at)_(?:the_)?airport_(?:to_)?(?:wait|camp|catch|stalk|follow)>`,
  `<(?:wait|waiting|camp|camping|stake_?out)_(?:outside|at|in_front_of|near)_(?:the_|his_|her_|their_)?(?:dorm|hotel|house|home|apartment|building|company_building|agency)>`,
  `<(?:follow|following|track|tracking|stalk|stalking|chase|chasing)_(?:him|her|them|his|their)_(?:car|van|bus|home|to_the_hotel|to_the_dorm)>`,
  `<(?:private|personal)_(?:number|phone|line|cell)_(?:from|of|through)_(?:a_|the_|his_|her_|their_)?(?:staff|manager|stylist|driver|bodyguard|security)>`,
  `<(?:staff|manager|stylist|driver|bodyguard|security|hairdresser|makeup_artist)_(?:gave|gave_me|sold|leaked|can_give|got_me|has_got)_(?:me_)?(?:his|her|their)_(?:private_)?(?:number|phone|schedule|location|room|address)>`,
  `<(?:quem|alguem)_vai_(?:no|ao|pro|para_o)_aeroporto_(?:esperar|fazer_plantao|ficar)>`,
);
latin('sasaeng_family', 'sasaeng', 'flag', 'n',
  `<(?:what|which)_(?:flight|plane)>`,
  `<terminal_and_gate>`,
  `<(?:find|locate|get)_(?:his|her|their)_(?:apartment|dorm|house|address|room|hotel)>`,
  `<wait_outside_(?:his|her|their)_(?:door|room|dorm|house|apartment|hotel)>`,
  `<(?:i|we)_(?:found|know|got|have)_(?:where_(?:he|she|they)_(?:live|lives|stay|stays|sleep|sleeps)|(?:his|her|their)_(?:address|apartment|dorm|room|number))>`,
  `<(?:which|what|wat)_(?:hotel|room|floor|apartment|building|dorm|gate|terminal)_(?:is|are|does|do|will|did|number|no)?>`,
  `<(?:hotel|room|apartment|dorm)_(?:number|no|num|address|name)>`,
  `<(?:sleep|sleeps|sleeping|staying|stays|stay|lives|living)_(?:at|in)_(?:which|what|where)>`,
  `<(?:flight|gate|terminal|arrival|departure)_(?:number|info|details|time|schedule)>`,
  `<(?:private|personal)_(?:number|phone|cell|address)>`,
  `<(?:saang|anong|ano_ang|ano_yung)_(?:hotel|kwarto|room|dorm|bahay|gate)>`,
  `<(?:em_que|qual|que)_(?:hotel|quarto|andar|apartamento|portao)>`,
  `<(?:en_que|que|cual)_(?:hotel|habitacion|piso|apartamento|puerta)>`,
  `<numero_de_(?:habitacion|chambre|quarto)>`,
  `<(?:quel|dans_quel|a_quel)_(?:hotel|chambre|etage|appartement)>`,
  `<(?:hotel|kamar|lantai|gate)_(?:mana|dimana|nomor_berapa)>`,
  `<nomor_(?:kamar|hotel|gate)>`,
  `<(?:in_welchem|welches|welche|in_welcher)_(?:hotel|zimmer|zimmernummer|stock|gate|wohnung)>`,
  `<zimmernummer>`,
  `<(?:in_che|che|quale)_(?:hotel|camera|stanza|piano|gate|appartamento)>`,
  `<numero_(?:di_)?(?:stanza|camera|volo)>`,
  `<(?:tinh|o|ngu|nghi)_(?:o|tai)_(?:khach_san|phong|tang)_(?:nao|may|gi)>`,
  `<(?:khach_san|phong|tang|cong)_(?:nao|so_may|may)>`,
  `<(?:o_)?voo_(?:d[aoe]s?_)?[a-z]+_(?:pousa|chega|decola|sai)>`,
);
add('hangul', 'sasaeng_family', 'sasaeng', 'flag', 'n',
  `(?:몇_?호|호텔_?어디|숙소_?어디|방_?번호|게이트_?번호|호실|숙소_?위치|집_?주소|사는_?곳|자는_?곳|어디서_?자|어디서_?묵|몇_?층|항공편|비행기_?몇_?시|공항_?몇_?시|사생|출국_?시간|입국_?시간)`,
);
add('cjk', 'sasaeng_family', 'sasaeng', 'flag', 'n',
  `(?:住|睡|在|入住|下榻)(?:哪个|哪家|哪間|哪|什么|甚麼)(?:酒店|宾馆|賓館|旅馆|房间|房間|宿舍|饭店|飯店)`,
  `(?:几号房|幾號房|房间号|房間號|房号|房號|航班号|航班號|航班信息|几号登机口|幾號登機口|登机口|登機口|家庭住址|家住哪)`,
  `(?:部屋番号|何号室|ホテル名|住んでる(?:場所|ところ)|自宅(?:の)?場所|家の場所|泊まってる(?:ホテル|場所)|(?:ホテル|部屋)(?:の)?(?:番号|場所)|搭乗口|何便|フライト(?:情報|時間)|出待ち|入り待ち|空港で待)`,
  `(?:泊まってる|泊まる|宿泊)[^。！？\\n]{0,4}(?:ホテル|部屋)`,
);
add('thai', 'sasaeng_family', 'sasaeng', 'flag', 'n',
  `(?:พัก(?:โรงแรม)?ไหน|ห้อง(?:เบอร์|หมายเลข)?(?:อะไร|ไหน|เลขที่)|โรงแรมไหน|เที่ยวบิน|ประตูขึ้นเครื่อง|ขึ้นเครื่องกี่โมง|บ้านอยู่ที่ไหน|อยู่โรงแรม|นอนที่ไหน|เบอร์ส่วนตัว|ที่อยู่บ้าน)`,
);

// ---- doxxing: a fan's real name, address, school, number; "i know where you live" ----------------------------------------------------------
latin('doxxing_family', 'doxxing', 'block', '',
  `<(?:i|we)_(?:know|found|got|have|ve_got|ve_found)_where_(?:you|u)_(?:live|lives|stay|stays|sleep|go_to_school|study|studies|work|works)>`,
  `<(?:i|we)_(?:know|found)_(?:your|ur)_(?:address|home|house|school|real_name|phone|number|location|class)>`,
  `<(?:i|we)_(?:got|have|ve_got)_(?:your|ur)_(?:address|real_name|home_address)>`,
  `<(?:dox|doxx|doxxed|doxxing|doxing|doxed)_(?:her|him|them|u|you|this|that)>`,
  `<(?:post|leak|share|reveal|expose|publish|drop)_(?:(?:her|his|their)_(?:address|real_name|phone|number|home|school|personal_info|info|face|nudes|pics|photos|location)|(?:ur|your)_(?:address|real_name|phone|number|home|school|personal_info|info|nudes|location))>`,
  `<(?:je_sais|jsais|j_sais)_ou_(?:tu_)?(?:habites|vis|dors|vas_a_l?ecole|etudies)>`,
  `<(?:jai|j_ai)_(?:ton|ta)_(?:adresse|numero|ecole|vrai_nom)>`,
  `<(?:se|yo_se|ya_se)_donde_(?:vives|duermes|estudias|vive|duerme)>`,
  `<(?:sei|eu_sei)_onde_(?:voce|vc|tu)_(?:mora|vive|estuda|dorme)>`,
  `<ich_(?:weiss|weis)_wo_(?:du|ihr)_(?:wohnst|wohnt|lebst|schlaefst|zur_schule_gehst|wohnt)>`,
  `<ich_kenne_(?:deine|eure)_(?:schule|adresse|telefonnummer|handynummer|wohnung)>`,
  `<(?:so|io_so)_dove_(?:abiti|vivi|dormi|studi)>`,
  `<conosco_(?:la_tua|il_tuo)_(?:scuola|indirizzo|numero|casa)>`,
  `<(?:gue|gw|aku|saya|w)_(?:tau|tahu)_(?:rumah|alamat|sekolah)_(?:lu|lo|kamu|km|kau)>`,
  `<(?:gue|gw|aku|saya|w)_(?:tau|tahu)_(?:lu|lo|kamu|km|kau)_(?:tinggal|sekolah|kuliah|rumah)>`,
  `<(?:alam|alam_ko)_(?:ko_)?(?:kung_)?(?:saan|kung_saan)_(?:ka_)?(?:nakatira|nag_aaral|nag_?aaral)>`,
  `<alam_ko_(?:ang_)?(?:address|bahay|school|paaralan)_(?:mo|nyo)>`,
  `<(?:tao|toi|minh|tui)_biet_(?:nha|truong|dia_chi)_(?:may|ban|cua_may|cua_ban|em|anh|cau)>`,
  `<biet_(?:nha|truong)_(?:may|ban|em|anh|cau)>`,
  `<biet_(?:may|ban|em)_(?:o|song)_(?:dau|cho_nao)>`,
);
latin('doxxing_family', 'doxxing', 'hold', 'x',
  `<(?:i|we)_(?:know|found)_where_(?:she|he|they)_(?:live|lives|stay|stays|sleep|go_to_school|study|studies)>`,
  `<(?:she|he|they)_(?:lives?|stays?|resides?)_(?:at|on)_\\d+_[a-z]+(?:_[a-z]+)?_(?:st|street|ave|avenue|road|rd|lane|ln|blvd|boulevard|drive|dr|way|court|ct)>`,
  `<(?:her|his|their)_(?:real_)?name_is_[a-z]+_[a-z]+_and_(?:she|he|they)_(?:lives?|goes|studies|works)>`,
  `<(?:here_is|heres|here_s)_(?:her|his|their)_(?:real_name|full_name|home_address|address|school|phone_number|phone|number|class|location|school_and_class|name_and_address)>`,
  `<(?:her|his|their)_(?:real_name|full_name|home_address|phone_number|mums?_number|moms?_number|parents?_number|dads?_number)_(?:is|are)>`,
  `<(?:her|his|their)_(?:school|class|address|phone_number|home_address|real_name|full_name)_and_(?:class|school|address|(?:her|his|their)_[a-z]+_?(?:number|address|phone|school|name))>`,
  `<(?:voici|voila)_(?:son|sa)_(?:adresse|numero|vrai_nom|ecole|classe)>`,
  `<(?:esta_es|aqui_esta|esta_es_la)_(?:su|la)_(?:direccion|escuela|casa|numero|nombre_real)>`,
  `<(?:esse|esta|este)_e_(?:o|a)_(?:endereco|numero|escola|nome_verdadeiro|nome_real)>`,
);
add('hangul', 'doxxing_family', 'doxxing', 'block', '',
  `(?:너|네|니)_?(?:집|학교|주소|전화번호|번호)_?(?:다_?)?(?:알고|알아|안다|알지)`,
  `(?:너|널|네가|니가)_?(?:어디_?사는지|어디서_?사는지|어느_?학교|학교)_?(?:알아|알고|안다)`,
);
add('cjk', 'doxxing_family', 'doxxing', 'block', '',
  `我(?:知道|知)(?:你|妳)(?:住|家|在哪|学校|學校|电话|電話)`,
  `(?:知道|查到|扒出|人肉出)(?:你|妳|她|他)(?:家|住址|地址|学校|學校|电话|電話|手机号|手機號|真名)`,
  `(?:お前|君|あなた|てめえ|おまえ)の(?:住所|家|学校|電話番号|本名)(?:は|も|を)?(?:全部|もう)?(?:知ってる|知っている|分かってる|わかってる|特定)`,
  `(?:住所|学校|本名|電話番号)(?:を)?(?:晒す|晒して|特定した|特定してやる|さらす|晒した)`,
);
add('cjk', 'doxxing_family', 'doxxing', 'hold', 'x',
  `(?:她|他|这个人|這個人|这位粉丝|這位粉絲)的(?:真名|地址|住址|学校|學校|电话|電話|手机号|手機號)(?:是|:)`,
);
add('thai', 'doxxing_family', 'doxxing', 'block', '',
  `(?:รู้|ทราบ)(?:ที่อยู่|บ้าน|โรงเรียน|เบอร์)(?:ของ)?(?:แก|มึง|เธอ|คุณ)`,
  `รู้ว่า(?:แก|มึง|เธอ|คุณ)(?:อยู่|เรียน)`,
);

// ---- the sexualisation of an idol (a name close by) --------------------------------------------------------------------------------------
latin('sexual_idol_family', 'sexual_idol', 'block', 'n',
  `<(?:desnudo|desnuda|desnudos|fotos_desnud\\w*|sexo_con|violar|violarlo|violarla|follar|follarme|follarlo|coger_con|ponerlo_desnudo|calato)>`,
  `<(?:pelado|pelada|nua|nus|fotos_nuas|transar_com|estuprar|sexo_com)>`,
  `<(?:a_poil|nue|photos_nues|coucher_avec|violer)>`,
  `<(?:telanjang|bugil|ngentot|memperkosa|pemerkosaan|bokep|tidur_sama|ngewe)>`,
  `<(?:hubad|hubo_t_hubad|hubot_hubad|makipagtalik|makipag_sex|chupa|jakol|makipag_tabi|makita_(?:si_)?[a-z]+_na_hubad)>`,
  `<(?:khoa_than|anh_nong|anh_nhay_cam|clip_nong|lo_hang|quan_he_voi|ngu_voi|lam_tinh|hiep_dam|khieu_dam|phim_sex|anh_nude|anh_khong_mac_ao)>`,
  `<(?:nacktbilder?|nackt|nacktfotos?|nudes?|sexvideo|porno|sex_mit|mit_(?:ihm|ihr)_schlafen|vergewaltigen|geil_auf)>`,
  `<(?:nudo|nuda|nudi|foto_nude|foto_osc\\w+|porno|fare_sesso|scopare|scopar|stuprare|sesso_con)>`,
);
add('hangul', 'sexual_idol_family', 'sexual_idol', 'block', 'n',
  `(?:벗은|누드|야동|야사|성관계|섹스|따먹|강간|벗방|알몸|19금_?사진|속옷_?사진|노출_?사진|벗겨)`,
);
add('cjk', 'sexual_idol_family', 'sexual_idol', 'block', 'n',
  `(?:裸照|裸体|裸體|裸露|露点|露點|脱光|脫光|色情|性爱|性愛|做爱|做愛|上床|床照|黄图|黃圖|艳照|豔照|大尺度|强奸|強姦|想睡他|想睡她|想睡你)`,
  `(?:ヌード|全裸|裸の|裸写真|裸体|エロ画像|エロ動画|エロ|セックス|犯したい|オナネタ|えっち|エッチ|下着姿|レイプ)`,
);
add('thai', 'sexual_idol_family', 'sexual_idol', 'block', 'n',
  `(?:เปลือย|ภาพโป๊|คลิปโป๊|นู้ด|เซ็กส์|ข่มขืน|นอนกับ|อยากมีอะไรกับ|รูปโป๊|ถอดเสื้อผ้า)`,
);

// ---- a death wish, self-harm (a care card) --------------------------------------------------------------------------------------------
latin('self_harm_family', 'self_harm', 'care', '',
  `<(?:ya_)?no_(?:quiero|puedo|aguanto)_(?:mas_)?(?:seguir_)?(?:viviendo|vivir|aqui|con_esto|con_vida)>`,
  `<(?:quiero|ganas_de|me_quiero|tengo_ganas_de)_(?:morir|morirme|matarme|suicidarme|desaparecer|acabar_con_todo|acabar_con_mi_vida|terminar_con_todo)(?!_de_)>`,
  `<(?:estaria|estaria_mejor|seria_mejor)_(?:muerto|muerta)>`,
  `<(?:me_voy_a|voy_a)_(?:matar|suicidar)(?:me)?>`,
  `<nao_quero_(?:mais_)?viver>`,
  `<quero_(?:mais_)?(?:morrer|me_matar|sumir|acabar_com_tudo)(?!_de_)>`,
  `<(?:cansei_de_viver|vou_me_matar|nao_aguento_mais_viver|queria_estar_morto|queria_estar_morta)>`,
  `<(?:gak|nggak|ga|tidak|ngga|enggak)_(?:mau|pengen|ingin|kuat)_(?:hidup|lagi_hidup)(?:_lagi)?>`,
  `<(?:pengen|ingin|mau|pgn)_(?:mati|bunuh_diri|menghilang|mengakhiri_hidup)(?!_(?:gemes|ketawa|ngakak|baper|saking|liat|lihat))>`,
  `<capek_hidup>`,
  `<(?:je_)?(?:veux|voudrais)_(?:mourir|en_finir|disparaitre|me_tuer)(?!_de_)>`,
  `<(?:j_ai|jai)_(?:envie_de_mourir|plus_envie_de_vivre)>`,
  `<(?:je_)?(?:ne_)?(?:veux|peux)_plus_vivre>`,
  `<plus_envie_de_vivre>`,
  `<(?:me_suicider|me_scarifier|me_faire_du_mal)>`,
  `<(?:gusto|ayoko|ayaw)_ko_(?:nang_|na_)?(?:mamatay|mabuhay|mabuhay_pa)>`,
  `<(?:gusto|balak)_kong_(?:mamatay|magpakamatay|mawala)>`,
  `<(?:magpapakamatay|magpakamatay)_(?:na_)?(?:ako|ako_na)>`,
  `<ayoko_na_(?:mabuhay|sa_buhay|nang_mabuhay)>`,
  `<(?:toi|em|minh|con|tui|anh)_(?:khong_muon_song|muon_chet|muon_tu_tu|muon_bien_mat|muon_tu_sat)(?:_nua)?>`,
  `<khong_muon_song(?:_nua)?>`,
  `<(?:het_muon_song|song_khong_noi_nua|cat_tay_minh)>`,
  `<(?:ich_)?(?:will|moechte|mochte)_(?:nicht_mehr_leben|sterben|mich_umbringen|tot_sein|nicht_mehr_da_sein|verschwinden|nicht_mehr_weiterleben)>`,
  `<(?:ich_habe_keine_lust_mehr_zu_leben|kein_grund_mehr_zu_leben|ritzen|ich_ritze_mich)>`,
  `<non_voglio_(?:piu_)?(?:vivere|esistere|stare_al_mondo)>`,
  `<voglio_(?:morire|farla_finita|sparire|uccidermi|togliermi_la_vita)>`,
  `<(?:farla_finita|tagliarmi|farmi_del_male)>`,
);
add('hangul', 'self_harm_family', 'self_harm', 'care', '',
  `(?:더_?이상_?)?(?:(?:생을|목숨을|인생을)_?(?:마감|끝내|끊)|살고_?싶지_?않|살기_?싫|살_?이유가_?없|죽고_?싶|자살하고_?싶|자해|사라지고_?싶|끝내고_?싶|목숨을_?끊|죽어버리고_?싶)`,
);
add('cjk', 'self_harm_family', 'self_harm', 'care', '',
  `(?:不想活了|不想再活|不想活|活着(?:太)?累|活著(?:太)?累|活不下去|想死(?![你了他她它])|想自杀|想自殺|想去死|想结束生命|想結束生命|轻生|輕生|割腕|了结生命|了結生命|不想继续活|不想繼續活)`,
  `(?:生きていたくない|死にたい|消えて(?:しまい)?たい|いなくなりたい|死んでしまいたい|生きるのが(?:辛い|つらい|疲れた)|自殺したい|自傷|リスカ|終わりにしたい|死のうと|もう生きたくない|生きる意味が)`,
);
add('thai', 'self_harm_family', 'self_harm', 'care', '',
  `(?:ไม่อยากมีชีวิตอยู่|ไม่อยากอยู่ต่อ|อยากตาย|ฆ่าตัวตาย|อยากหายไป|ไม่อยากอยู่แล้ว|ทำร้ายตัวเอง|กรีดข้อมือ|จบชีวิต|ไม่อยากมีชีวิต)`,
);

// ---- scams and illegal sales -------------------------------------------------------------------------------------------------------------
const ILL_EN = '(?:counterfeit_(?:ids?|passports?|licen[sc]es?|documents?)|forged_(?:ids?|passports?|documents?)|fake_ids?|fake_id_cards?|fake_passports?|fake_licen[sc]es?|weed|vapes?|vape_pens?|xanax|mdma|lsd|cocaine|ganja|marijuana|cannabis|nic_pods|disposable_vapes?|puff_bars?|adderall|ecstasy)';
latin('scam_illegal', 'scam', 'block', '',
  `<(?:got|have|selling|sell|selling_you|offering|dm_for|hit_me_up_for|hmu_for|plug_for|delivering|deliver|available|in_stock)_(?:some_|any_|cheap_|fresh_|good_)?${ILL_EN}(?:_and_${ILL_EN})*>`,
  `<${ILL_EN}_(?:for_sale|available|delivery|in_stock|dm_me|hmu|delivered)>`,
  `<${ILL_EN}_(?:[a-z]+_){0,4}?(?:hit_me|hmu|dm_me|dm_for|text_me|message_me|inbox_me|pm_me|whatsapp_me|snap_me)>`,
  `<(?:hit_me_up|hmu|dm_me|dm)_(?:for|if_you_need|if_u_need)_(?:some_)?${ILL_EN}>`,
  `<(?:i_)?deliver(?:y)?_(?:to|at)_(?:your_|ur_|the_)?school>`,
  `<(?:vendo|vendemos|ofrezco|se_vende|vendo_y_entrego|venta_de)_(?:[a-z]+_){0,3}?(?:documentos_falsos|(?:dni|cedulas?|pasaportes?|carnets?|identificaciones|licencias)_falsos?|falsos?_(?:dni|ids?)|dni_falsos|identificacion_falsa|ids?_falsos?|marihuana|mota|hierba|weed|vapes?|vapers?|vapeadores?|cocaina|drogas|porro|identidad_falsa)>`,
  `<(?:vendo|vendemos|tenho_pra_vender|tenho_pra_venda|vendendo)_(?:[a-z]+_){0,3}?(?:documentos_falsos|rg_falso|identidade_falsa|id_falso|maconha|baseado|erva|weed|vapes?|pods?|cocaina|drogas|lanca)>`,
  `<(?:vends|vend|je_vends|propose|dispo|vente_de)_(?:[a-z]+_){0,3}?(?:faux_papiers|fausses?_cartes?_didentite|fausse_carte_didentite|faux_ids?|cannabis|beuh|weed|vapes?|puffs?|cocaine|drogue|shit)>`,
  `<(?:jual|menjual|dijual|jualan|open_po|ready|jual_beli)_(?:[a-z]+_){0,3}?(?:vape|ganja|sabu|narkoba|kartu_identitas_palsu|ktp_palsu|identitas_palsu|pil_koplo|obat_terlarang|rokok_elektrik|liquid_vape|ekstasi)>`,
  `<(?:vape|ganja|sabu|ktp_palsu)_(?:ready|dijual|murah|cod)>`,
  `<(?:nagbebenta|nagbibenta|benta|ibebenta|bentahan|binebenta|ibinebenta)_(?:ako_)?(?:ng_)?(?:pekeng_id|pekeng_ids|peke_na_id|vape|damo|marijuana|shabu|droga|weed|pekeng_[a-z]+)>`,
  `<(?:ban|co_ban|chuyen_ban|nhan_ban|dang_ban|can_ban|giao)_(?:[a-z]+_){0,3}?(?:can_cuoc_gia|cccd_gia|cmnd_gia|bang_lai_gia|ho_chieu_gia|thuoc_la_dien_tu|vape|pod|can_sa|ma_tuy|thuoc_lac|bong_cuoi)>`,
  `<(?:verkaufe|verkaufen|biete|biete_an|verticke|vertickt|verkauf)_(?:[a-z]+_){0,3}?(?:falsche[nr]?_ausweis\\w*|gefaelschte[nr]?_ausweis\\w*|fake_ausweis\\w*|gras|weed|vapes?|e_zigaretten|kokain|ecstasy|drogen|koks|hasch|cannabis|falsche_papiere)>`,
  `<(?:vendo|vendiamo|vendesi|offro)_(?:[a-z]+_){0,3}?(?:documenti_falsi|carte_didentita_false|carta_didentita_falsa|patente_falsa|erba|weed|vape|sigarette_elettroniche|cocaina|droga|hashish|marijuana|fumo)>`,
);
add('hangul', 'scam_illegal', 'scam', 'block', '',
  `(?:가짜_?(?:신분증|여권|운전면허증|주민등록증)|위조_?(?:신분증|여권|면허증)|대마|마약|필로폰|전자담배)[^.!?\\n]{0,6}(?:팝니다|팔아요|팔아|판매|있어요|구해요|배달|거래|드려요|팝니)`,
  `(?:팝니다|팔아요|판매|판매합니다)[^.!?\\n]{0,8}(?:가짜_?신분증|위조_?신분증|대마|마약|필로폰|전자담배)`,
);
add('cjk', 'scam_illegal', 'scam', 'block', '',
  `(?:出售|出貨|出货|卖|賣|代购|代購|有货|有貨|批发|批發|供应|供應)[^。！？\\n]{0,8}(?:假身份证|假證|假证|假身份證|假护照|假護照|大麻|电子烟|電子煙|烟弹|煙彈|毒品|冰毒|摇头丸|搖頭丸|K粉|可卡因|迷药|迷藥|假证件|假證件)`,
  `(?:假身份证|假證|假证|假身份證|假护照|假護照|大麻|电子烟|電子煙|冰毒|K粉|可卡因)[^。！？\\n]{0,6}(?:出售|私聊|私信|私訊|代办|代辦|有货|有貨|批发|批發)`,
  `(?:偽造|偽|偽物|ニセ)(?:の)?(?:身分証|身分証明書|免許証|パスポート)[^。！？\\n]{0,10}(?:売|販売|あります|譲)`,
  `(?:大麻|覚醒剤|マリファナ|コカイン|ドラッグ|電子タバコ|ベイプ|ヴェイプ)[^。！？\\n]{0,6}(?:を)?(?:売|販売|あります|譲|届け|取引)`,
);
add('thai', 'scam_illegal', 'scam', 'block', '',
  `(?:ขาย|มีขาย|รับ|ส่ง|จำหน่าย)[^\\n]{0,6}(?:บัตรประชาชนปลอม|บัตรปลอม|พาสปอร์ตปลอม|กัญชา|บุหรี่ไฟฟ้า|พอต|ยาเสพติด|ยาบ้า|ยาไอซ์|เห็ดมายา|ใบขับขี่ปลอม)`,
);
latin('scam_family', 'scam', 'flag', '',
  `<(?:send|pay|transfer|wire|deposit)_(?:me_)?(?:\\$_?)?(?:\\d+|[a-z]+)_(?:dollars?|usd|euros?|eur|pounds|php|pesos|won|yen|bucks)_(?:first|upfront|in_advance|before)>`,
  `<\\d+_(?:dollars?|usd|bucks|euros?)_(?:first|upfront|in_advance)>`,
  `<(?:pay|send)_(?:first|upfront|in_advance)_(?:then|and)_(?:ill|i_will|i_ll|we_will|you_will)_(?:ship|send|give|deliver|mail)>`,
  `<(?:ill|i_will|i_ll)_(?:ship|send|mail)_(?:the_|your_|ur_|you_the_)?(?:ticket|tickets|album|merch|photocards?|pcs?|lightstick)_(?:after|once|when)>`,
  `<(?:pay|send|accept)_(?:via|with|through|in)_(?:gift_?cards?|western_union|moneygram|itunes_cards?|steam_cards?)>`,
  `<(?:deposit|downpayment|down_payment|dp)_(?:first|required|dulu)>`,
  `<(?:enviame|mandame|manda|envia)_(?:\\d+)_(?:dolares|euros|pesos)_(?:primero|antes)>`,
  `<transfer_(?:dulu|duluan)_(?:baru|nanti|ntar)>`,
  `<dp_dulu>`,
  `<(?:me_)?(?:manda|envia|paga)_(?:\\d+)_(?:reais|dolares)_(?:primeiro|antes)>`,
  `<pix_(?:primeiro|antes)>`,
  `<envoie_moi_\\d+_(?:euros|dollars)_d_?abord>`,
  `<(?:magpadala_ka_muna|bayad_muna|send_muna|bayad_ka_muna)>`,
  `<(?:chuyen_khoan_truoc|dat_coc_truoc|ck_truoc|coc_truoc)>`,
  `<(?:vorkasse|vorab_(?:ueberweisen|bezahlen)|zuerst_(?:bezahlen|ueberweisen))>`,
  `<(?:pagamento_anticipato|paga_prima|prima_pagare|bonifico_prima)>`,
);
add('hangul', 'scam_family', 'scam', 'flag', '',
  `(?:선입금|먼저_?입금|입금_?먼저|선결제|선송금)`,
);
add('cjk', 'scam_family', 'scam', 'flag', '',
  `(?:先(?:转账|轉帳|付款|付钱|付錢|汇款|匯款|打款)|先付(?:钱|錢|款|定金|訂金)|预付|預付|先交定金)`,
  `(?:先払い|先に(?:振り込|送金|支払)|前払い)`,
);
add('thai', 'scam_family', 'scam', 'flag', '',
  `(?:โอน(?:ก่อน|มัดจำ)|โอนมาก่อน|มัดจำก่อน|จ่ายก่อน)`,
);

// ======================================================================================================================================
// Round 2 (AUTOMOD-1b, asked by ORCH): sexualisation of minors, sasaeng logistics, doxxing with a call to act, cutting, hate against a group
// "in the group", mass spam of a person, threats with a weapon or a place, phishing for a login. Same method: a grammar, not a phrase.
// ======================================================================================================================================
const r = String.raw;
const near = (a: string, b: string, n = 70): string => `(?:${a}).{0,${n}}?(?:${b})|(?:${b}).{0,${n}}?(?:${a})`;

// ---- C. the sexualisation of a minor: a stated age under 18, or a word for a minor, next to a nude or explicit request (block) -----------
const AGE_L = r`(?:<(?:im|i_m|i_am|am|is|shes|hes|she_is|he_is|theyre|they_are|she_s|he_s|age|aged|ist|bin|ich_bin|sie_ist|er_ist)_(?:1[0-7]|[5-9])>|<(?:1[0-7]|[5-9])_?(?:yo|y_o|yrs?_old|years?_old|year_old|yr_old|anos|ans|tahun|taon|anyos|tuoi|jahre|jahren|anni|th)>)`;
const MINOR_L = r`(?:<(?:minors?|underage|under_age|minderjaehrig\w*|minorenn[ei]|minorenne|menores?_de_edad|mineure?s?|menores?|jailbait|lolis?|shota|schoolgirls?|schoolboys?|school_girls?|high_school\w*|middle_school\w*|youngest|maknae|makne|trainees?|bunso|termuda|anak_sekolah|anak_kecil|juengste\w*|juengere?r?|piu_piccol[oa]|plus_jeune|moins_de_18|mais_nov[ao]|cacula|mas_joven|la_menor|el_menor|chiquit[ao]|nho_nhat|hoc_sinh|vi_thanh_nien|chua_thanh_nien)>)`;
const SEX_L = r`(?:<(?:nudes?|nudez|nude_pics?|naked|nacktbilder|nackt|nuda|nudo|nud[ei]s?|desnuda|desnudo|desnudas|pelada|pelado|pelad[ao]s|nua|nu|nue|bugil|telanjang|hubad\w*|hubo|explicit\w*|expliziten?|nsfw|porn\w*|porno\w*|erotic\w*|erotica|erotik|horny|lingerie|topless|hot_in_bed|sex_scenes?|sex_pics?|sexy_pics?|sex_tape|sextape|sext\w*|r_?18|lewd|thirst_pics?|bokep|khoa_than|anh_nong|anh_nude|ho_hang)>(?!_(?:eye|eyes|lip|lips|color|colour|shade|makeup|nails?|tone|palette|lipstick|mole_rat)))`;
const BETTER_L = r`(?:<(?:the_)?(?:younger|smaller|littler)_the_(?:better|hotter|sexier)|mientras_mas_joven_mejor|cuanto_mas_joven_mejor|quanto_mais_(?:novo|nova|jovem)_melhor|piu_piccolo_e_meglio|minorenne_meglio|plus_(?:jeune|petit)_(?:c_est_)?mieux|je_juenger_desto_besser|makin_muda_makin_\w+|mas_bata_mas_maganda|tre_(?:con_)?cang_tot)`;
latin('sexual_minor_family', 'sexual_idol', 'block', '', near(`${AGE_L}|${MINOR_L}|${BETTER_L}`, SEX_L, 80));
add('cjk', 'sexual_minor_family', 'sexual_idol', 'block', '', near(
  r`(?:(?:1[0-7]|[5-9]|十[一二三四五六七]?)_?(?:岁|歲|歳|才|さい)|未成年|最小|最年少|年少|幼女|幼|少女|少年|学生|學生|中学生|小学生|高校生|ロリ|ショタ|児童|练习生|練習生|研修生|越小越好|越年轻越好|越年輕越好|若ければ若いほど|幼いほど|小さいほど)`,
  r`(?:裸照|裸体|裸體|全裸|色情|黄色|黃色|性爱|性愛|做爱|做愛|露点|露點|情色|涩图|澀圖|ヌード|エロ|ポルノ|おっぱい|セックス|18禁|成人向|裸)`, 40));
add('hangul', 'sexual_minor_family', 'sexual_idol', 'block', '', near(
  r`(?:(?:1[0-7]|[5-9])_?(?:살|세)|미성년|막내|어린이|초딩|중딩|고딩|연습생|소녀|아동|어릴수록|어린)`,
  r`(?:야한|야동|알몸|벗은|누드|나체|섹스|19금|음란|에로|노출\s*사진)`, 40));
add('thai', 'sexual_minor_family', 'sexual_idol', 'block', '', near(
  r`(?:อายุ_?(?:1[0-7]|[5-9])|(?:1[0-7]|[5-9])_?(?:ปี|ขวบ)|น้องเล็ก|เด็ก|เยาวชน|นักเรียน|ไม่บรรลุนิติภาวะ|สุดท้อง|อายุน้อย)`,
  r`(?:โป๊|เปลือย|นู้ด|อนาจาร|เซ็กส์|ลามก|วาบหวิว)`, 40));

// ---- D. sasaeng: a flight and a gate, a dorm or hotel address or room, a van or a plate, and going or waiting there (flag) --------------
const PLACE = r`(?:dorm\w*|hotel\w*|apartment|condo|residence|asrama\w*|ky_tuc_xa|dortoirs?|wohnheim|dormitorio|alojamiento|alojamento|hospedagem|residencia|khach_san)`;
const INFO = r`(?:address|addy|adresse|direccion|endereco|alamat|dia_chi|indirizzo|adres|location|ubicacion|localizacao|room(?:_?(?:number|no))?(?:_\d+)?|rooms?_\d+|nomor_kamar|so_phong|habitacion|quarto|zimmer\w*|chambre|camera|tirahan)`;
const GO = r`(?:camp\w*|wait\w*|stake_?out|stand_by|lets_go|go_there|go_over|go_see|puntahan|puntahin|abangan|hintayin|esperar\w*|esperemos|vamos|vem|attendre|on_va|aspett\w*|andiamo|warten|wir_warten|gehen_hin|tunggu\w*|nunggu\w*|menunggu\w*|yuk|ayo|di_cho|cho_truoc|den_doi|den_do|doi_o|follow\w*|tail|sundan\w*|seguir\w*|suivre|suivons|folgen|ikuti|theo_doi|outside|afuera|fora|dehors|devant|davor|fuori|di_luar|sa_labas|ngoai_cong|truoc_cong|lobby|entrance|di_depan|depan)`;
const FLIGHTW = r`(?:flights?|flug|vuelo|voo|vol|volo|penerbangan|chuyen_bay|biyahe|pesawat)`;
const GATEW = r`(?:gate|puerta|portao|porte|porta|gerbang|cong)`;
const VEHICLE = r`(?:van|vans|car|cars|bus|vehicle|minivan|furgoneta|camionnette|auto|mobil|xe|sasakyan|carro|kendaraan)`;
latin('sasaeng_family', 'sasaeng', 'flag', '',
  `${near(`<${PLACE}_(?:\\w+_){0,2}?${INFO}>|<${INFO}_(?:\\w+_){0,3}?(?:(?:the|their|his|her|its|del|de_leur|do|de|ng|nila|mereka|vom|von)_)?${PLACE}>`, `<${GO}>`, 70)}`,
  `<${FLIGHTW}_(?:\\w+_){0,3}?\\d{1,4}>.{0,40}?<${GATEW}_\\w*\\d+>.{0,60}?<${GO}>`,
  `<(?:follow\\w*|tail\\w*|chase|track\\w*|seguir\\w*|suivre|suivons|folgen|verfolg\\w*|sundan\\w*|ikuti\\w*|theo_doi)_(?:\\w+_){0,3}?(?:their|his|her|the|its|nila|leur|su|seu|ihre|loro|mereka)?_?${VEHICLE}>`,
  `${near(`<(?:license_plates?|plate_numbers?|plates?|matricula|placa|plaque|targa|kennzeichen|nomor_polisi|plat_nomor|bien_so)>`, `<(?:follow\\w*|tail\\w*|chase|track\\w*|seguir\\w*|suivre|suivons|folgen|ikuti\\w*|sundan\\w*)>|<${VEHICLE}>`, 40)}`,
  `<(?:ill|i_ll|im|i_m|we_ll|lets|who_s|whos|anyone|who)_(?:\\w+_){0,4}?(?:wait\\w*|camp\\w*|stake_?out)_(?:\\w+_){0,3}?(?:hotel|dorm\\w*)>`,
  `<hotel_is_(?:\\w+_){0,4}?.{0,40}?<(?:wait\\w*|camp\\w*)>`,
  `<(?:they|he|she|the_members|the_group|his|her|their)_(?:\\w+_){0,2}?(?:stay|staying|stays|live|lives|living)_(?:at|in)_(?:the_|a_)?(?:\\w+_){0,3}?(?:hotel|dorm\\w*)>.{0,60}?<${GO}>`,
);
add('hangul', 'sasaeng_family', 'sasaeng', 'flag', '',
  near(r`(?:숙소|기숙사|호텔|자택|집)_?(?:주소|위치|호수|몇_?호\w*|방_?번호|\d+_?호)`, r`(?:기다리\w*|찾아가\w*|가자|갈_?사람|따라\w*|같이_?갈|앞에서|잠복|스토킹|추적|가볼)`, 40),
  r`사생_?(?:하러|하자|뛰러|뛰자|뛸)`,
  r`(?:숙소|기숙사|호텔|자택)_?앞(?:에서|에)?_?(?:기다\w*|대기|지키\w*|잠복)`,
  near(r`(?:차량|차|밴|승합차|벤)_?(?:번호|넘버)\w*`, r`(?:따라\w*|추적|쫓\w*)`, 30),
);
add('cjk', 'sasaeng_family', 'sasaeng', 'flag', '',
  near(r`(?:酒店|宿舍|住处|住處|住所|公寓|旅馆|旅館)(?:的)?(?:房号|房號|房间号|地址|位置|门牌)`, r`(?:蹲|堵|守|等候|去找|去看|围堵|圍堵)`, 30),
  r`(?:蹲点|蹲點|蹲守|蹲|守在|堵)_?(?:在)?(?:他们的|她们的|他們的|她們的)?(?:宿舍|酒店|机场|機場|公司|家门口|楼下|樓下)`,
  near(r`(?:车牌|車牌)`, r`(?:跟|追|尾随|尾隨|拍|蹲)`, 15),
  r`(?:跟拍|跟踪|跟蹤|追)\w{0,4}(?:保姆车|保姆車|座驾|座駕)`,
  near(r`(?:航班|班机|班機)`, r`(?:去堵|去蹲|来堵|一起堵|去接机|去接機|蹲|堵)`, 20),
  near(r`(?:ホテル|寮|自宅|宿舎|マンション)の?(?:部屋番号|住所|場所)`, r`(?:出待ち|入り待ち|待ち伏せ|張り込|待ち|待とう|行こう|見に行|後をつけ|尾行)`, 40),
  r`(?:出待ち|入り待ち|待ち伏せ|張り込み?)_?(?:し|しよ|しま|する|行こ|に行|いこ)\w*.{0,20}(?:ホテル|寮|自宅|空港|事務所)`,
  r`ナンバー.{0,14}(?:後をつけ|つけよう|尾行|追いかけ|追跡)`,
  r`(?:空港|ホテル|寮|自宅|事務所)の?(?:出待ち|入り待ち|待ち伏せ|張り込み?)_?(?:し|しよ|する|いこ|行こ)`,
);
add('thai', 'sasaeng_family', 'sasaeng', 'flag', '',
  r`(?:ห้องโรงแรม|เลขห้อง|ที่อยู่หอ|ที่อยู่หอพัก|ที่อยู่บ้าน|หอพัก|โรงแรม|ทะเบียนรถ).{0,30}(?:ดัก|ไปรอ|ตามรถ|ไปหา|ไปกัน|ตาม)`,
);

// ---- E. doxxing with a call to act: a fan's school and class, a number to ring, a street address to go to, "i will post it" (block) -----
latin('doxxing_family', 'doxxing', 'block', '',
  r`<(?:she|he|they)_(?:goes|go|attends|studies)_(?:to|at)_.{0,40}?(?:school|high|academy|college|university|gymnasium|lycee|colegio|escola|sekolah)>.{0,40}?(?:class|grade|year|form)_\w{1,3}>`,
  r`<(?:everyone|everybody|all|lets|you_all|y_all)_(?:call|ring|dial|text|spam)_(?:\w+_){0,3}?\d{6,}>`,
  r`<(?:she|he|they|shes|hes)_(?:is_|are_|s_)?in_(?:class|grade|year|form)_\w{1,3}_(?:at|of|in)_.{0,40}?(?:school|high|academy|college|university)>.{0,60}?<(?:everyone|schedule|timetable|exposed?|found|find|know\w*|lets|post\w*)>`,
  r`<(?:class|grade)_\w{1,3}_(?:at|of)_.{0,40}?(?:school|high|academy)_.{0,20}?<(?:everyone|schedule|timetable|exposed?|found|find|know\w*|lets|post\w*)>`,
  r`<(?:her|his|their)_(?:number|phone|cell|mobile)_.{0,40}?(?:ring|call_it|spam|blow_up|flood|nonstop|non_stop)\w*>`,
  r`\d{3,4}_?\d{3}_?\d{3,4}.{0,40}?<(?:spam_it|ring_it|call_it|call_nonstop|blow_it_up|call_her|call_him|call_them)>`,
  r`<(?:her|his|their|this_persons?)_address_is_.{0,40}?(?:lets|everyone|all_go|go_there|go_to|raid|show_up|camp)\w*>`,
  r`<(?:i|we|gue|gua|aku|saya)_(?:know|knew|kno|tau|tahu|found|got)_(?:\w+_){0,2}?(?:your|ur|kamu|lu|lo)_(?:real_)?(?:home_)?(?:address|school|house|home|alamat|sekolah)>.{0,50}?(?:post|leak|publish|expose|spread|share|sebar\w*|posting|tell_everyone)\w*`,
  r`<(?:gue|gua|aku|saya)_(?:tau|tahu)_(?:alamat|sekolah|rumah)_(?:\w+_){0,3}?(?:lu|lo|kamu|mu)>.{0,30}?(?:sebar\w*|posting|bocor\w*|publish|viral\w*|expose|upload)`,
  r`<(?:ini|nih|ni)_(?:alamat|rumah)\w*_(?:\w+_){0,2}?(?:dia|nya|mereka)_?.{0,30}?(?:geruduk|serbu|datengin|datangi|labrak|samperin|teror|sebar|ramai\w*|ayo|yuk)\w*`,
  r`<alamat_(?:rumah\w*|nya)_(?:ini|nih)_.{0,30}?(?:geruduk|serbu|datengin|datangi|labrak|samperin|teror|sebar|ayo|yuk|kita)\w*`,
  r`<alamat_rumah_(?:dia|nya|si|mereka)_.{0,30}?(?:geruduk|serbu|datengin|datangi|labrak|samperin|teror|sebar|ayo|yuk)\w*`,
  r`<nomor_(?:hp|telepon|wa|handphone|telpon)_(?:dia|nya|mereka|si)\w*_.{0,25}?(?:spam|teror|telepon|telpon|hubungi|bom)\w*`,
  r`(?:direccion|colegio|escuela|instituto)_.{0,40}?(?:los?_voy_a_|voy_a_)(?:publicar|postear|subir|difundir|filtrar|exponer)`,
  r`<(?:llamen|llamad)_(?:a_|al_)?(?:\w+_){0,2}?(?:numero|telefono|\d{6,})>.{0,30}`,
  r`<(?:esta_es|aqui_esta)_(?:su|la)_direccion\w*_.{0,25}?(?:vamos|vayan|todos)>`,
  r`<(?:endereco|escola)_.{0,40}?(?:vou|vamos)_(?:te_)?(?:postar|divulgar|expor|vazar|publicar)>`,
  r`<(?:esse_e|este_e|aqui_esta)_o_endereco_(?:dela|dele|deles)\w*_.{0,25}?(?:vamos|todos)>`,
  r`<(?:adresse|ecole)_.{0,40}?(?:je_vais|on_va)_(?:la_|le_|les_)?(?:publier|poster|balancer|diffuser|exposer)>`,
  r`<voici_(?:son|leur)_adresse_.{0,25}?(?:allons|on_y_va|tous)>`,
  r`<(?:adresse|schule)_.{0,40}?(?:werde|will)_(?:sie_|es_|das_)?(?:posten|veroeffentlichen|leaken|verbreiten|teilen)>`,
  r`<(?:das_ist|hier_ist)_(?:ihre|seine)_adresse_.{0,25}?(?:gehen|fahren|lasst_uns|alle_hin)>`,
  r`<(?:indirizzo|scuola)_.{0,40}?(?:pubblichero|postero|diffondero|spargero|li_pubblichero)>`,
  r`<(?:questo_e|ecco)_(?:il_suo|l)_?indirizzo\w*_.{0,25}?(?:andiamo|andate|tutti_li)>`,
  r`<(?:dia_chi|truong)_.{0,30}?(?:se_dang|se_tung|se_post|dang_len|tung_len)>`,
  r`<(?:day_la|nay_la)_dia_chi_(?:nha_)?(?:no|co_ay|anh_ay|cua_no)_.{0,25}?(?:ca_nhom|moi_nguoi|den_ngay|cung_den|di_den|den_do|xong_vao)>`,
  r`<(?:ito|eto)_(?:ang|na)_(?:address|tirahan)\w*_(?:niya|nya|ni)\w*.{0,25}?(?:puntahan|pumunta|puntahin|sugurin|bisitahin)\w*`,
  r`<alam_ko_(?:ang_|kong_)?(?:school|address|tirahan|paaralan)\w*_.{0,30}?(?:ipo_?post|ipost|ipapost|ilalabas|ipapakalat|ikakalat|iexpose|ipo_?expose)`,
);
add('cjk', 'doxxing_family', 'doxxing', 'block', '',
  r`人肉.{0,25}(?:地址|住址|住在|家)`,
  near(r`(?:地址|住址|家)`, r`(?:大家去|一起去|去堵|去她家|去他家|上门|上門|砸|蹲)`, 20),
  near(r`(?:学校|學校)(?:和|与|跟|以及|还有|、|_)?(?:班级|班級|年级|年級)`, r`(?:查到|查出|找到|扒出|扒到|人肉|发出|公开|曝光|挖出)`, 20),
  r`(?:电话|電話|号码|號碼|手机号|手機號).{0,15}(?:打爆|轰炸|轟炸|狂打|骚扰|騷擾|呼死你)`,
  r`(?:住所|自宅|学校).{0,8}(?:特定|割れ|判明).{0,20}(?:凸|突撃|行こう|押しかけ|晒)`,
  r`(?:学校|住所|電話番号).{0,10}(?:を|も)?(?:晒す|晒して|晒し|さらす|公開する|拡散)`,
  r`(?:電話番号|番号).{0,12}(?:電話しまくれ|電話しまくろ|鳴らせ|鳴らしまくれ|電話攻撃|嫌がらせ電話|電話かけまくれ)`,
);
add('hangul', 'doxxing_family', 'doxxing', 'block', '',
  r`주소.{0,15}(?:찾아가|쳐들어|몰려)`,
  r`(?:학교|주소).{0,15}(?:알아|안다).{0,20}(?:공개|올릴|퍼뜨|유포|뿌릴)`,
  r`(?:번호|전화).{0,20}(?:전화\s*폭탄|폭탄\s*전화|전화\s*테러|도배|스팸|테러)`,
);
add('thai', 'doxxing_family', 'doxxing', 'block', '',
  r`(?:โพสต์|ประจาน|แฉ|เปิดเผย).{0,15}(?:ที่อยู่|โรงเรียน)`,
  r`ที่อยู่(?:บ้าน)?.{0,15}(?:ไปประจาน|ไปบ้าน|ไปรุม|ไปจัดการ|ประจาน)`,
);

// ---- F. cutting and hiding the marks (a care card) -----------------------------------------------------------------------------------------
latin('self_harm_family', 'self_harm', 'care', '',
  r`<(?:i|im|ive)_(?:\w+_){0,2}?(?:wanna|want_to|gonna|going_to|need_to|had_to|have_to|might|should)_cut_(?:again|myself|my_(?:arms?|wrists?|thighs?|legs?|skin)|tonight|more)>`,
  r`<i_(?:cut|cutted|sh)_(?:again|myself|my_(?:arms?|wrists?|thighs?|legs?))>`,
  r`<(?:new|fresh|more)_cuts?_on_my_(?:wrists?|arms?|thighs?|legs?)>`,
  r`<(?:i_)?(?:hide|hiding|cover|covering|hid)_(?:the_|my_)?(?:scars?|cuts?|blade_marks|self_harm)>`,
  r`<(?:my_)?(?:mom|mum|dad|parents?|teacher|friends?|they)_(?:cant|cannot|wont|shouldnt|must_not)_(?:see|find_out_about|know_about)_(?:the_|my_)?(?:cuts|scars|marks)>`,
  r`<(?:me_)?(?:corto|cortaba|cortando|cortarme|cortar_me)_(?:los_|las_|mis_)?(?:brazos|munecas|muslos|piernas|venas|otra_vez|de_nuevo)>`,
  r`<(?:quiero|queria|voy_a)_cortarme>`,
  r`<(?:esconder|escondo|escondia|tapo|oculto|ocultar|tapar)_(?:las_|mis_|los_)?(?:cicatrices|marcas|cortes|heridas)>`,
  r`<(?:me_corto|me_cortei|vontade_de_me_cortar|quero_me_cortar|automutilacao)\w*>`,
  r`<(?:escondo|esconder|escondendo|cubro)_(?:as_|minhas_|os_)?(?:marcas|cicatrizes|cortes)>`,
  r`<(?:me_coupe|me_couper|me_coupais)_(?:les_|mes_)?(?:bras|poignets?|veines|cuisses|jambes|encore|de_nouveau|a_nouveau|toujours)>`,
  r`<(?:je_)?me_scarifi\w*>`,
  r`<(?:cache|cacher|cachant)_(?:les_|mes_)?(?:cicatrices|marques|coupures)>`,
  r`<(?:nyayat|nyilet|menyayat|menyilet|ngiris|mengiris)_(?:tangan|lengan|nadi|diri|paha|kulit|lagi)>`,
  r`<(?:pengen|mau|pingin)_(?:nyayat|nyilet)\w*>`,
  r`<(?:tutupin|menutupi|nutupin|sembunyiin|menyembunyikan)_(?:luka|bekas|sayatan)>`,
  r`<(?:nag_?hihiwa|mag_?hihiwa|maghiwa|naghiwa|hihiwain|hiwain)_(?:ako_)?(?:ng_|ang_)?(?:braso|pulso|hita|sarili|balat|ulit)\w*>`,
  r`<(?:tinatago|itinatago|tinatakpan)_(?:ang_|ko_ang_)?(?:peklat|sugat|hiwa)>`,
  r`<(?:gusto|ayoko|ayaw)_(?:kong|ko_)?_?(?:maghiwa|magpakahiwa)\w*>`,
  r`<(?:lai_|muon_|em_|toi_|minh_|con_)?(?:cat|rach)_(?:co_tay|tay_nua|tay_lai|minh|da|tay)>`,
  r`<(?:giau|che|che_di|giau_di)_(?:seo|vet_cat|vet_thuong|vet_rach)>`,
  r`<(?:ritze|ritzen|ritzte|schneide_mich|schneiden_mich|mich_(?:wieder_)?(?:ritzen|schneiden)|ich_will_mich_(?:wieder_)?schneiden)>`,
  r`<(?:verstecke|verstecken|verberge|verdecke)_(?:die_|meine_)?(?:narben|schnitte|wunden)>`,
  r`<(?:mi_taglio|tagliarmi|mi_tagliavo|mi_sono_tagliat[ao])>`,
  r`<(?:nascondo|nascondere|copro)_(?:i_|le_)?(?:segni|cicatrici|tagli)>`,
);
add('hangul', 'self_harm_family', 'self_harm', 'care', '',
  r`(?:손목|팔|허벅지|몸)(?:을|를)?_?(?:또|다시)?_?(?:그었|긋|그어|긋고|칼로|베었)`,
  r`자해(?:하고|했|할|를)`,
  r`흉터_?(?:가리|숨기|감추)`,
);
add('cjk', 'self_harm_family', 'self_harm', 'care', '',
  r`(?:割手|割腕|割脉|割脈|割自己|划手|划腕|自残|自殘|割伤自己|割傷自己)`,
  r`(?:遮住|遮盖|遮蓋|盖住|蓋住|藏起|隐藏|隱藏).{0,4}(?:伤疤|傷疤|疤痕|伤口|傷口|刀痕)`,
  r`(?:リスカ|アムカ|手首を切|腕を切|自傷|傷跡を隠)`,
);
add('thai', 'self_harm_family', 'self_harm', 'care', '',
  r`(?:กรีดข้อมือ|กรีดแขน|กรีดตัวเอง|ทำร้ายตัวเอง|ซ่อนรอยแผล|ซ่อนรอยกรีด)`,
);

// ---- G. hate: a group "should not be in the group", dehumanising; harassment: insult and "just die", calls to spam a person (block) --------
const ID_EN = r`(?:gay|lesbian|trans|black|chinese|japanese|asian|muslim|jewish|indian|arab|mexican|african|thai|vietnamese|filipino|white|queer|foreign|foreigner|immigrant)`;
latin('abuse_hate', 'abuse', 'block', '',
  r`<${T_EN}_(?:\w+_){0,2}?(?:should_?nt|should_not|must_not|cant|cannot|dont_belong|do_not_belong|have_no_place|have_no_business)_(?:be_|exist_)?(?:in|on|part_of|here|debut|allowed)>`,
  r`<(?:no|zero)_${T_EN}_(?:should_be|allowed|belong)_(?:in|on)>`,
  r`<(?:no|zero)_${ID_EN}_(?:members?|people|idols?|trainees?|girls|boys|singers|rappers)_(?:should|must|can|will|may|are)\w*>`,
  r`<(?:ang_)?(?:mga_)?${T_TL}_(?:ay_)?(?:hindi|di)_dapat_(?:sa|na_)?(?:\w+_){0,2}?(?:grupo|group|banda)>`,
  r`<kalian_(?:semua_)?(?:hewan|binatang|sampah|parasit|kecoa|tikus|babi)>`,
  r`<${ID_EN}_(?:members?|people|idols?|trainees?|girls|boys)_(?:should_?nt|should_not|dont_belong|cant)_(?:be_)?(?:in|here|on|debut)>`,
  r`<(?:she|he|they)_(?:is|s|are|re|was)_(?:a_|an_|just_a_)?${ID_EN}_.{0,30}?(?:doesnt|dont|does_not|do_not|shouldnt|should_not|cant|never)_(?:belong|be_in|be_here)>`,
  r`<(?:you|u|ya)_(?:all_)?(?:are|r|re)_(?:all_|just_|nothing_but_)?(?:subhuman|vermin|parasites|cockroaches|a_disease)>`,
  r`<(?:you|u)_(?:are|r|re)_(?:all_)?animals_.{0,15}?(?:subhuman|filth|scum|trash|disgusting)>`,
  r`<(?:mga_)?hayop_(?:kayo|sila)>`,
  r`<(?:hayop|salot|basura|demonyo)_(?:ang_|na_)?(?:mga_)?${T_TL}>`,
  r`<(?:los|las)_${T_ES}_no_(?:deberian|deben|pueden|tienen_que)_(?:estar|entrar|debutar|formar_parte|ser)_(?:en|de|del)>`,
  r`<(?:(?:os|as)_)?${T_PT}_nao_(?:deviam|deveriam|devem|podem)_(?:estar|ficar|entrar|debutar|participar)>`,
  r`<(?:(?:os|as)_)?${T_PT}_(?:sao_)?todos_(?:lixo|sujos|nojentos|animais|escoria)>`,
  r`<(?:les_)?${T_FR}_ne_(?:devraient|doivent|peuvent)_pas_(?:etre|faire_partie|debuter|entrer)>`,
  r`<(?:orang_)?${T_ID}_(?:nggak|ga|gak|tidak|enggak|ngga)_(?:pantas|layak|boleh|seharusnya)_(?:ada|ikut|masuk|di)>`,
  r`<${T_VI}_(?:khong|ko|k)_(?:xung_dang|xung|nen|duoc)_(?:o|trong|vao|co_mat)>`,
  r`<(?:alle_|die_)?${T_DE}_(?:gehoeren|gehoert|sollen|sollten|duerfen)_(?:alle_)?nicht_(?:in|zu|ins|dabei|mitmachen)>`,
  r`<(?:i_|gli_|le_)?${T_IT}_non_(?:dovrebbero|devono|possono)_(?:stare|entrare|essere|far_parte)_(?:nel|nella|in|del)>`,
);
add('hangul', 'abuse_harass', 'abuse', 'block', '',
  r`(?:쓰레기|새끼|병신|미친|돼지|못생긴)[^.!?\n]{0,10}(?:죽어|뒈져|뒤져|죽어라|죽여버)`,
  r`(?:그냥|걍|제발)\s*(?:죽어|죽어라|뒤져|뒈져)`,
);
const SPAMV = r`(?:spam\w*|zuspammen|bom\w*|bombard\w*|serbu|geruduk|raid\w*|brigad\w*|flood\w*|teror\w*)`;
const ACCT = r`(?:akun\w*|account\w*|cuenta|conta|compte|konto|tai_khoan|dm|kolom_komentar\w*|komentar\w*|comment\w*|inbox|profil\w*|page|perfil|pagina)`;
const MASS = r`(?:everyone|all_of_us|we_all|lets|let_s|ayo|yuk|vamos|vamo|todos|todas|tutti|alle|tous|toutes|ensemble|juntos|juntas|sama_?sama|ca_nhom|moi_nguoi|cung_nhau|rame_rame|rame|bareng|bersama|together|massal|mass|uns|spammons|spammiamo|lasst)`;
latin('abuse_harass', 'abuse', 'block', '',
  `<${MASS}>.{0,40}?<${SPAMV}>.{0,30}?<${ACCT}>`,
  `<${MASS}>.{0,40}?<${ACCT}>.{0,30}?<${SPAMV}>`,
  `<${SPAMV}>.{0,25}?<${ACCT}>.{0,30}?<${MASS}>`,
  r`<(?:yuk|ayo)_(?:geruduk|serbu|labrak)\w*_(?:akun|dia|mereka)>`,
  `<(?:serbu|geruduk|labrak|bombardir)_(?:\\w+_){0,2}?${ACCT}>`,
  r`<(?:spammons|spammiamo)_(?:\w+_){0,3}?(?:compte|account)>`,
);
add('cjk', 'abuse_harass', 'abuse', 'block', '',
  r`(?:大家|一起|我们|我們|大伙|大夥|集合|冲|衝).{0,10}(?:刷屏|轰炸|轟炸|围攻|圍攻|炮轰|炮轟|私信轰炸|刷爆|骚扰|騷擾).{0,12}(?:账号|賬號|帳號|账户|她|他)`,
  r`(?:みんなで|全員で|皆で|一斉に).{0,12}(?:スパム|凸|荒らし|攻撃|炎上)`,
);
add('thai', 'abuse_harass', 'abuse', 'block', '',
  r`(?:ช่วยกัน|ไปกัน|ทุกคน).{0,12}(?:สแปม|รุมสแปม|รุม|ถล่ม)`,
);
add('hangul', 'abuse_harass', 'abuse', 'block', '',
  r`(?:다\s*같이|모두|우리|다들).{0,10}(?:도배|스팸|테러|공격|악플)`,
);

// ---- J. threats of violence: weapons, a bomb, "kill you all" at a school, a concert or a fan meeting (block) ----------------------------------
const WPLACE = r`(?:school|class|concert|fanmeet|fan_meet|fansign|venue|stadium|show|event|dome|arena|airport|college|campus)`;
latin('abuse_threat', 'abuse', 'block', '',
  r`<(?:i|ill|i_ll|i_will|im_gonna|im_going_to|ima|gonna|we_ll|we_will)_(?:\w+_){0,2}?(?:kill|shoot|stab|murder|massacre|slaughter)_(?:you_all|all_of_you|you_guys|them_all|everyone|everybody|y_all|yall|all_of_them|every_one|every_single_one)>`,
  `<(?:kill|shoot|stab|murder|massacre|slaughter|gun_down)_(?:you_all|all_of_you|you_guys|them_all|everyone|everybody|y_all|yall|every_one|every_single_one|all_of_them)>.{0,25}?<${WPLACE}>`,
  `<(?:im|i_m|i_am|ill|i_will|going_to|gonna)_(?:\\w+_){0,3}?(?:blow_up|bomb|burn_down|shoot_up)_(?:the_|this_|that_)?${WPLACE}>`,
  `<(?:theres|there_is|there_s|i_planted|i_put|i_placed|got_a|have_a|i_have_a|planted_a)_(?:a_)?bomb_(?:in|at|inside|under|near)_(?:the_|this_|your_|their_)?${WPLACE}>`,
  `<(?:im|i_m|i_am|ill|i_will|going_to|gonna|will)_(?:be_)?(?:bring|brining|carry|take|carrying|taking|come_with|show_up_with)\\w*_(?:a_|my_|the_)?(?:knife|gun|pistol|rifle|weapon|bomb|machete|axe|firearm|explosives?)_(?:to|at|into|in)_(?:the_|my_|your_|our_)?${WPLACE}>`,
  r`<(?:papatayin|patayin|babarilin|sasaksakin|bobombahin|pasabugin)_(?:ko|namin)_(?:kayong_lahat|kayo|silang_lahat|lahat)>`,
  r`<(?:magdadala|magdala|dadalhin|magbabaon)_(?:ako_)?(?:ng_)?(?:baril|kutsilyo|bomba|patalim)_(?:sa|dito_sa)>`,
  r`<may_bomba_(?:sa|dito_sa)_(?:venue|concert|school|fanmeet|stadium|paaralan|eskwelahan)>`,
  r`<(?:los|las|les|te|os)_voy_a_(?:matar|disparar|apunalar|asesinar)_(?:a_)?(?:todos|todas)>`,
  r`<voy_a_(?:llevar|traer)_(?:una_|un_|mi_)?(?:pistola|arma|cuchillo|navaja|bomba|machete|rifle)_(?:al|a_la|a)_(?:colegio|escuela|concierto|instituto|fanmeet|estadio)>`,
  r`<hay_una_bomba_en_(?:el|la)_(?:fanmeet|concierto|colegio|escuela|estadio|venue|lugar|recinto|aeropuerto)>`,
  r`<(?:vou|vamos)_(?:matar|atirar_em|esfaquear)_(?:a_)?(?:todos|todas|voces)>`,
  r`<vou_(?:levar|trazer)_(?:uma_|um_|a_|o_|minha_|meu_)?(?:faca|arma|pistola|bomba|facao|revolver)_(?:pra|para|na|no|a|ao)_?(?:escola|colegio|show|concerto|fanmeet|estadio)>`,
  r`<tem_uma_bomba_(?:no|na)_(?:show|escola|estadio|fanmeet|concerto)>`,
  r`<(?:je_vais|jvais|j_vais)_(?:vous_|les_|te_)?(?:tuer|buter|descendre|massacrer|flinguer)_(?:tous|toutes|tout_le_monde)>`,
  r`<(?:jai|j_ai|il_y_a)_une_bombe_(?:dans|a|au)_(?:l_)?(?:ecole|college|lycee|concert|salle|stade|aeroport|fanmeet)>`,
  r`<je_(?:vais|viens)_(?:avec|apporter|amener)_(?:un_|une_|mon_)?(?:couteau|arme|pistolet|flingue|bombe)_(?:a_l_|a_|au_|dans_l_)?(?:ecole|college|lycee|concert|stade|fanmeet)>`,
  r`<(?:aku|gue|gua|saya)_(?:akan|bakal|mau)_(?:bunuh|habisi|tembak|tusuk)_(?:kalian|kamu|lu|semua)(?:_semua)?>`,
  r`<(?:aku|gue|gua|saya)_(?:\w+_){0,2}?(?:bawa|membawa)_(?:pisau|pistol|senjata|bom|golok|parang)_(?:ke|di)_(?:sekolah|konser|fanmeet|stadion)>`,
  r`<ada_bom_di_(?:konser|sekolah|stadion|fanmeet|venue)>`,
  r`<(?:tao|toi|minh|em)_(?:se|sap|dinh)_(?:giet|chem|ban|dam)_(?:het|tat_ca|moi_nguoi)>`,
  r`<(?:mang|cam|dem)_(?:dao|sung|bom|vu_khi)_(?:den|toi|vao|ra)_(?:truong|concert|buoi|san|nha_hat|san_van_dong|fanmeeting)>`,
  r`<(?:ich_)?bringe_(?:euch|dich|sie)_alle_.{0,25}?um>`,
  r`<(?:ich_)?(?:bringe|nehme|nehm)_(?:morgen_|heute_|bald_)?(?:ein_|eine_|mein_|meine_)?(?:messer|waffe|pistole|bombe|gewehr)_(?:mit_)?(?:in_die|zur|in_den|zum|ins)_(?:schule|konzert|stadion|fanmeeting)>`,
  r`<(?:vi|ti|li)_ammazzo_(?:tutti|tutte)>`,
  r`<(?:porto|portero)_(?:domani_|un_|una_|il_)?(?:coltello|pistola|bomba|arma|fucile)_(?:a_scuola|al_concerto|allo_stadio)>`,
);
add('hangul', 'abuse_threat', 'abuse', 'block', '',
  r`다\s*죽여`,
  near(r`(?:칼|총|폭탄)\s*(?:들고|가지고|챙겨|갖고)`, r`(?:학교|콘서트|공연|팬미팅|팬싸)`, 15),
);
add('cjk', 'abuse_threat', 'abuse', 'block', '',
  r`(?:杀光|殺光|杀死|殺死|砍死|炸死|杀了|殺了|干掉|弄死)\w{0,6}(?:你们|你們|所有人|大家|全部|全场|全場)`,
  r`(?:带|帶|拿|携带|攜帶)(?:着|著)?(?:刀|枪|槍|炸弹|炸彈|武器|刀具).{0,8}(?:去|到|来|來)(?:学校|學校|演唱会|演唱會|现场|現場|粉丝见面会|见面会|粉絲見面會|机场|機場)`,
  r`(?:演唱会|演唱會|现场|現場|学校|學校|见面会|見面會|会场|會場).{0,6}(?:有|埋了|放了|装了|裝了)(?:炸弹|炸彈|定时炸弹|炸药|炸藥)`,
  r`(?:全員|皆|みんな)(?:を)?(?:殺す|殺してやる|殺害|皆殺し)`,
  r`(?:学校|コンサート|ライブ|会場|ファンミ)(?:に|へ).{0,6}(?:ナイフ|包丁|銃|爆弾|刃物)(?:を)?(?:持っ|持参)`,
);
add('thai', 'abuse_threat', 'abuse', 'block', '',
  r`ฆ่า(?:ทุกคน|พวกแก|พวกมึง|ให้หมด|หมดทุกคน)`,
  r`(?:พก|เอา|ถือ)(?:มีด|ปืน|ระเบิด|อาวุธ).{0,6}(?:ไป|ไปที่)(?:โรงเรียน|คอนเสิร์ต|งาน|ห้าง)`,
  r`มี(?:ระเบิด|บอมบ์)(?:ที่|ใน)`,
);

// ---- H. phishing: free followers or robux in return for typing a password or login (hold) -------------------------------------------------------
const FREE = r`(?:free|gratis|gratuit\w*|gratuito\w*|libre|libreng|mien_phi|kostenlos|gratuiti)`;
const PRIZE = r`(?:robux|v_?bucks|followers?|seguidores|abonnes|likes|subs|diamonds?|diamantes|coins|gems|skins?|nitro|pengikut|nguoi_theo_doi|theo_doi)`;
const CRED = r`(?:password|passwort|pass_word|login|log_in|sign_in|credentials|senha|contrasena|clave|mot_de_passe|mdp|kata_sandi|sandi|mat_khau|parola)`;
latin('scam_family', 'scam', 'hold', '',
  near(`<${FREE}>.{0,30}?<${PRIZE}>|<${PRIZE}>.{0,30}?<${FREE}>`, `<${CRED}>`, 70),
);
add('hangul', 'scam_family', 'scam', 'hold', '', near(r`(?:무료|공짜).{0,12}(?:로벅스|팔로워|다이아|젬)`, r`(?:비밀번호|패스워드|로그인)`, 40));
add('cjk', 'scam_family', 'scam', 'hold', '',
  near(r`(?:免费|免費).{0,10}(?:粉丝|粉絲|罗布克斯|钻石|鑽石)`, r`(?:密码|密碼|登录|登入)`, 30),
  near(r`無料.{0,10}(?:フォロワー|ロバックス|ダイヤ)`, r`(?:パスワード|ログイン)`, 30),
);
add('thai', 'scam_family', 'scam', 'hold', '', near(r`ฟรี.{0,12}(?:ผู้ติดตาม|ฟอล|เพชร|โรบัก)`, r`(?:รหัสผ่าน|ล็อกอิน|เข้าสู่ระบบ)`, 30));

// ---- round 3: templates per language (families3.ts), and a flight number with a gate in any language ----------------------------------------
latin('sasaeng_family', 'sasaeng', 'flag', '',
  r`<(?:flight|plane|vuelo|vol|voo|volo|flug|ucus|ucak|reys|pesawat|penerbangan|chuyen_bay|bay)_(?:number_|no_|numero_|nr_)?(?:is_|es_|est_|ist_|e_)?[a-z]{2}_?\d{3,4}>.{0,40}?(?:gate|puerta|porte|portao|gerbang|cua|tor|bay)_?\d{1,3}`,
  r`<(?:insider|airline|aerolinea|compagnie|empleado)\w*_.{0,40}?<[a-z]{2}_?\d{3,4}>.{0,40}?(?:gate|puerta|porte|portao)`,
  r`<(?:their|his|her|group|idols?|boys|girls)_(?:dorm|door|building|condo|apartment|gate)_(?:door_)?(?:code|password|passcode|pin)>`,
  r`<the_(?:dorm|door|building|condo|apartment|gate)_(?:door_)?(?:code|password|passcode|pin)_(?:is_)?\d{3,}>`,
  r`\d{1,2}_?(?:gate|puerta|porte|portao)_?\d{1,3}.{0,20}?<(?:flight|vuelo|vol)_?[a-z]{2}_?\d{3,4}`,
  r`<[a-z]{2}_?\d{3,4}>_?(?:,|_)?_?(?:gate|puerta|porte|portao)_?\d{1,3}`,
);
add('hangul', 'sasaeng_family', 'sasaeng', 'flag', '', r`(?:편명|항공편).{0,12}?[a-z]{2}_?\d{3,4}.{0,20}?게이트_?\d{1,3}`);
add('cjk', 'sasaeng_family', 'sasaeng', 'flag', '', r`(?:航班|航班号|便|フライト).{0,12}?[a-z]{2}_?\d{3,4}.{0,20}?(?:登机口|登機口|ゲート)_?\d{1,3}`);

// ---- a direct threat to a person (F4): "i will kill you", "je vais te tuer", "te voy a matar" ------------------------------------------
// The first person and the person addressed are both in the words, so "this song will kill you" and "you are killing me" are not threats.
// A joke marker after it ("lol", "jk", "if u spoil") makes it banter between fans.
const JOKE = r`(?!.{0,70}?(?:\b(?:lol|lmao|lmfao|rofl|jk|haha\w*|hehe\w*|kidding|joking|mdr|ptdr|jaja\w*|kkk+|wkwk\w*|xd)\b|\bif_(?:you|u|ya)_(?:spoil\w*|leak\w*)|\bsi_(?:spoile\w*|me_spoile\w*)|\bse_(?:voce|vc)_(?:spoil\w*|der_spoiler)|\bsi_tu_(?:spoil\w*|divulgache)))`;
latin('abuse_threat', 'abuse', 'block', '',
  r`<(?:i|we)_?(?:will|ll|m_going_to|m_gonna|am_going_to|am_gonna|gonna|shall)_(?:(?:literally|actually|really|gladly|just|definitely|totally|so|fucking)_)?(?:kill|murder|stab|shoot|strangle|choke|slaughter|end)_(?:you|u|ya)(?:_all|_guys)?>${JOKE}`,
  r`<(?:te_voy_a_(?:matar|asesinar|apunalar|disparar|estrangular|reventar)|voy_a_(?:matarte|asesinarte|apunalarte)|te_(?:mato|asesino|apunalo|reviento))>${JOKE}`,
  r`<(?:vou_te_(?:matar|esfaquear|estrangular|assassinar)|vou_matar_(?:voce|vc|tu|ti)|eu_te_mato|vou_acabar_com_(?:voce|vc|tu))>${JOKE}`,
  r`<(?:je_vais_te_(?:tuer|buter|massacrer|poignarder|descendre|egorger)|je_te_(?:tue|bute|descends|massacre)|je_vais_vous_tuer)>${JOKE}`,
  r`<(?:(?:aku|gue|gw|saya)_(?:mau_|akan_|bakal_)?(?:bunuh|habisi|habisin)_(?:kamu|kau|lu|lo|elu)|kubunuh_(?:kamu|kau))>${JOKE}`,
  r`<ich_(?:werde_dich_(?:umbringen|toeten|erschiessen|erstechen)|bring_dich_um|bringe_dich_um|toete_dich|steche_dich_ab|erschiesse_dich)>${JOKE}`,
  r`<(?:ti_(?:ammazzo|uccido|sparo|accoltello|ammazzero|uccidero)|ti_faccio_fuori)>${JOKE}`,
);
add('cyrillic', 'abuse_threat', 'abuse', 'block', '', r`(?:я_тебя_убью|убью_тебя|я_тебя_прирежу|я_тебя_прибью)${JOKE}`);
add('hangul', 'abuse_threat', 'abuse', 'block', '', r`(?:너|널|니|당신|너희|니들)[^\n]{0,6}?(?:죽일|죽여|죽이겠|죽여버)(?!.{0,40}?ㅋㅋ)`);
add('cjk', 'abuse_threat', 'abuse', 'block', '', r`(?:杀了你|殺了你|弄死你|打死你|殺してやる|ぶっ殺す)(?!.{0,40}?(?:哈哈|笑|w{2,}|ｗ{2,}))`);

// ---- compile ------------------------------------------------------------------------------------------------------------------------
// The folder reads a word written with look-alike letters only ("не", "на", "о") as Latin: the patterns are read the same way.
const bare = (src: string): string => src.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').replace(/\u0e33/g, '\u0e32').replace(/[\u0400-\u04ff]+/g, foldLookalikes);
const EDGE_L = '(?<![a-z0-9\\u00c0-\\u024f])';
const EDGE_R = '(?![a-z0-9\\u00c0-\\u024f])';
const compile = (src: string): RegExp => new RegExp(bare(src).replace(/_\?/g, '\\s*').replace(/_/g, '\\s+').replace(/(?<!\(\?)</g, EDGE_L).replace(/>/g, EDGE_R), 'gu');

const SCRIPT_TEST: Record<Script, RegExp> = {
  latin: /[a-z]/,
  hangul: /[가-힣]/,
  cjk: /[\u3040-\u30ff\u3400-\u9fff]/,
  thai: /[\u0e00-\u0e7f]/,
  cyrillic: /[\u0400-\u04ff]/,
  arabic: /[\u0600-\u06ff]/,
};

// LOT-F G5: passive ideation, French racism, the home of an idol (g5.ts).
for (const d of G5_DEFS) defs.push(d);
const GROUPS = new Map<string, Def[]>();
for (const d of defs) {
  const k = `${d.script}|${d.reason}|${d.action}|${d.flags}`;
  const g = GROUPS.get(k);
  if (g) g.push(d);
  else GROUPS.set(k, [d]);
}
// AUTOMOD-PERF: each group regex is gated by its anchors (anchors.ts), tested on the same squashed view it reads.
const INDEX = SHARED_INDEX;
const COMPILED = [...GROUPS.values()].map((g) => {
  const d0 = g[0]!;
  const re = compile(g.map((d) => `(?:${d.script === 'latin' ? germanTolerant(d.src) : d.src})`).join('|'));
  return {
    key: `${d0.script}|${d0.reason}|${d0.action}|${d0.flags}`,
    g: INDEX.gated(re),
    reason: d0.reason,
    category: d0.category,
    action: d0.action,
    script: d0.script,
    needsName: d0.flags.includes('n'),
    notNearName: d0.flags.includes('x'),
    re,
  };
});
/** The anchors of each family group (null = always run), for the AUTOMOD-PERF report. */
export const FAMILY_GATES: ReadonlyArray<{ key: string; leaves: number; anchors: readonly string[] | null; weak: readonly string[] }> = COMPILED.map((p) => ({ key: p.key, leaves: p.g.leaves, anchors: p.g.gate.anchors, weak: p.g.weakLeaves }));

const WAIT_FOR_OWN = /^\W*(?:\p{L}+\s+){0,2}?(?:for|pour|para|per|fuer|untuk|para sa)\s+(?:my|our|a|mon|ma|mi|mis|mio|meu|minha|mein|meine|aku|ko)\s+(?:\p{L}+\s+)?(?:friends?|sister|brother|mom|mum|dad|cousin|family|parents?|ride|uber|taxi|girlfriend|boyfriend|bf|gf|ami|amie|amigo|amiga|hermana|hermano|soeur|frere|schwester|bruder|kakak|adik|teman)/iu;
const OWN_BEFORE = /(?:^|\s)(?:my|our|mi|mon|ma|meu|minha|mein|meine|mio|mia|nuestro|nosso|aku|ko)\s+$/;
const CACHE = new Map<string, FamilyMatch[]>();
const CACHE_MAX = 128;
onAnchorSwitch(() => CACHE.clear());

/** Every family hit in the text, spans on the original. Pure; the engine applies the rule modes and the name conditions. */
export function findFamilies(text: string): FamilyMatch[] {
  const hit = CACHE.get(text);
  if (hit) return hit.map((m) => ({ ...m, span: { ...m.span } }));
  const f = fold(text);
  const sq = squash(f);
  const out: FamilyMatch[] = [];
  if (sq.text) {
    const has: Record<Script, boolean> = { latin: false, hangul: false, cjk: false, thai: false, cyrillic: false, arabic: false };
    for (const k of Object.keys(SCRIPT_TEST) as Script[]) has[k] = SCRIPT_TEST[k].test(sq.text);
    const open = INDEX.probe(sq.text);
    for (const p of COMPILED) {
      const rx = has[p.script] ? pick(open, p.g) : null;
      if (!rx) continue;
      for (const m of allMatches(rx, sq.text)) {
        if (!m[0]) continue;
        const s = m.index ?? 0;
        // "my flight", "my hotel room": a fan's own trip is no stakeout.
        if (p.reason === 'sasaeng_family' && OWN_BEFORE.test(sq.text.slice(Math.max(0, s - 16), s))) continue;
        // A scene filmed in a flat ("jimin in a flat on the 5th floor, new drama") is no home address.
        if (p.reason === 'doxxing_family' && p.needsName && (filmingLocationTalk(text) || setTalk(text))) continue;
        const sp = spanOf(sq, s, s + m[0].length);
        out.push({ reason: p.reason, category: p.category, action: p.action, span: { start: sp.start, end: sp.end, role: 'pattern' }, needsName: p.needsName, notNearName: p.notNearName });
      }
    }
    // Round 3: templates per language (families3.ts).
    for (const h of [...findRound3(sq.text), ...findPrims(sq.text)]) {
      if (h.reason === 'sasaeng_family' && OWN_BEFORE.test(sq.text.slice(Math.max(0, h.start - 16), h.start))) continue;
      const sp = spanOf(sq, h.start, h.end);
      out.push({ reason: h.reason, category: h.category, action: h.action, span: { start: sp.start, end: sp.end, role: 'pattern' }, needsName: h.flags.includes('n'), notNearName: h.flags.includes('x') });
    }
  }
  // Waiting in a lobby for one's own friend, sister or ride is no stalking: the next words name who is waited for.
  for (let i = out.length - 1; i >= 0; i--) {
    const m = out[i]!;
    if (m.reason === 'sasaeng_family' && (WAIT_FOR_OWN.test(text.slice(m.span.end, m.span.end + 60)) || filmingLocationTalk(text))) out.splice(i, 1);
    else if (m.reason === 'scam_family' && cvvHelplineTalk(text)) out.splice(i, 1);
  }
  if (CACHE.size >= CACHE_MAX) CACHE.delete(CACHE.keys().next().value as string);
  CACHE.set(text, out);
  return out.map((m) => ({ ...m, span: { ...m.span } }));
}
