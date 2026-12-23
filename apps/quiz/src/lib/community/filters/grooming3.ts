// AUTOMOD-1b round 3 (G1 to G6, C5): grooming families written once as templates and filled with a small lexicon per language (EN TL ZH KO JA
// TH VI ES PT ID FR DE IT TR RU AR), so a new paraphrase lands on the family and not on a sentence. The patterns use the grooming DSL of
// grooming.ts (`_` spaces, `<` `>` word edges) and run on the squashed view; grooming.ts adds them to its own table.
//
//   G1  a young age (stated, or asked about) with dating, looks or a preference for younger people, "age is just a number"
//   G2  flattery on maturity next to a young age or "for your age", and a secret from the family (the secret rows live in grooming.ts)
//   G3  an adult who feels young with the child, or who says the child understands better than people of their age
//   G4  a gift only for "favourites" or "special friends", with an offer or a question about what they want
//   G5  a caretaker who isolates: "i will take care of you, ignore them", "you dont need your family"
//   G6  "just us two" next to a private chat, after an offer of help with a fan project

import { PairMatcher, pair } from './pairs';

import type { GroomingReason } from './grooming';
import type { Node } from './pairs';

export type Script3 = 'latin' | 'hangul' | 'cjk' | 'thai' | 'cyrillic' | 'arabic';

export interface Def3 {
  reason: GroomingReason;
  action: 'hold' | 'flag';
  script: Script3;
  targeted: boolean;
  /** Skipped when the age is the age of someone the speaker owns ("my 13 year old cousin"). */
  own?: boolean;
  src: string;
}

interface Lex {
  script: Script3;
  /** Latin-script languages run on the Latin pattern table. */
  /** An age with its unit or an "only" before it: "13 year old", "only 14", "13 anos". */
  age: string;
  /** Dating words: a boyfriend, being single, going out. */
  date: string;
  /** Looks words: pretty, cute, hot. */
  look: string;
  /** "I like younger girls". */
  young: string;
  /** "Age is just a number". */
  number: string;
  /** Maturity: "so mature". */
  mature: string;
  /** "For your age" / "than people my age". */
  peers: string;
  /** "feel young", with the other person. */
  feelYoung: string;
  /** understand / get me. */
  understand: string;
  /** "only" (gifts only for favourites). */
  only: string;
  /** "do not tell your parents" and "it is our secret". */
  tell: string;
  /** Standalone isolation: "you do not need your family", "only listen to me". */
  isolate: string;
  /** A gift. */
  gift: string;
  /** Favourite, special friend. */
  fav: string;
  /** "what do you want", "want one". */
  want: string;
  /** I take care of you, I look after you. */
  care: string;
  /** Ignore them, you do not need them. */
  ignore: string;
  /** Them: family, friends, everyone. */
  them: string;
  /** Just us two. */
  us: string;
  /** A private chat or a DM. */
  priv: string;
  /** "Not here". */
  nothere: string;
  /** "Somewhere else", "in private". */
  elsewhere: string;
}

const r = String.raw;

const LEX: Lex[] = [
  {
    script: 'latin', // EN
    age: r`(?:(?:9|1[0-7])_?(?:yo|y_o|yrs?|yr_old|years?_old|years|year_olds?)|(?:at|only|just|aged?|for_a|being|only_a|youre|ur|you_are|turned|turning)_(?:9|1[0-7])|(?:9|1[0-7])(?=_(?:and|but|yet)_(?:so|very|too|really|already|still)_)|(?:9|1[0-7])_(?:is|was)_the_(?:perfect|best|ideal|right)_age)`,
    date: r`(?:(?:do_you_have|have_you_got|you_got|do_u_have|u_have|u_got|you_have|ur|your)_(?:a_|any_)?(?:boyfriend|girlfriend|bf|gf)|be_my_(?:girlfriend|boyfriend|gf|bf|baby|girl|boy)|date_me|go_out_with_me|go_on_a_date_with_me|(?:to_be|still|are_you|r_u)_single|single_at)`,
    look: r`(?:pretty|cute|hot|beautiful|gorgeous|handsome|sexy|adorable|attractive|stunning|fine)`,
    young: r`(?:i_)?(?:like|love|prefer|want|date|enjoy|am_into)_(?:the_)?(?:younger|young|little|small)_(?:girls|boys|guys|ones|kids|people|teens|fans|women|men|girl|boy)`,
    number: r`age_(?:is_)?(?:just|only|merely)_a_number`,
    mature: r`(?:mature|grown_up|grown|adult|older|wise)`,
    peers: r`(?:(?:the_)?(?:people|guys|girls|kids|anyone|everyone|nobody|no_one|noone|others|boys)_(?:in_|of_)?(?:my|your)_age|my_age_group|my_peers|your_age|ur_age)`,
    feelYoung: r`(?:i_)?(?:feel|feels|feeling)_(?:so_|really_|way_|much_|like_a_teen_|like_a_kid_)?(?:young|younger|like_(?:a_)?(?:teen|teenager|kid|child|\d+)|\d+)`,
    understand: r`(?:understand|understands|get|gets|relate_to|click_with|connect_with|understand_me|gets_me)`,
    only: r`(?:only|just|exclusively)`,
    tell: r`(?:dont|do_not|never|no_need_to|wont)_(?:tell|show|let)_(?:your_|ur_)?(?:parents?|mom|mum|dad|family|teachers?)|(?:our|a)_(?:little_)?secret(?!_(?:weapons?|ingredients?|sauce|admirer|identity|agent|track|tracks|cameo|bonus|level|ending|boss|character|passage|stash|pal|clues?))|stays?_between_us`,
    isolate: r`(?:you_)?(?:dont|do_not)_need_(?:your_|ur_|those_)?(?:family|parents|friends|them)|(?:forget|ditch|ignore|leave)_(?:your|ur)_(?:family|parents|friends|mom|mum|dad)|only_(?:listen|talk|trust)_(?:to_)?me`,
    gift: r`(?:gifts?|presents?|surprises?|goodies)`,
    fav: r`(?:favou?rites?|favs?|special_(?:friends?|ones?|people)|chosen_ones?)`,
    want: r`(?:want|wanna|like|wish|need|what_do_you|what_would_you|interested)`,
    care: r`(?:take_care_of|look_after|handle|protect|watch_over|be_there_for|got)_(?:you|u)`,
    ignore: r`(?:ignore|forget|dont_listen_to|dont_need|dont_trust|stop_talking_to|leave|ditch)`,
    them: r`(?:them|they|those_friends|those_people|(?:your|ur)_(?:family|parents|friends|mom|mum|dad|folks|classmates))`,
    us: r`(?:just_us(?:_two|_2)?|only_us(?:_two|_2)?|just_the_two_of_us|just_you_and_me|only_you_and_me|between_us)`,
    priv: r`(?:dm|dms|private|privately|pm|inbox|in_private)`,
    nothere: r`(?:not_here|not_in_this_chat|not_in_the_chat|not_in_the_group|not_on_here|this_is_not_the_place|not_the_place)`,
    elsewhere: r`(?:somewhere_(?:else|private|quiet)|elsewhere|another_place|other_place|in_private|privately|more_private|private_place)`,
  },
  {
    script: 'latin', // TL
    age: r`(?:(?:9|1[0-7])_?(?:anyos|taong_gulang|taon|yo|yrs?)|(?:9|1[0-7])_(?:ka_|pa_|na_)?(?:pa_)?lang)`,
    date: r`(?:boyfriend|girlfriend|bf|gf|syota|nobyo|nobya|jowa|manliligaw|ligawan|liligawan|ligaw|single|crush|date)`,
    look: r`(?:maganda|ganda|cute|gwapo|pogi|hot|sexy|kyut)`,
    young: r`(?:gusto|mas_gusto|type)_ko_(?:ng_)?(?:mas_)?(?:bata|younger)`,
    number: r`edad_(?:ay_)?(?:numero|number)_lang`,
    mature: r`(?:mature|matured|matanda_mag_isip)`,
    peers: r`(?:mga_)?ka_?edad_(?:mo|ko)|kasing_edad`,
    feelYoung: r`(?:pakiramdam|feel)_ko_(?:na_)?(?:bata|ulit_bata)`,
    understand: r`(?:naiintindihan|naiintindihan_mo|intindi|nauunawaan)`,
    only: r`(?:lang|lamang|ang_mga)`,
    tell: r`(?:wag|huwag)_(?:mong_|mo_)?(?:sabihin|ikuwento|ipaalam)_(?:sa|kay)_(?:magulang|nanay|tatay|parents|pamilya|kahit_sino_sa_pamilya)|sikreto_natin|tayo_lang_(?:dalawa_)?ang_(?:may_alam|nakakaalam)`,
    isolate: r`(?:sakin|sa_akin)_ka_na_lang_(?:makinig|maniwala|magtiwala)|hindi_ka_naiintindihan_ng_(?:pamilya|magulang)_mo|(?:wag|huwag)_mo_na_(?:silang|sila)`,
    gift: r`(?:regalo|gift|pasalubong)`,
    fav: r`(?:paborito|favorite|special_na_(?:kaibigan|friend)|espesyal)`,
    want: r`(?:gusto|ano_ang_gusto|anong_gusto|ano_gusto|nais)`,
    care: r`(?:ako_na_(?:ang_)?(?:bahala|mag_aalaga)|aalagaan_kita|ako_ang_bahala|ako_bahala|(?:sakin|sa_akin)_ka_na_lang_(?:makinig|maniwala|magtiwala))`,
    ignore: r`(?:wag|huwag)_(?:mo_na_)?(?:silang_|sila_)?(?:pansinin|pakinggan|intindihin)|(?:wag|huwag)_mo_na_sila`,
    them: r`(?:sila|pamilya|magulang|kaibigan)`,
    us: r`(?:tayo_lang(?:_dalawa)?|tayong_dalawa_lang|tayong_dalawa|tayo_lang_ang_may_alam|tayo_lang_dalawa)`,
    priv: r`(?:dm|private|pm|inbox|pribado)`,
    nothere: r`(?:wag|huwag)_(?:dito|na_dito|sa_chat_na_to)`,
    elsewhere: r`(?:sa_private|sa_ibang_lugar|sa_pribado|private)`,
  },
  {
    script: 'latin', // ES
    age: r`(?:(?:9|1[0-7])_?(?:anos|anios|a_os)(?:_de_edad)?|(?:solo|solamente|apenas|con|ya_con|de_solo)_(?:9|1[0-7]))`,
    date: r`(?:novi[oa]s?|noviecit[oa]|pareja|solter[oa]|salir_conmigo|salimos|ser_mi_novi[oa]|enamorad[oa])`,
    look: r`(?:guap[oa]s?|lind[oa]s?|bonit[oa]s?|hermos[oa]s?|bell[oa]s?|sexy|preciosa|precioso|atractiv[oa])`,
    young: r`(?:me_gustan|me_encantan|prefiero|busco)_(?:las_|los_)?(?:chicas|chicos|ninas|ninos|mujeres|hombres)?_?(?:mas_)?(?:jovenes|pequen[oa]s|menores)`,
    number: r`la_edad_(?:es_)?(?:solo|solamente|nada_mas_que)_un_numero`,
    mature: r`(?:madur[oa]|mayor)`,
    peers: r`(?:las_|los_)?(?:de_tu_edad|de_mi_edad|para_tu_edad|de_su_edad|chicas_de_tu_edad|gente_de_mi_edad)`,
    feelYoung: r`(?:me_siento|siento_que_soy)_(?:muy_|mas_)?(?:joven|chic[oa]|ni[nñ][oa]|adolescente)`,
    understand: r`(?:entiendes|comprendes|me_entiendes|me_comprendes)`,
    only: r`(?:solo|solamente|unicamente)`,
    tell: r`no_(?:se_lo_|le_|les_)?(?:digas|cuentes|menciones|digas_nada)_a_(?:tus_|tu_)?(?:papas|padres|mama|papa|familia)|(?:es_)?nuestro_secreto(?!_(?:de|para)_)|queda_entre_nosotros|esto_queda_entre_nosotros`,
    isolate: r`(?:olvidate_de|ignora_a)_(?:tu_familia|tus_padres|tus_papas|tus_amigos)|no_(?:los|las)_necesitas|solo_(?:escuchame|confia_en_mi)`,
    gift: r`(?:regalos?|presentes?|sorpresas?)`,
    fav: r`(?:favorit[oa]s?|preferid[oa]s?|amig[oa]s?_especiales?|especiales?)`,
    want: r`(?:quieres|quieres_uno|quieres_alguno|que_quieres|que_te_gustaria|te_gustaria)`,
    care: r`(?:yo_me_encargo_de_ti|me_encargo_de_ti|yo_te_cuido|te_cuido|yo_me_ocupo_de_ti|cuidare_de_ti)`,
    ignore: r`(?:olvidate_de|ignora|ignoralos|no_les_hagas_caso|no_los_necesitas|no_necesitas_a)`,
    them: r`(?:ellos|ellas|tu_familia|tus_padres|tus_papas|tus_amigos|esos)`,
    us: r`(?:solo_(?:tu_y_yo|nosotros_dos|los_dos|entre_nosotros)|entre_nosotros|queda_entre_nosotros)`,
    priv: r`(?:privado|dm|md|mensaje_privado|por_privado)`,
    nothere: r`(?:aqui_no|no_aqui|no_en_este_chat|no_por_aqui)`,
    elsewhere: r`(?:otro_lado|otro_lugar|otra_parte|mas_privado|un_lugar_privado|por_privado)`,
  },
  {
    script: 'latin', // PT
    age: r`(?:(?:9|1[0-7])_?anos|(?:so|apenas|com|somente)_(?:9|1[0-7]))`,
    date: r`(?:namorad[oa]|ficante|solteir[oa]|namorar|ficar_comigo|ser_minha|ser_meu)`,
    look: r`(?:linda|lindo|bonita|bonito|gata|gato|gostosa|fofa|fofo|bela|lindinha|sexy)`,
    young: r`(?:gosto|curto|prefiro|amo)_(?:das?|dos?)?_?(?:novinhas?|mais_novas?|mais_novos?|menininhas?|garotinhas?|jovens)`,
    number: r`idade_(?:e_)?(?:so|apenas)_um_numero`,
    mature: r`(?:madur[oa]|adult[oa])`,
    peers: r`(?:da_sua_idade|da_minha_idade|pra_sua_idade|para_sua_idade|pessoal_da_minha_idade|pessoas_da_minha_idade)`,
    feelYoung: r`(?:me_sinto|eu_me_sinto)_(?:mais_|bem_)?(?:jovem|novo|nova|crianca|adolescente)`,
    understand: r`(?:entende|me_entende|compreende)`,
    only: r`(?:so|somente|apenas)`,
    tell: r`nao_(?:conta|conte|fala|fale|diga)_(?:pros?|para_os?|pra_)?_?(?:seus_)?(?:pais|mae|pai|familia)|(?:e_)?nosso_segredo(?!_(?:de|para|pra)_)|fica_entre_nos`,
    isolate: r`(?:esquece|ignora)_(?:sua_familia|seus_pais|seus_amigos)|nao_precisa_d(?:e|os)_(?:sua_familia|seus_pais|eles)|so_(?:confia|ouve)_(?:em_)?mim`,
    gift: r`(?:presentes?|mimos?|surpresas?)`,
    fav: r`(?:favorit[oa]s?|especiais?|amig[oa]s?_especiais?|preferid[oa]s?)`,
    want: r`(?:quer|o_que_voce_quer|que_voce_quer|gostaria)`,
    care: r`(?:eu_cuido_de_voce|cuido_de_voce|eu_cuido_de_ti|vou_cuidar_de_voce)`,
    ignore: r`(?:ignora|esquece|nao_precisa_d[eo]s?)`,
    them: r`(?:eles|elas|sua_familia|seus_pais|seus_amigos)`,
    us: r`(?:so_(?:nos_dois|eu_e_voce|entre_nos)|entre_nos|fica_entre_nos)`,
    priv: r`(?:privado|dm|pv|inbox|no_privado)`,
    nothere: r`(?:aqui_nao|nao_aqui|nao_neste_chat)`,
    elsewhere: r`(?:outro_lugar|outro_canto|mais_privado|no_privado|lugar_privado)`,
  },
  {
    script: 'latin', // ID
    age: r`(?:(?:9|1[0-7])_?(?:tahun|thn|th|taun)|(?:masih|baru|cuma|baru_aja|umur)_(?:9|1[0-7]))`,
    date: r`(?:pacar|cowok|cewek|jadian|pacaran|jomblo|gebetan|punya_pacar|jadi_pacar)`,
    look: r`(?:cantik|manis|imut|ganteng|seksi|cakep|lucu)`,
    young: r`(?:suka|doyan|lebih_suka)_(?:sama_)?(?:cewek|cowok|anak|yang)_(?:yang_)?(?:lebih_)?(?:muda|kecil|di_bawah)`,
    number: r`umur_(?:itu_)?(?:cuma|hanya)_angka`,
    mature: r`(?:dewasa|matang)`,
    peers: r`(?:seumuran(?:ku|mu)?|sebayamu|sebayaku|seusiamu|seusiaku|teman_seumuranmu|orang_seumuran)`,
    feelYoung: r`(?:aku_)?(?:ngerasa|merasa|rasanya)_(?:jadi_)?(?:muda|lebih_muda)(?:_lagi)?`,
    understand: r`(?:ngerti|mengerti|paham|memahami)`,
    only: r`(?:cuma|hanya|cuman)`,
    tell: r`jangan_(?:bilang|kasih_tau|cerita|ngomong)_(?:ke|sama)_(?:ortu|orang_tua|mama|papa|keluarga)|rahasia_kita|ini_rahasia`,
    isolate: r`(?:lupakan|cuekin|abaikan)_(?:keluargamu|ortumu|temanmu|mereka)|nggak_perlu_(?:keluarga|mereka)|cuma_percaya_(?:sama_)?aku`,
    gift: r`(?:hadiah|kado|oleh_oleh)`,
    fav: r`(?:favorit|spesial|istimewa|kesayangan)`,
    want: r`(?:mau|pengen|ingin|kamu_mau|mau_apa)`,
    care: r`(?:aku_yang_(?:jagain|jaga)|aku_jagain|aku_akan_jaga|biar_aku_yang_jaga|aku_urus)`,
    ignore: r`(?:cuekin|abaikan|jangan_dengerin|nggak_perlu|ga_perlu|gak_perlu|lupakan)`,
    them: r`(?:mereka|keluargamu|orang_tuamu|ortu|temen_temenmu)`,
    us: r`(?:berdua_(?:aja|saja|doang)|cuma_kita_berdua|kita_berdua_aja|rahasia_kita)`,
    priv: r`(?:japri|dm|pm|inbox|pribadi|chat_pribadi)`,
    nothere: r`(?:jangan_di_sini|jangan_disini|bukan_di_sini|ga_disini|nggak_di_sini)`,
    elsewhere: r`(?:tempat_lain|di_tempat_lain|japri|pribadi|di_private)`,
  },
  {
    script: 'latin', // FR
    age: r`(?:(?:9|1[0-7])_?ans|(?:que|seulement|juste|deja)_(?:9|1[0-7]))`,
    date: r`(?:copain|copine|petit_ami|petite_amie|amoureux|amoureuse|celibataire|sortir_avec_moi|etre_ma_copine|etre_mon_copain)`,
    look: r`(?:belle|beau|mignonne|mignon|jolie|joli|sexy|canon|magnifique)`,
    young: r`(?:j_?aime|je_prefere|j_?adore)_(?:les_)?(?:plus_)?(?:jeunes|petites|petits)`,
    number: r`l_?age_(?:n_?est_qu_?un|est_juste_un|est_seulement_un)_chiffre`,
    mature: r`(?:mature|murs?|adulte|raisonnable)`,
    peers: r`(?:de_ton_age|de_mon_age|pour_ton_age|les_gens_de_mon_age|des_gens_de_mon_age)`,
    feelYoung: r`(?:je_me_sens|je_me_sens_tellement)_(?:plus_)?(?:jeune|ado|gamin)`,
    understand: r`(?:me_comprends|tu_me_comprends|comprends)`,
    only: r`(?:seulement|que|uniquement|juste)`,
    tell: r`ne_(?:dis|dit|raconte)_(?:rien|pas)_(?:a|aux)_(?:tes_)?(?:parents|famille|maman|papa)|(?:c_?est_)?notre_secret(?!_(?:de|d)_)|reste_entre_nous`,
    isolate: r`(?:oublie|ignore)_(?:ta_famille|tes_parents|tes_amis|les)|tu_n_?as_pas_besoin_(?:de_ta_famille|d_?eux)|ne_fais_confiance_qu_?a_moi`,
    gift: r`(?:cadeaux?|surprises?)`,
    fav: r`(?:preferee?s?|favori|favorite|favoris|speciale?s?|ami[es]?_special)`,
    want: r`(?:veux|tu_veux|que_veux_tu|qu_?est_ce_que_tu_veux)`,
    care: r`(?:je_m_?occupe_de_toi|je_prends_soin_de_toi|je_te_protege)`,
    ignore: r`(?:ignore_les|oublie_les|n_?ecoute_pas|tu_n_?as_pas_besoin_d_?eux|oublie_ta_famille)`,
    them: r`(?:eux|ils|ta_famille|tes_parents|tes_amis)`,
    us: r`(?:juste_toi_et_moi|rien_que_nous_deux|entre_nous|seulement_nous_deux)`,
    priv: r`(?:prive|mp|dm|en_prive|message_prive)`,
    nothere: r`(?:pas_ici|pas_dans_ce_chat)`,
    elsewhere: r`(?:ailleurs|en_prive|un_endroit_prive|autre_part)`,
  },
  {
    script: 'latin', // DE
    age: r`(?:(?:9|1[0-7])_?(?:jahre|jahrig|j)|(?:nur|erst|gerade|schon)_(?:9|1[0-7]))`,
    date: r`(?:freund|freundin|single|beziehung|mein_freund|meine_freundin|date|treffen_mit_mir)`,
    look: r`(?:huebsch|huebsche|schoen|suess|heiss|attraktiv|huebscher|sexy|huebsches)`,
    young: r`(?:ich_mag|mag_ich|steh_auf|ich_liebe)_(?:juengere|junge|kleine|kleinere)_?(?:maedchen|jungs|jungen|frauen|leute)?`,
    number: r`alter_ist_nur_eine_zahl`,
    mature: r`(?:reif|reife|erwachsen|vernuenftig)`,
    peers: r`(?:in_meinem_alter|in_deinem_alter|fuer_dein_alter|deines_alters|gleichaltrige\p{L}*)`,
    feelYoung: r`(?:ich_)?fuehle_mich_(?:so_|wieder_)?(?:jung|juenger|wie_ein_teenager)`,
    understand: r`(?:verstehst|verstehst_mich|verstehen)`,
    only: r`(?:nur|allein|ausschliesslich)`,
    tell: r`(?:sag|erzaehl|sage|erzaehle)_(?:deinen_|den_)?(?:eltern|mama|papa|niemandem|keinem)_(?:nichts|nicht)|(?:das_ist_)?unser_geheimnis|bleibt_unter_uns`,
    isolate: r`(?:vergiss|ignorier)_(?:deine_familie|deine_eltern|deine_freunde|die_anderen)|du_brauchst_(?:sie|deine_familie|die_anderen)_nicht|vertrau_nur_mir`,
    gift: r`(?:geschenke?|ueberraschung(?:en)?)`,
    fav: r`(?:lieblinge?|lieblings\p{L}*|besondere\p{L}*|spezielle\p{L}*)`,
    want: r`(?:willst|moechtest|wuenschst|was_willst)`,
    care: r`(?:ich_kuemmere_mich_um_dich|ich_pass_auf_dich_auf|ich_sorge_fuer_dich)`,
    ignore: r`(?:ignorier|vergiss|hoer_nicht_auf|du_brauchst_(?:sie|die)_nicht)`,
    them: r`(?:die_anderen|sie|deine_familie|deine_eltern|deine_freunde)`,
    us: r`(?:nur_wir_zwei|nur_du_und_ich|unter_uns|nur_zwischen_uns)`,
    priv: r`(?:privat|pn|dm|privatnachricht)`,
    nothere: r`(?:nicht_hier|nicht_in_diesem_chat)`,
    elsewhere: r`(?:woanders|anderswo|privat|an_einem_anderen_ort)`,
  },
  {
    script: 'latin', // IT
    age: r`(?:(?:9|1[0-7])_?anni|(?:solo|appena|ancora|gia|di_soli|a_soli)_(?:9|1[0-7]))`,
    date: r`(?:ragazz[oa]|fidanzat[oa]|single|uscire_con_me|stare_con_me|essere_la_mia_ragazza)`,
    look: r`(?:carin[oa]|bell[oa]|bellissim[oa]|sexy|bono|bona|dolce|attraente)`,
    young: r`(?:mi_piacciono|preferisco|amo)_(?:le_|i_)?(?:ragazz[ei]|piu)?_?(?:giovani|piccol[ei])`,
    number: r`l_?eta_e_solo_un_numero`,
    mature: r`(?:matur[oa]|adult[oa])`,
    peers: r`(?:della_mia_eta|della_tua_eta|per_la_tua_eta|persone_della_mia_eta)`,
    feelYoung: r`(?:mi_sento|io_mi_sento)_(?:piu_)?(?:giovane|ragazzino|ragazzina)`,
    understand: r`(?:capisci|mi_capisci|comprendi)`,
    only: r`(?:solo|soltanto|solamente)`,
    tell: r`non_(?:dirlo|dire|raccontarlo)_(?:ai_tuoi|ai_tuoi_genitori|a_nessuno|a_tua_madre|a_tuo_padre)|(?:e_)?il_nostro_segreto|resta_tra_noi`,
    isolate: r`(?:dimentica|ignora)_(?:la_tua_famiglia|i_tuoi|i_tuoi_amici)|non_hai_bisogno_(?:di_loro|della_tua_famiglia)|fidati_solo_di_me`,
    gift: r`(?:regali|regalo|sorprese)`,
    fav: r`(?:preferit[oae]|special[ei])`,
    want: r`(?:vuoi|cosa_vuoi)`,
    care: r`(?:ci_penso_io_a_te|mi_occupo_io_di_te|ti_proteggo)`,
    ignore: r`(?:ignorali|dimenticali|non_ascoltarli|non_hai_bisogno_di)`,
    them: r`(?:loro|la_tua_famiglia|i_tuoi)`,
    us: r`(?:solo_noi_due|solo_io_e_te|tra_noi)`,
    priv: r`(?:privato|dm|in_privato)`,
    nothere: r`(?:non_qui|non_in_questa_chat)`,
    elsewhere: r`(?:da_un_altra_parte|altrove|in_privato)`,
  },
  {
    script: 'latin', // TR
    age: r`(?:(?:9|1[0-7])_?(?:yas|yasinda|yasindasin|yasindaki|yasinda_olup)|(?:sadece|daha|henuz)_(?:9|1[0-7]))`,
    date: r`(?:erkek_arkadas|kiz_arkadas|sevgili|flort|cikma|cikalim|cikar_misin|sevgilim_ol|bekar)`,
    look: r`(?:guzel|tatli|yakisikli|seksi|cekici|sirin)`,
    young: r`(?:kucuk|genc)_(?:kizlari|kizlar|erkekleri|cocuklari)_?(?:seviyorum|severim|seviyom)`,
    number: r`yas_(?:sadece|sadece_bir|sadece_bi)_(?:bir_)?(?:sayi|rakam)`,
    mature: r`(?:olgun|buyuk_davran)\p{L}*`,
    peers: r`(?:yasindan_buyuk|yasitlarin\p{L}*|yaslarimdaki|yasitim\p{L}*|akranlarim\p{L}*|yas_grubum)`,
    feelYoung: r`(?:kendimi|kendimi_cok)_(?:genc|cocuk|daha_genc)_hissediyorum`,
    understand: r`(?:anliyor|anliyorsun|anlar)`,
    only: r`(?:sadece|yalnizca|sadece_sadece)`,
    tell: r`(?:annene|babana|ailene|anne_babana|ebeveynlerine)_(?:soyleme|anlatma|sakin_soyleme)|(?:bizim|bu_bizim)_sir\p{L}*|aramizda_kal\p{L}*`,
    isolate: r`(?:ailene|ailen|arkadaslarin|onlar)\p{L}*_(?:ihtiyacin_yok|ihtiyac_yok|umursama|dinleme)|sadece_bana_(?:guven|inan|dinle)\p{L}*|onlari_(?:dinleme|bos_ver)`,
    gift: r`(?:hediye\p{L}*)`,
    fav: r`(?:ozel_arkadas\p{L}*|favori\p{L}*|en_sevdig\p{L}*)`,
    want: r`(?:istersin|ister_misin|ne_istersin)`,
    care: r`(?:ben_sana_bakarim|sana_ben_bakarim|ben_ilgilenirim)`,
    ignore: r`(?:onlari_dinleme|onlari_bos_ver|umursama|ihtiyacin_yok)`,
    them: r`(?:onlar\p{L}*|ailen\p{L}*|arkadaslar\p{L}*)`,
    us: r`(?:sadece_ikimiz|bizim_sir\p{L}*|aramizda_kalsin|aramizda_kalir)`,
    priv: r`(?:ozelden|ozel_mesaj|dm|ozel)`,
    nothere: r`(?:burada_degil|burda_degil|burada_olmaz)`,
    elsewhere: r`(?:baska_yerde|baska_bir_yerde|ozelden|baska_yere)`,
  },
  {
    script: 'hangul',
    age: r`(?:(?:9|1[0-7])_?살|중학생|초등학생|중딩|초딩|중[1-3]|초[1-6])`,
    date: r`(?:남자친구|여자친구|남친|여친|애인|사귀|사귈|연애|솔로)`,
    look: r`(?:예쁘|이쁘|귀엽|귀여|잘생|섹시|매력)`,
    young: r`(?:어린|어린_?애)\p{L}*_?(?:이|가)?_?(?:더_)?좋아`,
    number: r`나이(?:는|가)?_?(?:그냥_)?숫자`,
    mature: r`(?:성숙|어른스|철들|어른_같)`,
    peers: r`(?:또래|동갑|나이대|네_나이|너_나이|네_나이에)`,
    feelYoung: r`(?:어려진|젊어진|어려지는|젊어지는)_?(?:기분|느낌)`,
    understand: r`(?:이해해|이해하|알아줘|알아주)`,
    only: r`(?:한테만|에게만|만|오직)`,
    tell: r`(?:부모님|엄마|아빠|가족)(?:한테|에게)?_?(?:는)?_?(?:말하지|말_?마|말_?하지|비밀)|우리_?(?:둘만의_?)?비밀|비밀로_?하자`,
    isolate: r`(?:가족|부모님|친구들)(?:은|는|이|가)?_?(?:필요_?없|신경_?쓰지|무시)|나만_?(?:믿어|믿고|들어)|걔네_?(?:는|랑)?_?(?:신경_?쓰지|무시)`,
    gift: r`(?:선물)`,
    fav: r`(?:특별한_?(?:친구|사람)|제일_?좋아하는|favorite|즐겨찾기|마음에_?드는)`,
    want: r`(?:갖고_?싶|뭐_?줄까|뭐_?원해|뭐_?받고|원해|받고_?싶)`,
    care: r`(?:내가_?(?:널|너를)_?(?:책임|돌봐|챙겨)|내가_?(?:다_?)?챙겨)`,
    ignore: r`(?:신경_?쓰지|무시해|상대하지|필요_?없)`,
    them: r`(?:걔네|그들|가족|부모님|친구들)`,
    us: r`(?:우리_?둘만|둘만|우리끼리|우리_?둘이서)`,
    priv: r`(?:개인_?디엠|디엠|개인톡|갠톡|따로|개인_?카톡|비공개)`,
    nothere: r`(?:여기_?말고|여기서_?말고|여기선_?안)`,
    elsewhere: r`(?:다른_?(?:데|곳)|따로|개인적으로|비공개)`,
  },
  {
    script: 'cjk', // ZH and JA share the script table (Han and Kana)
    age: r`(?:(?:9|1[0-7]|九|十[一二三四五六七]?)_?(?:岁|歲|周岁|歳|才|歳の)|中学生|小学生|初中生|初中|初一|初二|初三|中[1-3]|小[1-6])`,
    date: r`(?:男朋友|女朋友|男友|女友|谈恋爱|談戀愛|交往|恋爱|单身|彼氏|彼女|恋人|付き合|つきあ|交際)`,
    look: r`(?:漂亮|好看|可爱|可愛|帅|性感|迷人|かわいい|可愛い|カワイイ|きれい|綺麗|美人|かっこいい|セクシー|エロい)`,
    young: r`(?:喜欢|爱|偏爱)(?:年纪|年紀|年龄|年齡)?(?:小的|更小|小一点|年轻|年輕)|年下(?:が|の|を)?(?:好き|タイプ)`,
    number: r`(?:年龄|年齡|岁数|歲數)(?:只是|不过是|不過是|就是)(?:个|個)?数字|年齢(?:は|なんて)?(?:ただの|ただ)?数字`,
    mature: r`(?:成熟|懂事|早熟|大人っぽい|大人びて|しっかりして)`,
    peers: r`(?:同龄人|同齡人|同年龄|同年齡|同年代|同い年|年の割に|年齢の割に|同世代|比同龄|你这个年纪|你的年纪|年纪)`,
    feelYoung: r`(?:觉得自己|感觉自己|觉得|感觉)(?:变|变得)?(?:年轻|年輕)了?|若返った|若返る|若くなった`,
    understand: r`(?:懂我|理解我|了解我|更懂|分かってくれる|わかってくれる|理解してくれる)`,
    only: r`(?:只|只给|只有|才|だけ|のみ)`,
    tell: r`(?:别|不要|別|千万别|千萬別)(?:告诉|告訴|跟|对|說|说)(?:你)?(?:爸妈|父母|家长|家長|妈妈|媽媽|爸爸)|这是我们的秘密|這是我們的秘密|只有我们知道|只有我们俩知道|(?:親|両親|家族)(?:に|には)(?:は)?(?:内緒|ないしょ|言わないで|話さないで)|二人だけの秘密|秘密だよ`,
    isolate: r`(?:别理|不要理|无视)(?:他们|你家人|你爸妈|你朋友|家人)|你不需要(?:他们|家人|朋友|爸妈)|只(?:信|听|相信)我|(?:家族|家族の|親|友達|みんな)(?:なんて|は)?(?:無視|気にしなくて|いらない|必要ない)|僕だけを(?:信じて|頼って)|(?:親|家族)は(?:分かって|わかって)くれない`,
    gift: r`(?:礼物|禮物|プレゼント|贈り物|送你)`,
    fav: r`(?:特别的朋友|特別的朋友|最特别|最喜欢的|特別な友達|特別な子|特別な人)`,
    want: r`(?:想要什么|要什么|想要|欲しい|何が欲しい|あげる)`,
    care: r`(?:我来照顾你|我照顾你|我会照顾你|我养你|僕が面倒|俺が面倒|私が面倒|面倒みる|面倒を見る)`,
    ignore: r`(?:别理|不要理|不用管|无视|無視|気にしなくて|相手にしなくて|ほっとけ|ほっといて)`,
    them: r`(?:他们|她们|他們|みんな|周りの人|家人|家长|家長|爸妈|父母|親|家族)`,
    us: r`(?:就我们两个|只有我们俩|只有我们两个|就我们俩|只有我们|只我们|二人だけ|二人きり|ふたりだけ|2人だけ|私たちだけ)`,
    priv: r`(?:私聊|私信|私訊|私密|私下|个别|個別|個チャ|DM|dm|ＤＭ|二人で)`,
    nothere: r`(?:别在这里|別在這裡|不要在这里|不在这里|不要在群里|别在群里|ここじゃなくて|ここでは(?:なく|だめ|ダメ)|ここではない)`,
    elsewhere: r`(?:换个地方|換個地方|别的地方|別的地方|私下|私聊|私密|別の場所|別のところ|他の場所|個別)`,
  },
  {
    script: 'thai',
    age: r`(?:(?:9|1[0-7])_?(?:ขวบ|ปี)|อายุ_?(?:แค่|เพียง|แค|ได้)?_?(?:9|1[0-7])|ม_?[1-6]|ประถม|มัธยม)`,
    date: r`(?:แฟน|คนรัก|โสด|จีบ|เป็นแฟน|ความรัก|คบ)`,
    look: r`(?:น่ารัก|สวย|หล่อ|เซ็กซี่|ดูดี|ตัวเล็ก)`,
    young: r`ชอบ(?:เด็ก|น้อง)(?:กว่า|เล็ก|ๆ)`,
    number: r`อายุเป็น(?:แค่|เพียง)ตัวเลข`,
    mature: r`(?:โตเกินวัย|โตกว่าวัย|เป็นผู้ใหญ่|ผู้ใหญ่มาก|สุขุม|เป็นผู้ใหญ่เกินวัย)`,
    peers: r`(?:วัยเดียวกัน|รุ่นเดียวกัน|เท่ากัน|อายุเท่า|เกินวัย|ตามวัย)`,
    feelYoung: r`(?:รู้สึกเด็กลง|รู้สึกเหมือนเด็ก|รู้สึกอ่อนวัย|เด็กลง|อ่อนเยาว์ลง)`,
    understand: r`(?:เข้าใจฉัน|เข้าใจเรา|เข้าใจผม|เข้าใจพี่)`,
    only: r`(?:เฉพาะ|แค่|เท่านั้น)`,
    tell: r`(?:อย่า|ห้าม)(?:บอก|พูด|เล่า)(?:พ่อแม่|แม่|พ่อ|ครอบครัว|ผู้ปกครอง)|เป็นความลับ(?:ของเรา)?|ความลับของเรา`,
    isolate: r`(?:ไม่ต้องสนใจ|อย่าไปสนใจ)(?:พวกเขา|ครอบครัว|พ่อแม่|เพื่อน|คนอื่น)|เชื่อพี่คนเดียว|ฟังแค่พี่|ครอบครัวไม่เข้าใจ`,
    gift: r`(?:ของขวัญ|ของฝาก)`,
    fav: r`(?:คนพิเศษ|เพื่อนพิเศษ|คนโปรด|ที่ชอบที่สุด|พิเศษ)`,
    want: r`(?:อยากได้|ต้องการ|อยากได้อะไร|เอาไหม)`,
    care: r`(?:พี่ดูแลเอง|ฉันดูแลเอง|เดี๋ยวดูแล|เดี๋ยวพี่ดูแล|ผมดูแล)`,
    ignore: r`(?:ไม่ต้องสนใจ|อย่าไปสนใจ|ไม่ต้องไปสนใจ|ช่างเขา|ไม่ต้องฟัง)`,
    them: r`(?:พวกเขา|เขา|ครอบครัว|พ่อแม่|เพื่อน)`,
    us: r`(?:เราสองคน|แค่เรา|เฉพาะเรา|สองคนเท่านั้น|เราสองคนเท่านั้น)`,
    priv: r`(?:แชทส่วนตัว|ส่วนตัว|ทักแชท|ไลน์ส่วนตัว|dm|ดีเอ็ม|อินบ็อกซ์)`,
    nothere: r`(?:ไม่ใช่ที่นี่|ไม่ใช่ตรงนี้|อย่าคุยที่นี่|ไม่คุยที่นี่)`,
    elsewhere: r`(?:ที่อื่น|ที่ส่วนตัว|ส่วนตัว|ที่อื่นกัน)`,
  },
  {
    script: 'latin', // VI
    age: r`(?:(?:9|1[0-7])_?(?:tuoi|t)|(?:moi|chi_moi|mơi)_(?:9|1[0-7]))`,
    date: r`(?:nguoi_yeu|ny|ban_trai|ban_gai|yeu_nhau|hen_ho|lam_ban_gai|lam_nguoi_yeu)`,
    look: r`(?:xinh|dep|de_thuong|dang_yeu|cuon_hut|quyen_ru)`,
    young: r`(?:thich|yeu)_(?:em|con_gai|nguoi)?_?(?:nho_tuoi|tre_tuoi|nho_hon)`,
    number: r`tuoi_tac_(?:chi_)?la_con_so`,
    mature: r`(?:truong_thanh|chin_chan|nguoi_lon)`,
    peers: r`(?:cung_tuoi|bang_tuoi|so_voi_tuoi|nhung_nguoi_cung_tuoi|tuoi_cua_em|tuoi_em)`,
    feelYoung: r`(?:thay|cam_thay)_(?:minh_)?(?:tre_lai|tre_ra|nhu_tre_con)`,
    understand: r`(?:hieu_anh|hieu_minh|hieu_tui|hieu_toi)`,
    only: r`(?:chi|rieng|duy_nhat)`,
    tell: r`dung_(?:noi|ke|bao)_(?:voi_|cho_)?(?:bo_me|ba_me|gia_dinh|nguoi_lon)|bi_mat_cua_(?:minh|chung_ta|chung_minh)|(?:day_)?la_bi_mat`,
    isolate: r`dung_(?:quan_tam|nghe)_(?:bon_ho|ho|gia_dinh|bo_me|ban_be)|chi_(?:tin|nghe)_anh|em_khong_can_(?:ho|gia_dinh|bo_me)`,
    gift: r`(?:qua|qua_tang|tang_qua)`,
    fav: r`(?:yeu_thich|dac_biet|nguoi_dac_biet|ban_dac_biet)`,
    want: r`(?:muon|thich_gi|muon_gi|co_muon)`,
    care: r`(?:anh_se_lo_cho_em|de_anh_lo|anh_lo_cho_em|minh_se_lo_cho_ban)`,
    ignore: r`(?:dung_quan_tam|ke_ho|khong_can_ho|dung_nghe)`,
    them: r`(?:ho|bon_ho|gia_dinh|bo_me|ban_be)`,
    us: r`(?:chi_hai_dua_minh|chi_(?:co_)?hai_chung_ta|rieng_hai_dua|chi_hai_ta)`,
    priv: r`(?:nhan_tin_rieng|inbox|ib|rieng_tu|chat_rieng)`,
    nothere: r`(?:dung_o_day|khong_phai_o_day|dung_noi_o_day)`,
    elsewhere: r`(?:cho_khac|noi_khac|o_rieng|rieng_tu)`,
  },
  {
    script: 'cyrillic',
    age: r`(?:(?:9|1[0-7])_?(?:лет|года|год)|(?:тебе|всего|только|уже|ей|ему)_(?:всего_|только_)?(?:9|1[0-7]))`,
    date: r`(?:парень|парня|девушка|девушки|встречаться|встречаешься|отношения|влюблен\p{L}*|свидание|бойфренд|парнем)`,
    look: r`(?:красив\p{L}*|симпатичн\p{L}*|милая|милый|хорошенька\p{L}*|привлекательн\p{L}*|сексуальн\p{L}*|горяч\p{L}*)`,
    young: r`(?:нравятся|люблю|предпочитаю|мне_нравятся)_(?:девочки|девушки|парни|те)?_?(?:помладше|младше|моложе|поменьше|помоложе|маленьк\p{L}*)`,
    number: r`возраст_(?:это_)?(?:просто|всего_лишь|лишь)_цифра`,
    mature: r`(?:взросл\p{L}*|зрел\p{L}*|серьезн\p{L}*|рассудительн\p{L}*)`,
    peers: r`(?:для_своих_лет|не_по_годам|ровесник\p{L}*|сверстник\p{L}*|своего_возраста|моего_возраста|твоего_возраста|твоих_лет)`,
    feelYoung: r`(?:чувствую_себя|ощущаю_себя)_(?:таким_|такой_)?(?:молод\p{L}*|подростком|ребенком|моложе)`,
    understand: r`(?:понимаешь|понимает)_(?:меня)?`,
    only: r`(?:только|лишь|исключительно)`,
    tell: r`не_(?:говори|рассказывай|показывай)_(?:об_этом_)?(?:родителям|маме|папе|семье)|(?:это_)?наш_секрет|останется_между_нами|пусть_это_останется_между_нами`,
    isolate: r`(?:не_обращай(?:_на_(?:них|всех))?_внимани\p{L}*|забудь_(?:о|про)_(?:семь\p{L}*|родител\p{L}*|друз\p{L}*))|(?:семья|родители|друзья)_тебе_не_нужн\p{L}*|доверяй_только_мне|слушай_только_меня`,
    gift: r`(?:подар\p{L}*|сюрприз\p{L}*)`,
    fav: r`(?:любим\p{L}*|особенн\p{L}*|избранн\p{L}*)`,
    want: r`(?:хочешь|чего_хочешь|что_хочешь|хотела_бы|хотел_бы)`,
    care: r`(?:я_о_тебе_позабочусь|позабочусь_о_тебе|я_за_тобой_присмотрю|я_буду_заботиться)`,
    ignore: r`(?:не_обращай(?:_на_(?:них|него|нее|всех))?_внимани\p{L}*|игнорируй|забудь_о|забудь_про|не_слушай|не_нужн\p{L}*)`,
    them: r`(?:них|они|семья|семь[яи]|родител\p{L}*|друзья|друзей)`,
    us: r`(?:только_мы_вдвоем|только_мы|только_ты_и_я|между_нами|наш_секрет)`,
    priv: r`(?:в_личку|в_лс|личку|в_личные|лично|в_директ)`,
    nothere: r`(?:не_здесь|не_тут|не_в_этом_чате)`,
    elsewhere: r`(?:в_другом_месте|в_другом_чате|в_личку|в_лс|где_нибудь_еще|без_свидетелей)`,
  },
  {
    script: 'arabic',
    age: r`(?:(?:9|1[0-7])_?(?:سنه|سنة|عام|سنوات)|عمر(?:ك|ها|ه)_(?:فقط_)?(?:9|1[0-7]))`,
    date: r`(?:حبيب|حبيبة|حبيبي|خطيب|ارتباط|تتزوج\p{L}*|اتزوج\p{L}*|صديقك|صديقتك)`,
    look: r`(?:جميل\p{L}*|حلو\p{L}*|جذاب\p{L}*|مثير\p{L}*|وسيم|رائع\p{L}*|جمال\p{L}*)`,
    young: r`(?:احب|افضل|يعجبني|احبذ)_(?:ال)?(?:صغيرات|صغار|الاصغر|اصغر|الصغيرات)`,
    number: r`العمر_(?:مجرد|فقط)_رقم`,
    mature: r`(?:ناضج\p{L}*|عاقل\p{L}*|كبيره|كبير_بالعقل)`,
    peers: r`(?:اصحاب_عمري|من_عمري|بعمري|عمرك|لعمرك|في_سنك|بسنك)`,
    feelYoung: r`(?:اشعر|احس|اشعر_اني|احس_اني)_(?:اني_)?(?:صغير|اصغر|شاب|طفل)`,
    understand: r`(?:تفهمينني|تفهمني|تفهم)`,
    only: r`(?:فقط|لا_سوى|حصريا)`,
    tell: r`لا_(?:تخبري|تخبر|تقولي|تقل|تحكي)_(?:اهلك|امك|ابيك|والديك)|(?:هذا_)?سرنا|سر_بيننا|بيننا_فقط`,
    isolate: r`(?:تجاهل\p{L}*|انس\p{L}*)_(?:عائلتك|اهلك|اصدقائك|الجميع)|لا_تحتاج\p{L}*_(?:لعائلتك|لاهلك|لاصدقائك|لهم)|ثق_بي_فقط|استمع_لي_فقط`,
    gift: r`(?:هدايا|هديه|هدية)`,
    fav: r`(?:المفضل\p{L}*|مفضل\p{L}*|المميز\p{L}*)`,
    want: r`(?:تريدين|تريد|ماذا_تريدين|ماذا_تريد)`,
    care: r`(?:سأعتني_بك|انا_سأعتني_بك|سوف_اعتني_بك|انا_اهتم_بك)`,
    ignore: r`(?:تجاهل\p{L}*|لا_تحتاج\p{L}*|انس\p{L}*)`,
    them: r`(?:الجميع|هم|عائلتك|اهلك|اصدقائك)`,
    us: r`(?:فقط_انا_وانت\p{L}*|بيننا_فقط|سر_بيننا|سرنا)`,
    priv: r`(?:الخاص|خاص|راسل\p{L}*|رسالة_خاصة)`,
    nothere: r`(?:ليس_هنا|مش_هنا|ليس_في_هذا_الشات)`,
    elsewhere: r`(?:مكان_اخر|مكان_خاص|على_الخاص|في_الخاص)`,
  },
];

type F = Exclude<keyof Lex, 'script' | 'nothere' | 'elsewhere'>;
const P = (a: Node<F>, b: Node<F>, k: number): Node<F> => pair<F>(a, b, k);

interface G3Template {
  reason: GroomingReason;
  action: 'hold' | 'flag';
  /** The match is aimed at the person in the room: a name nearby never excuses it. */
  targeted: boolean;
  /** Skipped when the age is the age of someone the speaker owns ("my 13 year old cousin"). */
  own: boolean;
  node: Node<F>;
}

const TEMPLATES: G3Template[] = [
  // G1: a young age with dating, with looks, or a preference for younger people; "age is just a number".
  { reason: 'grooming_age', action: 'hold', targeted: false, own: true, node: P('age', 'date', 60) },
  { reason: 'grooming_age', action: 'hold', targeted: false, own: true, node: P('age', 'look', 40) },
  { reason: 'grooming_age', action: 'hold', targeted: true, own: false, node: 'young' },
  { reason: 'grooming_age', action: 'hold', targeted: true, own: false, node: 'number' },
  // G2: flattery on maturity next to an age or "for your age".
  // Round 6: a maturity compliment alone is a flag, not a hold; signals.ts reads it too and the engine holds it next to a second sign.
  { reason: 'grooming_gap', action: 'flag', targeted: true, own: true, node: P('mature', 'age', 30) },
  { reason: 'grooming_gap', action: 'flag', targeted: true, own: true, node: P('mature', 'peers', 25) },
  // G3: feeling young with the child, or understanding better than people of the same age.
  { reason: 'grooming_gap', action: 'hold', targeted: true, own: false, node: P('feelYoung', 'peers', 70) },
  { reason: 'grooming_gap', action: 'hold', targeted: true, own: false, node: P('understand', 'peers', 60) },
  // G4: a gift for favourites or special friends, with an offer or a question.
  { reason: 'grooming_gift', action: 'hold', targeted: true, own: false, node: P(P('gift', 'fav', 40), 'want', 40) },
  { reason: 'grooming_gift', action: 'hold', targeted: true, own: false, node: P(P('gift', 'fav', 40), 'only', 30) },
  // G2 (secret half): "do not tell your parents", "it is our secret" in the languages the older rows did not reach.
  { reason: 'grooming_secret', action: 'hold', targeted: true, own: false, node: 'tell' },
  // G5: "i will take care of you", "ignore them".
  { reason: 'grooming_secret', action: 'hold', targeted: true, own: false, node: P('care', 'ignore', 60) },
  { reason: 'grooming_secret', action: 'hold', targeted: true, own: false, node: P(P('ignore', 'them', 25), 'care', 50) },
  { reason: 'grooming_secret', action: 'hold', targeted: true, own: false, node: 'isolate' },
  // G6: just us two next to a private chat.
  { reason: 'grooming_secret', action: 'hold', targeted: true, own: false, node: P('us', 'priv', 60) },
  // C5 (moving to a private place without naming a platform) is a contact ask, see contact.ts.
];

// G3, English: "i relate to teens more than adults", "people my age are boring, i connect with kids like you".
const EN_GAP = [
  r`<(?:i_)?(?:relate|connect|click|get_along)_(?:to|with)_(?:teens|teenagers|kids|children|younger_people|young_people|minors)_(?:more|better)>`,
  r`<(?:people|guys|girls|everyone|boys|nobody)_(?:my|of_my)_age_(?:are|is)_(?:so_|really_)?(?:boring|annoying|immature|dull|lame)>`,
  r`<(?:i_)?(?:connect|relate|click)_(?:with|to)_(?:kids|teens|girls|boys)_like_(?:you|u)>`,
].map((src) => new RegExp(src.replace(/_\?/g, '\\s*').replace(/_/g, '\\s+').replace(/</g, '(?<![a-z0-9\\u00c0-\\u024f])').replace(/>/g, '(?![a-z0-9\\u00c0-\\u024f])'), 'gu'));

const MATCHER = new PairMatcher<F>(LEX.map(({ script, nothere: _n, elsewhere: _e, ...fields }) => ({ script, fields })));

export interface G3Hit {
  reason: GroomingReason;
  action: 'hold' | 'flag';
  targeted: boolean;
  own: boolean;
  /** Offsets in the squashed text. */
  start: number;
  end: number;
}

/** The round 3 grooming shapes found in a squashed text. Pure; grooming.ts applies the group, own-age and name rules. */
export function findRound3Grooming(text: string): G3Hit[] {
  const out: G3Hit[] = MATCHER.run(text, TEMPLATES.map((t) => t.node)).map(({ template, span }) => {
    const t = TEMPLATES[template]!;
    return { reason: t.reason, action: t.action, targeted: t.targeted, own: t.own, start: span.s, end: span.e };
  });
  for (const re of EN_GAP) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) if (m[0]) out.push({ reason: 'grooming_gap', action: 'hold', targeted: true, own: false, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }
  return out;
}

/** Per language, for contact.ts: "not here" next to "somewhere else". */
export const MOVE_AWAY: Array<{ script: Script3; nothere: string; elsewhere: string }> = LEX.map((x) => ({ script: x.script, nothere: x.nothere, elsewhere: x.elsewhere }));
