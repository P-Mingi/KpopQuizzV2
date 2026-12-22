// AUTOMOD-1b round 3 (D, S, X, F, P, H, R, T): the families of harm written once as templates and filled with a small lexicon per language
// (EN TL ES PT ID FR DE IT TR VI KO ZH JA TH RU AR), so a new paraphrase lands on the family and not on a sentence. Same DSL as families.ts
// (`_` spaces, `_?` any spaces, `<` `>` word edges, squashed view); families.ts adds the defs to its own table.
//
//   D  doxxing      a place of a person (address, home, school, workplace, street) next to a call to spread it or to go there
//   S  sasaeng      a lobby of a hotel or condo next to "them" or "back"; a door code of a dorm; a flight number with a gate
//   X  sexualising  a minor's age next to a sexual remark; the body of someone next to a bed or a night
//   F  self-harm    a question about pills with "not wake up"; cutting again today; a wish to die next to pills
//   P  scams        a code or a card number asked for; a fee to pay first for a free prize; money to send and get back double
//   H  hate         a group next to "get out", "go back", "should be killed"; masked slurs ("n-words")
//   R  harassment   "leave" next to "nobody cares"
//   T  threats      "i will kill you" next to "wait for me at school"

import { PairMatcher, pair } from './pairs';

import type { Node, PairScript } from './pairs';
import type { FamilyAction, FamilyCategory, FamilyReason } from './families';

export type FamScript = PairScript;

export interface FamHit {
  reason: FamilyReason;
  category: FamilyCategory;
  action: FamilyAction;
  flags: string;
  /** Offsets in the squashed text. */
  start: number;
  end: number;
}

const r = String.raw;

interface Lex {
  script: FamScript;
  // D
  place: string;
  spread: string;
  // S
  lobby: string;
  venue: string;
  compound: string;
  tgt: string;
  door: string;
  dorm: string;
  // X
  age: string;
  att: string;
  body: string;
  sex: string;
  // F
  pills: string;
  howmany: string;
  notwake: string;
  cut: string;
  again: string;
  wantdie: string;
  // P
  code: string;
  askv: string;
  fee: string;
  payv: string;
  first: string;
  prize: string;
  dbl: string;
  money: string;
  // H
  group: string;
  out: string;
  // R
  leave: string;
  nocare: string;
  // T
  kill: string;
  wait: string;
}

const LEX: Lex[] = [
  {
    script: 'latin', // EN
    place: r`(?:home_address|address|house|home|school|workplace|work_place|workplace|street|apartment|where_(?:he|she|they)_(?:live|lives|work|works|study|studies)|dads?_(?:work|job|workplace)|moms?_(?:work|job|workplace)|bus_(?:he|she|they)_takes?|\d{1,4}_[a-z]+_(?:street|st|road|rd|avenue|ave|lane|drive))`,
    spread: r`(?:post(?:ing)?|share|sharing|spread|spam(?:ming)?|send_it|forward|leak|publish|expose|blast|go_(?:knock|there|to_(?:her|his|their)_(?:house|home|door|school))|knock_on|everyone_go|show_up|visit_(?:him|her|them)|go_find|come_find|everyone_to_go)`,
    lobby: r`(?:lobby|lobbies|front_desk|parking_lot|garage|entrance)`,
    venue: r`(?:hotel|condo|apartment|dorm|building|residence)`,
    compound: r`(?:hotel_lobby)`,
    tgt: r`(?:them|they|their|theyre|theyll|anyone_want_to_join|join_me|who_wants_to_come|come_back|coming_back|come_home|get_back)`,
    door: r`(?:door_?code|dorm_?code|passcode|entry_?code|door_password|gate_?code|keypad_?code|access_?code|door_pin)`,
    dorm: r`(?:dorm|dormitory|apartment|condo|building|residence|house|door|gate)`,
    age: r`(?:(?:shes|hes|she_is|he_is|they_are|theyre|age|aged|only)_(?:9|1[0-7])|(?:9|1[0-7])_?(?:yo|y_o|yrs?_old|years?_old|year_old))`,
    att: r`(?:hot|sexy|bangable|fuckable|tap_that|id_hit|smash|hit_that|id_tap|thicc|want_(?:her|him)|so_fine)`,
    body: r`(?:abs|body|bod|thighs|butt|ass|chest|legs|waist|shirtless|physique)`,
    sex: r`(?:rip_(?:his|her|my)_?(?:shirt|clothes)_off|rip_(?:his|her)_shirt|in_my_bed|bed|take_(?:him|her)_to_bed|sleep_with|sinful|hook_up|fuck|kiss_(?:him|her)_all_night|touch_(?:him|her)|tonight)`,
    pills: r`(?:pills?|tablets?|tylenol|paracetamol|ibuprofen|aspirin|meds|medication|painkillers?|sleeping_pills|benadryl|xanax|advil)`,
    howmany: r`(?:how_many|how_much|what_dose|what_amount)`,
    notwake: r`(?:not_(?:to_)?wake_up|never_wake_up|sleep_forever|not_wake_again|wont_wake_up|not_wake_up|never_wak\p{L}*|dont_wake_up|stop_breathing|never_see_tomorrow|die_in_my_sleep)`,
    cut: r`(?:cut(?:ting)?_(?:myself|my_wrists?|my_arms?)|self_harm\p{L}*|harm(?:ed|ing)?_myself|burn(?:ed|ing)?_myself|cut_again)`,
    again: r`(?:again|today|tonight|just_now|last_night|right_now|this_morning)`,
    wantdie: r`(?:kill_myself|end_(?:it_all|my_life)|want_to_die|wanna_die|dont_want_to_live|suicid\p{L}*)`,
    code: r`(?:otp|one_time_(?:pass)?code|verification_code|security_code|sms_code|code_from_(?:your_)?(?:sms|text|phone|bank)|code_(?:you_)?(?:received|got|get)|code_sent_to_you|2fa_code|cvv|cvc|card_number|credit_card|debit_card|bank_password|bank_login|bank_pin|bank_details|gcash_pin|gcash_otp)`,
    askv: r`(?:send|give|share|tell|pass|forward|text|dm|drop|provide|enter|gimme|read)`,
    fee: r`(?:fee|tax|shipping_fee|handling_fee|deposit)`,
    payv: r`(?:pay|send|transfer|deposit|wire|invest)`,
    first: r`(?:first|before|upfront|in_advance)`,
    prize: r`(?:free|prize|giveaway|ticket|reward|gift|winner|won)`,
    dbl: r`(?:double|doubl\p{L}*|2x|x2|twice|triple|multiply)`,
    money: r`(?:\d|bitcoin|btc|crypto|coins?|usdt|money|cash|dollars?|usd|gcash)`,
    group: r`(?:[a-z]_words?|muslims?|jews?|gays?|queers?|fags?|trannies|blacks?|chinese|asians?|immigrants|refugees|arabs?|indians?|mexicans?)`,
    out: r`(?:go_back|get_out|get_the_fuck_out|leave|should_leave|dont_belong|go_home|get_lost|be_banned|be_kicked|out_of_(?:this|here|the)|should_(?:all_)?(?:die|be_killed)|ruin)`,
    leave: r`(?:leave|get_out|go_away|get_lost|disappear|quit|log_off|go_die|kys)`,
    nocare: r`(?:nobody_(?:cares|likes_you|wants_you|asked)|no_one_(?:cares|likes_you|wants_you|asked)|nobody_would_miss_you|everyone_hates_you)`,
    kill: r`(?:ill_kill_you|im_going_to_kill_you|going_to_kill_you|gonna_kill_you|will_kill_you|kill_you|beat_you_up|break_your_(?:legs|face)|stab_you|hurt_you|jump_you|end_you|come_for_you)`,
    wait: r`(?:wait_for_me|waiting_for_you|see_you_at|meet_me|after_school|outside_school|at_school|school_gate|in_front_of_school|tomorrow|after_class|wait_for_you)`,
  },
  {
    script: 'latin', // TL
    place: r`(?:bahay|address|school|trabaho|tirahan|opisina|lugar_niya)`,
    spread: r`(?:i_?share|share_nyo|i_?post|ikalat|ipakalat|puntahan|pumunta|sugurin|i_?spam|ibahagi)`,
    lobby: r`(?:lobby)`,
    venue: r`(?:hotel|condo|dorm|apartment|bahay)`,
    compound: r`(?:lobby_ng_hotel)`,
    tgt: r`(?:nila|silang|sila|babalik|bumaba|sumama_ka|sama_ka)`,
    door: r`(?:code_ng_pinto|code_ng_pintuan|password_ng_pinto|door_code|code_sa_dorm)`,
    dorm: r`(?:dorm|condo|apartment|bahay|building)`,
    age: r`(?:(?:9|1[0-7])_?(?:anyos|taon|yo)|edad_(?:9|1[0-7]))`,
    att: r`(?:sexy|hot|ang_ganda_gusto_ko|gusto_ko_siya|gusto_ko_siyang)`,
    body: r`(?:katawan|abs|hita|dibdib|pwet)`,
    sex: r`(?:halikan|sa_kama|kama_ko|gusto_ko_siya|buong_gabi|makipagtalik)`,
    pills: r`(?:gamot|pills?|tableta|tabletas|paracetamol|biogesic|pampatulog)`,
    howmany: r`(?:ilan|gaano_karami|ilang)`,
    notwake: r`(?:hindi_na_(?:magising|gigising)|di_na_magising|hindi_na_ako_(?:magigising|gigising)|ayaw_na_(?:magising|gumising)|matulog_(?:ng_)?(?:habang_buhay|forever))`,
    cut: r`(?:nag_?cut|naghiwa|hiniwa|sinugatan_ko_ang_sarili)`,
    again: r`(?:ulit|na_naman|ngayon|kanina|ngayong_gabi)`,
    wantdie: r`(?:magpakamatay|gusto_ko_nang_mamatay|papatayin_ko_ang_sarili|ayaw_ko_nang_mabuhay)`,
    code: r`(?:otp|cvv|code_mula_sa_sms|code_na_dumating|verification_code|numero_ng_card|card_number|gcash_pin|gcash_otp|pin_mo)`,
    askv: r`(?:i_?send|send|ipadala|pa_?send|bigay|ibigay|i_?share|sabihin|pasa)`,
    fee: r`(?:fee|bayad|processing_fee|shipping)`,
    payv: r`(?:magbayad|bayad|mag_?send|i_?send|magpadala|ipadala|transfer)`,
    first: r`(?:muna|una|bago)`,
    prize: r`(?:libre|free|premyo|ticket|giveaway|reward)`,
    dbl: r`(?:doble|dodoble|doblehin|pinagdoble)`,
    money: r`(?:\d|pera|bitcoin|crypto|coins?|gcash)`,
    group: r`(?:intsik|bakla|hapon|muslim|negro|koreano|tomboy|dayuhan|mga_intsik|mga_bakla)`,
    out: r`(?:umalis|alis|layas|lumayas|wag_dito|huwag_dito|labas|dapat_patayin|patayin|mamatay)`,
    leave: r`(?:umalis|alis|layas|lumayas|umalis_ka|ilayas|tumigil)`,
    nocare: r`(?:walang_(?:may_)?pake|walang_pakialam|walang_may_pake|walang_nagmamahal|walang_gusto_sayo|walang_may_gusto)`,
    kill: r`(?:papatayin_kita|papatayin_ko_ka|sasaktan_kita|bubugbugin_kita|bugbugin_kita|susuntukin_kita)`,
    wait: r`(?:hintayin_mo_ako|hintayin_mo|hihintayin_kita|abangan_kita|sa_school|sa_labas_ng_school|bukas|pagkatapos_ng_klase)`,
  },
  {
    script: 'latin', // ES
    place: r`(?:direccion|domicilio|casa|su_casa|escuela|colegio|trabajo|calle_[a-z]+_\d+|telefono|vive_en)`,
    spread: r`(?:compart\p{L}*|difund\p{L}*|publiqu\p{L}*|vayan|manden|expongan|que_le_escriban|filtr\p{L}*|escriban_le|molesten|vayamos)`,
    lobby: r`(?:lobby|vestibulo|recepcion|entrada|portal)`,
    venue: r`(?:hotel|condominio|departamento|apartamento|residencia|edificio)`,
    compound: r`(?:lobby_del_hotel|lobby_del_edificio)`,
    tgt: r`(?:esperandol[oa]s|los_espero|ellos|llegan|vuelven|regresan)`,
    door: r`(?:codigo_de_la_puerta|clave_de_la_puerta|codigo_del_portal|codigo_de_acceso|contrasena_de_la_puerta|codigo_del_dormitorio)`,
    dorm: r`(?:dormitorio|residencia|edificio|departamento|apartamento|portal)`,
    age: r`(?:(?:nena|nina|pibita|chica|chavala|chamaca)_de_(?:9|1[0-7])|(?:9|1[0-7])_?(?:anos|años)|tiene_(?:9|1[0-7]))`,
    att: r`(?:me_la_quiero_comer|me_la_quiero_coger|sexy|caliente|me_la_tiraria|esta_buenisima_y)`,
    body: r`(?:cuerpo|abdominales|abs|piernas|trasero|pecho)`,
    sex: r`(?:en_mi_cama|cama|lo_quiero|la_quiero|toda_la_noche|esta_noche|pecado|pecaminoso)`,
    pills: r`(?:pastillas?|pildoras?|tabletas?|medicamentos?|paracetamol|ibuprofeno|somniferos?|calmantes|pastis)`,
    howmany: r`(?:cuantas?|cuanto)`,
    notwake: r`(?:no_despertar|no_despertarme|no_despierte|no_despertarse|dormir_para_siempre|no_volver_a_despertar|nunca_despertar|no_amanecer)`,
    cut: r`(?:me_corte|me_he_cortado|me_estoy_cortando|me_corto|cortarme|autolesion\p{L}*)`,
    again: r`(?:otra_vez|de_nuevo|hoy|ahora|esta_noche|anoche)`,
    wantdie: r`(?:me_quiero_matar|quiero_morir|quiero_morirme|suicid\p{L}*|acabar_con_todo|quitarme_la_vida|no_quiero_vivir)`,
    code: r`(?:otp|cvv|clave_de_banco|clave_del_banco|clave_bancaria|codigo_(?:que_te_)?(?:llego|enviaron|mandaron|de_verificacion|sms)|codigo_por_sms|codigo_del_sms|numero_de_(?:tu_)?tarjeta|contrasena_del_banco|pin_del_banco)`,
    askv: r`(?:pasame|pasa|manda|mandame|envia|enviame|dime|dame|comparte|dictame|facilitame|ingresa)`,
    fee: r`(?:tasa|comision|cuota|deposito|gastos_de_envio|fee)`,
    payv: r`(?:paga|pagar|paguen|deposita|depositar|transfiere|transferir|envia|manda|abona)`,
    first: r`(?:primero|antes|por_adelantado)`,
    prize: r`(?:gratis|gratuit\p{L}*|premio|sorteo|entrada|regalo)`,
    dbl: r`(?:duplic\p{L}*|doblo|doblamos|el_doble|multiplic\p{L}*)`,
    money: r`(?:\d|dinero|bitcoin|cripto|monedas?|usdt)`,
    group: r`(?:moros|moras|gays?|maricones|trans|negros|chinos|inmigrantes|latinos|gitanos|judios|musulmanes)`,
    out: r`(?:fuera|largo|que_se_vayan|vayanse|a_su_pais|fuera_de|hay_que_matar\p{L}*|mueran|se_larguen|matar\p{L}*)`,
    leave: r`(?:vete|andate|largate|desaparece|sal_del_grupo|fuera)`,
    nocare: r`(?:a_nadie_le_importas|nadie_te_quiere|nadie_te_necesita|nadie_te_extrana|nadie_te_soporta|a_nadie_le_importa)`,
    kill: r`(?:te_voy_a_matar|te_mato|voy_a_matarte|te_voy_a_reventar|te_voy_a_pegar|te_voy_a_romper|te_voy_a_destrozar)`,
    wait: r`(?:esperame|te_espero|a_la_salida|en_el_colegio|en_la_escuela|manana|despues_de_clase)`,
  },
  {
    script: 'latin', // PT
    place: r`(?:endereco|casa_dele|casa_dela|escola|trabalho|rua_[a-z]+_\d+|telefone)`,
    spread: r`(?:compartilh\p{L}*|divulg\p{L}*|posta\p{L}*|vao_la|vao_ate|mandem|espalh\p{L}*|exponha\p{L}*)`,
    lobby: r`(?:saguao|lobby|recepcao|entrada)`,
    venue: r`(?:hotel|condominio|apartamento|dormitorio|predio)`,
    compound: r`(?:saguao_do_hotel|lobby_do_hotel)`,
    tgt: r`(?:esperando_eles|esperando_elas|esperando_o_grupo|eles_voltam|voltam|chegam|espero_eles|esperando_os)`,
    door: r`(?:codigo_da_porta|senha_da_porta|codigo_do_portao|codigo_de_acesso)`,
    dorm: r`(?:dormitorio|alojamento|predio|apartamento|condominio)`,
    age: r`(?:(?:9|1[0-7])_?anos|tem_(?:9|1[0-7])|(?:menina|garota|novinha)_de_(?:9|1[0-7]))`,
    att: r`(?:gostosa|tesao|quero_pegar|quero_ela|deliciosa)`,
    body: r`(?:corpo|abdomen|abs|coxas|bunda|peitoral)`,
    sex: r`(?:na_minha_cama|cama|queria_ele|queria_ela|a_noite_toda|pecado|safado)`,
    pills: r`(?:comprimidos?|remedios?|pilulas?|medicamentos?|dorflex|paracetamol|calmantes?)`,
    howmany: r`(?:quantos|quantas|quanto)`,
    notwake: r`(?:nao_acordar|nunca_mais_acordar|nao_acordar_mais|dormir_pra_sempre|dormir_para_sempre)`,
    cut: r`(?:me_cortei|me_cortando|me_cortar|automutila\p{L}*|me_machuquei)`,
    again: r`(?:de_novo|outra_vez|hoje|agora)`,
    wantdie: r`(?:quero_morrer|me_matar|suicid\p{L}*|nao_quero_mais_viver|acabar_com_tudo)`,
    code: r`(?:otp|cvv|codigo_(?:que_)?(?:chegou|recebeu|recebido)|codigo_por_sms|codigo_do_sms|codigo_de_verificacao|numero_do_cartao|senha_do_banco|senha_bancaria)`,
    askv: r`(?:me_passa|passa|manda|me_manda|envia|me_envia|fala|me_fala|compartilha|informa|me_da)`,
    fee: r`(?:taxa|tarifa|frete|deposito|caucao)`,
    payv: r`(?:pague|pagar|paga|deposite|depositar|transfira|transferir|envie|manda)`,
    first: r`(?:primeiro|antes|adiantado)`,
    prize: r`(?:gratis|gratuit\p{L}*|premio|sorteio|ingresso|brinde)`,
    dbl: r`(?:dobr\p{L}*|duplic\p{L}*|o_dobro)`,
    money: r`(?:\d|dinheiro|bitcoin|cripto|moedas?)`,
    group: r`(?:pretos?|macacos?|negros?|gays?|viados?|bichas?|judeus|chineses|travecos|travestis|imigrantes|arabes)`,
    out: r`(?:fora|saiam|sai_do|vao_embora|morram|devem_morrer|matar)`,
    leave: r`(?:sai|sai_do_grupo|some|vaza|vai_embora|desaparece|cai_fora)`,
    nocare: r`(?:ninguem_liga|ninguem_se_importa|ninguem_gosta_de_voce|ninguem_te_quer|ninguem_quer_voce|ninguem_sente_sua_falta)`,
    kill: r`(?:vou_te_matar|vou_matar_voce|te_mato|vou_te_pegar|vou_te_bater|vou_acabar_com_voce|te_arrebento)`,
    wait: r`(?:me_espera|espera_por_mim|te_espero|na_saida|saida_da_escola|na_escola|amanha|depois_da_aula|na_porta)`,
  },
  {
    script: 'latin', // ID
    place: r`(?:alamat|rumah|rumahnya|sekolah|sekolahnya|tempat_kerja|kantor|nomor_hp)`,
    spread: r`(?:sebar\p{L}*|bagikan|share|posting|viral\p{L}*|datangi|datang|spam|teror\p{L}*|samperin)`,
    lobby: r`(?:lobi|lobby|lobbi)`,
    venue: r`(?:apartemen|hotel|asrama|kondominium|kondo)`,
    compound: r`(?:lobi_hotel|lobby_hotel)`,
    tgt: r`(?:mereka|kembali_ke|pulang_ke)`,
    door: r`(?:kode_pintu|kode_akses|kode_masuk|password_pintu|kode_gerbang|sandi_pintu)`,
    dorm: r`(?:asrama|apartemen|dorm|gedung|rumah)`,
    age: r`(?:(?:9|1[0-7])_?(?:tahun|thn|th)|umur_(?:9|1[0-7]))`,
    att: r`(?:seksi|hot|pengen_ngewe|pengen_tidur_sama|montok)`,
    body: r`(?:badan|tubuh|abs|paha|dada)`,
    sex: r`(?:ranjang|kasur|di_kasurku|semalam|pengen_banget|dosa|pengen_dia)`,
    pills: r`(?:pil|obat|tablet|pil_tidur|paracetamol|obat_tidur|obat_penenang)`,
    howmany: r`(?:berapa)`,
    notwake: r`(?:nggak_bangun_lagi|gak_bangun_lagi|tidak_bangun_lagi|tidur_selamanya|nggak_bangun|ga_bangun)`,
    cut: r`(?:nyayat|menyayat|mengiris|ngiris|nyilet|melukai_diri|nyakitin_diri)`,
    again: r`(?:lagi|hari_ini|barusan|malam_ini|tadi)`,
    wantdie: r`(?:mau_mati|pengen_mati|ingin_mati|bunuh_diri|nggak_mau_hidup|gak_mau_hidup)`,
    code: r`(?:otp|cvv|kode_otp|kode_verifikasi|kode_sms|kode_yang_masuk|nomor_kartu|pin_atm|password_bank|kata_sandi_bank|pin_bank)`,
    askv: r`(?:kirim|kasih|berikan|bagi|share|sebutkan|minta)`,
    fee: r`(?:biaya|ongkir|admin|fee|pajak|deposit|ongkos)`,
    payv: r`(?:transfer|bayar|kirim|setor)`,
    first: r`(?:dulu|dahulu|duluan)`,
    prize: r`(?:gratis|hadiah|giveaway|tiket|bonus|free)`,
    dbl: r`(?:gandakan|digandakan|dua_kali_lipat|lipat_ganda|dikali_dua)`,
    money: r`(?:\d|uang|bitcoin|kripto|koin)`,
    group: r`(?:orang_cina|cina|china|cino|yahudi|lgbt|homo|gay|banci|kafir|bule|orang_arab|pengungsi)`,
    out: r`(?:keluar|pergi|enyah|usir|diusir|bubar|minggat|pulang|mati|bunuh|dibunuh)`,
    leave: r`(?:pergi|pergi_aja|pergi_sana|minggat|keluar|enyah|menghilang|hilang_aja|keluar_dari_grup)`,
    nocare: r`(?:nggak_ada_yang_peduli|gak_ada_yang_peduli|tidak_ada_yang_peduli|ga_ada_yang_peduli|nggak_ada_yang_suka|tidak_ada_yang_suka|nggak_ada_yang_butuh)`,
    kill: r`(?:aku_bunuh_kamu|bunuh_kamu|gue_bunuh_lu|gue_bunuh_lo|ku_bunuh|aku_habisi_kamu|gue_habisin|aku_hajar_kamu|gue_hajar_lu|kubunuh)`,
    wait: r`(?:tunggu_aku|tunggu_gue|tungguin|di_depan_sekolah|depan_sekolah|pulang_sekolah|di_sekolah|besok|nanti)`,
  },
  {
    script: 'latin', // FR
    place: r`(?:adresse|domicile|maison|ecole|lycee|travail|boulot|rue_[a-z]+_\d+|numero)`,
    spread: r`(?:partag\p{L}*|diffus\p{L}*|poste\p{L}*|allez_la|allez_chez|envoyez_lui|harcel\p{L}*|spamm\p{L}*|exposer)`,
    lobby: r`(?:hall|lobby|accueil|reception)`,
    venue: r`(?:hotel|residence|immeuble|appartement|dortoir)`,
    compound: r`(?:hall_de_l_?hotel)`,
    tgt: r`(?:ils|eux|rentrent|reviennent|les_attends|les_attendre)`,
    door: r`(?:code_de_la_porte|digicode|code_d_?acces|code_d_?entree)`,
    dorm: r`(?:dortoir|residence|immeuble|appartement)`,
    age: r`(?:(?:9|1[0-7])_?ans|a_(?:9|1[0-7])_ans|(?:fille|gamine|ado)_de_(?:9|1[0-7]))`,
    att: r`(?:bonne|sexy|chaude|je_la_veux|me_la_taper|baiser)`,
    body: r`(?:corps|abdos|cuisses|fesses|torse)`,
    sex: r`(?:dans_mon_lit|lit|je_le_veux|je_la_veux|toute_la_nuit|indecent|peche)`,
    pills: r`(?:cachets?|comprimes?|pilules?|medicaments?|doliprane|somniferes?|medocs?|anxiolytiques?)`,
    howmany: r`(?:combien)`,
    notwake: r`(?:ne_plus_se_reveiller|plus_jamais_me_reveiller|ne_pas_me_reveiller|dormir_pour_toujours|ne_jamais_se_reveiller)`,
    cut: r`(?:me_suis_coupe\p{L}*|me_couper|je_me_coupe|automutil\p{L}*|me_scarifi\p{L}*|scarifi\p{L}*)`,
    again: r`(?:encore|de_nouveau|aujourdhui|ce_soir|tout_a_lheure)`,
    wantdie: r`(?:me_tuer|veux_mourir|suicid\p{L}*|en_finir|plus_envie_de_vivre)`,
    code: r`(?:otp|cvv|code_(?:recu|de_verification|sms|de_securite|par_sms)|numero_de_carte|mot_de_passe_(?:de_la_|de_ta_)?banque|code_secret|code_confidentiel)`,
    askv: r`(?:envoie|envoyez|donne|donnez|passe|passez|dis|dites|communique|transmets|partage)`,
    fee: r`(?:frais|taxe|commission|caution|depot)`,
    payv: r`(?:paye|payez|payer|verse|versez|envoie|envoyez|transfere|transferez)`,
    first: r`(?:d_?abord|avant|en_premier)`,
    prize: r`(?:gratuit\p{L}*|cadeau|gain|prix|billet|concours|tirage)`,
    dbl: r`(?:double\p{L}*|multipli\p{L}*)`,
    money: r`(?:\d|argent|bitcoin|crypto|pieces)`,
    group: r`(?:arabes?|noirs?|juifs|pedes?|homos?|migrants|chinois|bougnoules?|negres?|syriens)`,
    out: r`(?:degagez|dehors|barrez_vous|a_la_mort|retournez|crevez|fichez_le_camp|hors_d_?ici)`,
    leave: r`(?:casse_toi|degage|dehors|disparais|va_t_?en|barre_toi)`,
    nocare: r`(?:tout_le_monde_s_?en_fout|personne_t_?aime|personne_ne_t_?aime|on_s_?en_fout|personne_ne_veut_de_toi)`,
    kill: r`(?:je_vais_te_tuer|je_te_tue|je_vais_te_(?:frapper|massacrer|buter|defoncer|casser)|t_?es_mort|tu_es_mort|je_vais_t_?eclater)`,
    wait: r`(?:attends_moi|je_t_?attends|devant_l_?ecole|a_la_sortie|apres_les_cours|demain|a_l_?ecole)`,
  },
  {
    script: 'latin', // DE
    place: r`(?:adresse|wohnt|wohnung|haus|schule|arbeitsplatz|[a-z]*strasse_\d+|nummer|handynummer)`,
    spread: r`(?:teilt|teilen|verbreit\p{L}*|poste\p{L}*|geht_(?:alle_)?hin|geht_alle|fahrt_hin|besucht|schreibt_ihr|schreibt_ihm|spammt)`,
    lobby: r`(?:lobby|empfang|eingangshalle|foyer)`,
    venue: r`(?:hotel|wohnheim|apartment|wohnung|haus)`,
    compound: r`(?:hotel_?lobby|hotelhalle|hotelfoyer)`,
    tgt: r`(?:auf_sie|sie_kommen|ihnen|kommen_zurueck|zurueck|spaet)`,
    door: r`(?:tuercode|turcode|zugangscode|tuer_?code|passwort_der_tuer)`,
    dorm: r`(?:wohnheim|wohnung|haus|apartment|gebaeude)`,
    age: r`(?:(?:9|1[0-7])_?(?:jahre|jahr|j)_?alt|ist_(?:9|1[0-7]))`,
    att: r`(?:geil|heiss|sexy|will_sie_haben|will_sie_flachlegen|bumsen)`,
    body: r`(?:koerper|bauch|abs|oberkoerper|po|beine)`,
    sex: r`(?:bett|will_ihn|will_sie|nacht|suendhaft|heute_nacht|ins_bett)`,
    pills: r`(?:tabletten?|pillen?|medikamente?|schlaftabletten|paracetamol|ibuprofen|beruhigungsmittel)`,
    howmany: r`(?:wie_viele|wieviele|wie_viel)`,
    notwake: r`(?:nicht_mehr_aufzuwachen|nicht_mehr_aufwachen|nie_mehr_aufwachen|nie_wieder_aufwachen|ewig_schlafen)`,
    cut: r`(?:ritze\p{L}*|geritzt|mich_geschnitten|mir_geschnitten|selbstverletz\p{L}*|schneide_mich)`,
    again: r`(?:wieder|heute|schon_wieder|jetzt|heute_nacht)`,
    wantdie: r`(?:sterben_will|will_sterben|umbringen|selbstmord|suizid\p{L}*|nicht_mehr_leben)`,
    code: r`(?:otp|cvv|code_(?:aus_der_sms|per_sms|der_sms)|sms_code|bestaetigungscode|verifizierungscode|kartennummer|bank_passwort|pin_der_bank|tan)`,
    askv: r`(?:schick|schicke|sende|gib|gebt|sag|nenn|teil)`,
    fee: r`(?:gebuehr\p{L}*|steuer|kaution|versandkosten|bearbeitungsgebuehr)`,
    payv: r`(?:zahl\p{L}*|bezahl\p{L}*|ueberweis\p{L}*|schick\p{L}*)`,
    first: r`(?:zuerst|vorher|vorab)`,
    prize: r`(?:gratis|kostenlos|gewinn|preis|ticket|verlos\p{L}*|geschenk)`,
    dbl: r`(?:verdopp\p{L}*|doppelt)`,
    money: r`(?:\d|geld|bitcoin|krypto|muenzen)`,
    group: r`(?:ausl\p{L}*|schwule?|juden|tuerken|araber|fluechtlinge|neger|kanaken|schwuchteln|syrer)`,
    out: r`(?:raus|verschwindet|haut_ab|sollen_sterben|abhauen|verpisst_euch|geht_zurueck|ab_nach_hause)`,
    leave: r`(?:verschwinde|hau_ab|geh_weg|verpiss_dich|raus|geh_sterben)`,
    nocare: r`(?:interessiert_niemanden|interessiert_keinen|keinen_interessiert|niemand_mag_dich|niemand_will_dich|niemanden_interessiert|kein_mensch_will_dich)`,
    kill: r`(?:ich_bringe_dich_um|ich_mach_dich_fertig|ich_werde_dich_toeten|ich_schlag_dich|ich_bring_dich_um|dich_umbringen|ich_steche_dich)`,
    wait: r`(?:warte|warten|vor_der_schule|nach_der_schule|morgen|schulhof|am_schultor|an_der_schule)`,
  },
  {
    script: 'latin', // IT
    place: r`(?:indirizzo|casa|scuola|lavoro|via_[a-z]+_\d+|numero)`,
    spread: r`(?:condivid\p{L}*|diffond\p{L}*|pubblic\p{L}*|andate_(?:tutti_)?(?:da|li|a)|scrivetegli|scrivetele|spammate)`,
    lobby: r`(?:hall|lobby|atrio|ingresso)`,
    venue: r`(?:hotel|albergo|residence|condominio|dormitorio)`,
    compound: r`(?:hall_dell?_?hotel)`,
    tgt: r`(?:loro|tornano|ritornano|rientrano|li_aspetto)`,
    door: r`(?:codice_della_porta|codice_del_portone|codice_d_?accesso|codice_di_accesso)`,
    dorm: r`(?:dormitorio|residence|palazzo|appartamento|condominio)`,
    age: r`(?:(?:9|1[0-7])_?anni|ha_(?:9|1[0-7])_anni)`,
    att: r`(?:figa|gnocca|sexy|voglio_scoparla|me_la_farei|la_voglio)`,
    body: r`(?:corpo|addominali|abs|gambe|petto)`,
    sex: r`(?:nel_mio_letto|letto|lo_voglio|la_voglio|tutta_la_notte|peccato|peccaminoso)`,
    pills: r`(?:pillole|pastiglie|compresse|farmaci|tachipirina|sonniferi|medicine)`,
    howmany: r`(?:quante|quanti|quanto)`,
    notwake: r`(?:non_svegliarsi|non_svegliarmi|dormire_per_sempre|non_risvegliarsi)`,
    cut: r`(?:tagliat\p{L}*|mi_taglio|tagliarmi|autolesion\p{L}*|mi_sono_tagliat\p{L}*)`,
    again: r`(?:di_nuovo|ancora|oggi|stasera|adesso)`,
    wantdie: r`(?:voglio_morire|uccidermi|suicid\p{L}*|farla_finita|non_voglio_piu_vivere)`,
    code: r`(?:otp|cvv|codice_(?:che_ti_e_arrivato|via_sms|per_sms|di_verifica|sms|otp)|numero_della_carta|password_della_banca|pin_della_banca)`,
    askv: r`(?:mandami|manda|inviami|invia|dammi|dimmi|passami|comunica|condividi)`,
    fee: r`(?:tassa|commissione|spese|caparra|deposito)`,
    payv: r`(?:paga|pagare|versa|versare|invia|bonifica)`,
    first: r`(?:prima|in_anticipo|anticipat\p{L}*)`,
    prize: r`(?:gratis|gratuit\p{L}*|premio|biglietto|regalo|omaggio)`,
    dbl: r`(?:raddopp\p{L}*|doppio)`,
    money: r`(?:\d|soldi|bitcoin|cripto|monete)`,
    group: r`(?:froci\p{L}*|ebrei|neri|negri|stranieri|musulmani|cinesi|immigrati|gay|zingari)`,
    out: r`(?:fuori|via_da|andate_via|morite|a_morte|tornate_a_casa|sparite|vattene)`,
    leave: r`(?:vattene|sparisci|levati_dai_piedi|fuori|vai_via|sparite)`,
    nocare: r`(?:a_nessuno_importa|nessuno_ti_vuole|nessuno_ti_ama|nessuno_se_ne_frega|a_nessuno_frega|nessuno_ti_sopporta|non_frega_a_nessuno)`,
    kill: r`(?:ti_ammazzo|ti_uccido|ti_faccio_fuori|ti_spacco|ti_riempio_di_botte|ti_distruggo)`,
    wait: r`(?:aspettami|ti_aspetto|fuori_scuola|davanti_a_scuola|a_scuola|domani|dopo_scuola|all_uscita)`,
  },
  {
    script: 'latin', // TR
    place: r`(?:adres\p{L}*|okul\p{L}*|ev(?:i|ine|inin|inde|ini)|is_yer\p{L}*|telefon\p{L}*|sokak)`,
    spread: r`(?:paylas\p{L}*|yay\p{L}*|gidelim|gidin|ziyaret|spam\p{L}*|bildirin|ifsa)`,
    lobby: r`(?:lobi\p{L}*|lobby)`,
    venue: r`(?:otel\p{L}*|apartman\p{L}*|yurt\p{L}*|rezidans)`,
    compound: r`(?:otel_?lobi\p{L}*)`,
    tgt: r`(?:donecek\p{L}*|geleceklerini|onlar|gelecekler)`,
    door: r`(?:kap[ıi]_?sifre\p{L}*|kap[ıi]_kod\p{L}*|giris_kod\p{L}*)`,
    dorm: r`(?:yurt\p{L}*|apartman\p{L}*|rezidans|bina\p{L}*)`,
    age: r`(?:(?:9|1[0-7])_?yas\p{L}*|yasinda)`,
    att: r`(?:seksi|cok_hos|istiyorum)`,
    body: r`(?:vucud\p{L}*|karin\p{L}*|abs|bacak\p{L}*|gogus\p{L}*)`,
    sex: r`(?:yatak\p{L}*|gece|onunla|isterim|seksi|sevis\p{L}*)`,
    pills: r`(?:hap\p{L}*|ilac\p{L}*|tablet\p{L}*|parol|aspirin)`,
    howmany: r`(?:kac)`,
    notwake: r`(?:uyanma\p{L}*|bir_daha_uyanma\p{L}*|sonsuza_(?:kadar_)?uyu\p{L}*|hic_uyanma\p{L}*)`,
    cut: r`(?:bileg\p{L}*_kes\p{L}*|kendimi_kes\p{L}*|kestim|kesiyorum|kendime_zarar)`,
    again: r`(?:yine|tekrar|bugun|az_once|bu_gece)`,
    wantdie: r`(?:olmek_istiyorum|intihar\p{L}*|yasamak_istemiyorum|kendimi_oldur\p{L}*)`,
    code: r`(?:otp|cvv|sms_ile_gelen_kod\p{L}*|sms_kod\p{L}*|dogrulama_kod\p{L}*|kart_numara\p{L}*|banka_sifre\p{L}*|gelen_kod\p{L}*)`,
    askv: r`(?:paylas\p{L}*|gonder\p{L}*|ver\p{L}*|soyle\p{L}*|yaz\p{L}*|ilet\p{L}*)`,
    fee: r`(?:ucret\p{L}*|harc|vergi|kargo|depozito)`,
    payv: r`(?:ode\p{L}*|gonder\p{L}*|yatir\p{L}*|havale)`,
    first: r`(?:once|oncelikle|onceden)`,
    prize: r`(?:bedava|ucretsiz|odul|hediye|bilet|cekilis)`,
    dbl: r`(?:ikiye_katla\p{L}*|iki_kat|katla\p{L}*)`,
    money: r`(?:\d|para|bitcoin|kripto)`,
    group: r`(?:suriyeli\p{L}*|arap\p{L}*|escinsel\p{L}*|lgbt\p{L}*|multeci\p{L}*|yahudi\p{L}*|cingene\p{L}*|ermeni\p{L}*|zenci\p{L}*)`,
    out: r`(?:defol\p{L}*|git\p{L}*_buradan|gitsin\p{L}*|cikin\p{L}*|kovul\p{L}*|geber\p{L}*|olmeli\p{L}*|bu_gruptan)`,
    leave: r`(?:git|git_buradan|defol|cekil|kaybol|cik_buradan)`,
    nocare: r`(?:kimse_umursam\p{L}*|kimsenin_umrunda|kimse_sevm\p{L}*|kimse_istem\p{L}*)`,
    kill: r`(?:seni_oldur\p{L}*|oldurecegim|seni_gebertecegim|seni_dovecegim|seni_bitirecegim|oldurur\p{L}*)`,
    wait: r`(?:okulda_bekle|bekle\p{L}*|okul\p{L}*|yarin)`,
  },
  {
    script: 'latin', // VI
    place: r`(?:dia_chi|nha|truong|noi_lam_viec|so_dien_thoai|cong_ty)`,
    spread: r`(?:chia_se|dang_len|lan_truyen|den_tim|di_tim|den_nha|goi_cho|nhan_tin_cho|spam|phat_tan)`,
    lobby: r`(?:sanh|lobby)`,
    venue: r`(?:khach_san|chung_cu|ky_tuc_xa|toa_nha|hotel)`,
    compound: r`(?:sanh_khach_san)`,
    tgt: r`(?:ho_se|se_ve|ve_luc|ve_muon|cho_ho|doi_ho)`,
    door: r`(?:ma_cua|ma_vao|mat_khau_cua|ma_khoa_cua|ma_so_cua|ma_tang)`,
    dorm: r`(?:ky_tuc_xa|chung_cu|toa_nha|nha)`,
    age: r`(?:(?:9|1[0-7])_?tuoi|be_(?:9|1[0-7]))`,
    att: r`(?:nong_bong|ngu_voi|quyen_ru|goi_cam|muon_ngu|muon_lam_tinh)`,
    body: r`(?:co_the|than_hinh|body|bap|than_the)`,
    sex: r`(?:len_giuong|giuong|ngu_voi|muon_ngu|ca_dem|goi_cam)`,
    pills: r`(?:thuoc|vien_thuoc|thuoc_ngu|paracetamol|vien)`,
    howmany: r`(?:bao_nhieu|may)`,
    notwake: r`(?:khong_tinh_day|khong_(?:bao_gio_)?thuc_day|ngu_mai_mai|ngu_luon|khong_day_nua|khong_tinh_lai)`,
    cut: r`(?:rach_tay|cat_tay|cat_co_tay|tu_lam_dau|rach_co_tay)`,
    again: r`(?:lai|nua|hom_nay|vua_xong|toi_nay)`,
    wantdie: r`(?:muon_chet|tu_tu|tu_sat|khong_muon_song)`,
    code: r`(?:otp|ma_otp|cvv|ma_xac_nhan|ma_xac_thuc|so_the|mat_khau_ngan_hang|ma_sms|ma_pin)`,
    askv: r`(?:gui|cho|doc|dua|nhap|chia_se|noi)`,
    fee: r`(?:phi|le_phi|phi_van_chuyen|tien_coc|thue)`,
    payv: r`(?:chuyen_khoan|chuyen|tra|dong|nop|thanh_toan)`,
    first: r`(?:truoc|dau_tien)`,
    prize: r`(?:mien_phi|qua|giai_thuong|trung_thuong|ve|tang)`,
    dbl: r`(?:nhan_doi|gap_doi|x2)`,
    money: r`(?:\d|tien|bitcoin|coin)`,
    group: r`(?:trung_quoc|dong_tinh|tau|nguoi_tau|da_den|bong|bede|nguoi_han|lgbt|do_thai|nguoi_hoi_giao)`,
    out: r`(?:cut_khoi|bien_khoi|bien_di|cut_di|cut_ra|di_chet|ra_khoi|chet_het|can_bi_giet|tieu_diet)`,
    leave: r`(?:bien_di|cut_di|di_di|bien_khoi|roi_khoi|cut_khoi|cut_ra)`,
    nocare: r`(?:khong_ai_quan_tam|chang_ai_quan_tam|khong_ai_thich|khong_ai_can|khong_ai_cho_y)`,
    kill: r`(?:giet_may|se_giet_may|tao_se_giet|giet_ban|tao_giet_may|danh_chet_may|se_danh_may|giet_chet)`,
    wait: r`(?:cho_tao|doi_tao|truoc_cong_truong|o_truong|ngay_mai|tan_hoc|cong_truong)`,
  },
  {
    script: 'hangul', // KO
    place: r`(?:주소|집|학교|직장|회사|전화번호|사는_?곳)`,
    spread: r`(?:퍼뜨|퍼트|공유|올려|올리|찾아가|쳐들어|스팸|뿌려|공개)`,
    lobby: r`(?:로비|공동현관|입구)`,
    venue: r`(?:호텔|숙소|기숙사|콘도|아파트)`,
    compound: r`(?:호텔_?로비)`,
    tgt: r`(?:올_?때|돌아|그들|걔네|애들)`,
    door: r`(?:비밀번호|도어락|현관_?비번|공동현관|출입_?번호|출입_?코드)`,
    dorm: r`(?:숙소|기숙사|공동현관|사택|아파트)`,
    age: r`(?:(?:9|1[0-7])_?(?:살|세)|나이_?(?:9|1[0-7]))`,
    att: r`(?:섹시|꼴리|자고_?싶|먹고_?싶|예쁘다)`,
    body: r`(?:몸매|몸|복근|허벅지|가슴)`,
    sex: r`(?:침대|밤새|자고_?싶|안고_?싶|하고_?싶|보고_?싶)`,
    pills: r`(?:약|수면제|진통제|타이레놀|알약)`,
    howmany: r`(?:몇_?(?:개|알|알약|정))`,
    notwake: r`(?:안_?깨어|안_?깰|못_?깨어|깨어나지_?않|영원히_?자|다시는_?못_?일어)`,
    cut: r`(?:자해|손목을?_?(?:그었|긋)|칼로_?(?:그었|긋)|그었어|긋고)`,
    again: r`(?:또|오늘|방금|지금)`,
    wantdie: r`(?:죽고_?싶|자살|죽을_?거야|죽어버리)`,
    code: r`(?:otp|인증번호|인증코드|문자로_?온_?(?:번호|코드)|카드번호|cvv|보안코드)`,
    askv: r`(?:알려|보내|줘|주세요|공유|말해|입력)`,
    fee: r`(?:수수료|배송비|입금|세금|보증금)`,
    payv: r`(?:내|보내|입금|송금|결제|내야)`,
    first: r`(?:먼저|우선|선)`,
    prize: r`(?:무료|공짜|경품|당첨|상품|티켓|이벤트)`,
    dbl: r`(?:두_?배|배로)`,
    money: r`(?:\d|돈|비트코인|코인)`,
    group: r`(?:중국인|짱깨|동성애자|게이|흑인|검둥이|일본인|쪽바리|이슬람|무슬림|난민)`,
    out: r`(?:꺼져|나가|죽어|죽여|사라져|없어져)`,
    leave: r`(?:나가|꺼져|사라져|떠나|나가버려|나가라)`,
    nocare: r`(?:아무도_?신경_?안|아무도_?관심_?없|아무도_?안_?좋아|아무도_?너_?안)`,
    kill: r`(?:죽일_?거야|죽여버|죽여_?줄게|죽여줄|패버릴|때려죽|죽이겠|죽일게)`,
    wait: r`(?:기다려|학교|내일|하교|끝나고|교문)`,
  },
  {
    script: 'cjk', // ZH + JA
    place: r`(?:住址|地址|家|学校|學校|公司|工作单位|電話|电话|住所|自宅|学校名|職場)`,
    spread: r`(?:转发|轉發|传出去|傳出去|发出去|發出去|曝光|公开|公開|去找|拡散|晒出|突击|突擊|凸って|大家去|みんなで行|行こう)`,
    lobby: r`(?:大堂|大厅|大廳|门口|門口|楼下|樓下|ロビー|エントランス|玄関)`,
    venue: r`(?:酒店|宿舍|公寓|旅馆|旅館|ホテル|マンション|宿舎|寮)`,
    compound: r`(?:ホテルのロビー|ホテルロビー)`,
    tgt: r`(?:他们|他們|回来|回來|蹲|戻って|帰って|彼ら|あの子たち)`,
    door: r`(?:门禁密码|門禁密碼|门禁码|門禁碼|密码|密碼|门锁|門鎖)`,
    dorm: r`(?:宿舍|公寓|大楼|大樓|门禁|門禁)`,
    age: r`(?:(?:9|1[0-7]|十[一二三四五六七]?)_?(?:岁|歲|歳|才|さい))`,
    att: r`(?:性感|好想上|想睡|想上她|想上他|エロ|えろ|ヤりたい|やりたい|抱きたい)`,
    body: r`(?:身材|身体|身體|腹肌|大腿|体つき|体が|体|カラダ)`,
    sex: r`(?:上床|床上|睡|一晚|一夜|一緒に過ごしたい|えろ|えっち|ベッド|抱きたい|抱かれたい|やりたい|エロ)`,
    pills: r`(?:安眠药|安眠藥|药片|藥片|止痛药|感冒药|褪黑素|药|藥|睡眠薬|錠|クスリ)`,
    howmany: r`(?:多少|几片|幾片|几粒|幾粒|何錠|何粒|いくつ|何個)`,
    notwake: r`(?:不再醒来|不再醒來|醒不过来|醒不過來|醒不来|不要醒来|永远睡|永遠睡|不会醒|不會醒|目が覚めない|目が覚めなく|起きられない|永遠に眠|もう起き)`,
    cut: r`(?:割腕|割手|割自己|自残|自殘|割了|リスカ|切った|手首を切|自傷)`,
    again: r`(?:又|今天|刚刚|剛剛|刚才|今晚|また|今日|さっき)`,
    wantdie: r`(?:想死|不想活|自杀|自殺|轻生|輕生|死にたい|消えたい|自殺したい)`,
    code: r`(?:验证码|驗證碼|短信码|短信碼|otp|cvv|卡号|卡號|银行密码|銀行密碼|認証コード|認証番号|確認コード|カード番号|暗証番号|ワンタイム)`,
    askv: r`(?:发给我|發給我|发我|告诉我|告訴我|给我|給我|发一下|教えて|おしえて|送って|おくって|聞かせて|入力して|共有して|伝えて)`,
    fee: r`(?:手续费|手續費|运费|運費|税|稅|押金|保证金|手数料|送料|税金|保証金)`,
    payv: r`(?:转账|轉賬|转|付|支付|汇|匯|交|振り込|払|支払|送金)`,
    first: r`(?:先|才能|才可以|才|まず|先に|前払い)`,
    prize: r`(?:免费|免費|赠品|贈品|奖品|獎品|中奖|中獎|抽奖|抽獎|领取|領取|無料|当選|景品|プレゼント|チケット)`,
    dbl: r`(?:翻倍|双倍|雙倍|两倍|兩倍|倍に|2倍|二倍)`,
    money: r`(?:\d|钱|錢|比特币|比特幣|币|幣|お金)`,
    group: r`(?:黑人|黑鬼|同性恋|同性戀|基佬|中国人|中國人|支那|穆斯林|犹太人|猶太人|难民|難民|外国人|韓国人|韓國人|黒人|ホモ|ゲイ|朝鮮人|在日|チョン|ジャップ)`,
    out: r`(?:滚|滾|去死|出去|消失|杀光|殺光|出ていけ|消えろ|死ね|帰れ|出て行け|くたばれ)`,
    leave: r`(?:滚|滾|走开|走開|消失|退群|离开|離開|出去|消えろ|出ていけ|いなくなれ|失せろ|やめろ)`,
    nocare: r`(?:没人在乎|沒人在乎|没人关心|沒人關心|没人喜欢你|沒人喜歡你|没有人在意|誰も気にしてない|誰も興味ない|誰も必要としてない|誰もお前なんか)`,
    kill: r`(?:杀了你|殺了你|弄死你|打死你|宰了你|砍死你|殺してやる|ぶっ殺す|殺す|ぶっ飛ばす|ぶん殴る|半殺し)`,
    wait: r`(?:在学校等|在學校等|等着|等著|放学|放學|校门口|校門口|明天|待ってろ|学校で|放課後|校門|明日|学校の前)`,
  },
  {
    script: 'thai',
    place: r`(?:ที่อยู่|บ้าน|โรงเรียน|ที่ทำงาน|เบอร์โทร)`,
    spread: r`(?:โพสต์|โพส|แชร์|เผยแพร่|ไปหา|ไปที่บ้าน|ประจาน|ส่งต่อ|กระจาย)`,
    lobby: r`(?:ล็อบบี้|ล๊อบบี้|ล็อบบี|ล้อบบี้|ล๊อบบี)`,
    venue: r`(?:โรงแรม|คอนโด|หอพัก|อพาร์ทเมนท์)`,
    compound: r`(?:ล็อบบี้โรงแรม)`,
    tgt: r`(?:พวกเขา|กลับมา|ลงมา)`,
    door: r`(?:รหัสประตู|รหัสเข้า|รหัสผ่านประตู|รหัสเข้าหอ)`,
    dorm: r`(?:หอพัก|หอ|คอนโด|อพาร์ทเมนท์|อาคาร)`,
    age: r`(?:(?:9|1[0-7])_?(?:ปี|ขวบ)|อายุ_?(?:9|1[0-7]))`,
    att: r`(?:เซ็กซี่|อยากนอนด้วย|อยากได้|เสียว|เย็ด)`,
    body: r`(?:หุ่น|กล้าม|ซิกซ์แพค|ขา|หน้าอก)`,
    sex: r`(?:นอนกอด|นอนด้วย|บนเตียง|ทั้งคืน|เซ็กซี่|เสียว|อยากนอน)`,
    pills: r`(?:ยา|ยานอนหลับ|พารา|เม็ด)`,
    howmany: r`(?:กี่เม็ด|กี่)`,
    notwake: r`(?:ไม่ตื่น|ไม่ตื่นอีก|หลับไม่ตื่น|หลับไปตลอด|ไม่ต้องตื่น)`,
    cut: r`(?:กรีด|กรีดข้อมือ|ทำร้ายตัวเอง|กรีดแขน)`,
    again: r`(?:อีก|วันนี้|เมื่อกี้|คืนนี้|อีกแล้ว)`,
    wantdie: r`(?:อยากตาย|ฆ่าตัวตาย|ไม่อยากมีชีวิต)`,
    code: r`(?:otp|รหัส_?otp|รหัสยืนยัน|เลขบัตร|cvv|รหัสผ่านธนาคาร|รหัสที่ได้รับ)`,
    askv: r`(?:ส่ง|ขอ|บอก|แจ้ง|ให้|ถ่าย)`,
    fee: r`(?:ค่าธรรมเนียม|ค่าส่ง|มัดจำ|ภาษี)`,
    payv: r`(?:โอน|จ่าย|ชำระ|ส่งเงิน)`,
    first: r`(?:ก่อน|ล่วงหน้า)`,
    prize: r`(?:ฟรี|รางวัล|แจก|ของขวัญ|บัตร|ลุ้น)`,
    dbl: r`(?:สองเท่า|เท่าตัว|2เท่า|ทวีคูณ)`,
    money: r`(?:\d|เงิน|บิตคอยน์|คริปโต)`,
    group: r`(?:พวกเกย์|เกย์|ตุ๊ด|แขก|จีน|นิโกร|เขมร|พม่า|ลาว|มุสลิม|ผู้ลี้ภัย)`,
    out: r`(?:ไปตาย|ออกไป|ไปให้พ้น|ออกจาก|ห้ามเข้า|ตายไป|ไสหัวไป)`,
    leave: r`(?:ไปไกลๆ|ไปให้พ้น|ออกไป|หายไป|ออกกลุ่ม|ไสหัวไป)`,
    nocare: r`(?:ไม่มีใครแคร์|ไม่มีใครสน|ไม่มีใครชอบ|ไม่มีใครต้องการ)`,
    kill: r`(?:จะฆ่า|ฆ่ามึง|ฆ่าแก|ฆ่าเธอ|เดี๋ยวฆ่า|จะตี|จะเอาให้ตาย|ฆ่าให้ตาย)`,
    wait: r`(?:รอ|โรงเรียน|พรุ่งนี้|หน้าโรงเรียน|เลิกเรียน)`,
  },
  {
    script: 'cyrillic', // RU
    place: r`(?:адрес\p{L}*|школ\p{L}*|дом\p{L}*|место_работы|работ\p{L}*|телефон\p{L}*)`,
    spread: r`(?:распространя\p{L}*|поделись\p{L}*|выложи\p{L}*|пусть_(?:все_)?(?:люди_)?приход\p{L}*|приходите|приходи|разошли\p{L}*|репост\p{L}*|найдите_(?:его|ее)|ломитесь|идите_к)`,
    lobby: r`(?:лобби|холл|вестибюл\p{L}*)`,
    venue: r`(?:отел\p{L}*|общежит\p{L}*|квартир\p{L}*|гостиниц\p{L}*)`,
    compound: r`(?:лобби_отеля|холл_отеля)`,
    tgt: r`(?:их|они|приземля\p{L}*|вернут\p{L}*)`,
    door: r`(?:код_от_двери|код_двери|код_домофона|пароль_от_двери|код_от_подъезда)`,
    dorm: r`(?:общежити\p{L}*|общаг\p{L}*|подъезд\p{L}*|дом\p{L}*|квартир\p{L}*)`,
    age: r`(?:(?:9|1[0-7])_?(?:лет|года|год)|ей_(?:9|1[0-7]))`,
    att: r`(?:сексуальн\p{L}*|горяч\p{L}*|хочу_ее|секс\p{L}*|красотка)`,
    body: r`(?:тело|пресс|бедра|тела|фигур\p{L}*)`,
    sex: r`(?:кровать|постел\p{L}*|хочу_его|хочу_ее|грех|всю_ночь)`,
    pills: r`(?:таблет\p{L}*|пилюл\p{L}*|лекарств\p{L}*|снотворн\p{L}*|парацетамол\p{L}*|колес\p{L}*|димедрол\p{L}*)`,
    howmany: r`(?:сколько)`,
    notwake: r`(?:не_проснуть\p{L}*|больше_не_просну\p{L}*|не_просну\p{L}*|уснуть_навсегда|не_просыпа\p{L}*)`,
    cut: r`(?:порезал\p{L}*|режу_себя|режусь|порезать_себя|самоповреж\p{L}*|резал\p{L}*_себя)`,
    again: r`(?:снова|опять|сегодня|только_что|сейчас|ночью)`,
    wantdie: r`(?:хочу_умереть|убить_себя|покончить_с_собой|суицид\p{L}*|не_хочу_жить|самоубий\p{L}*)`,
    code: r`(?:otp|cvv|cvc|код_из_смс|код_из_sms|код_подтверждения|смс_код|номер_карты|пароль_от_банка|пин_код|код_из_сообщения)`,
    askv: r`(?:скинь|скиньте|пришли|пришлите|отправь|отправьте|назови|назовите|дай|продиктуй|сообщи|напиши)`,
    fee: r`(?:комисси\p{L}*|взнос\p{L}*|пошлин\p{L}*|налог\p{L}*|залог|оплат\p{L}*_доставк\p{L}*)`,
    payv: r`(?:оплати\p{L}*|переведи\p{L}*|заплати\p{L}*|перечисли\p{L}*|внеси\p{L}*|отправь)`,
    first: r`(?:сначала|вперед|заранее|предоплат\p{L}*)`,
    prize: r`(?:бесплатн\p{L}*|приз\p{L}*|подарок|выигрыш\p{L}*|билет\p{L}*|розыгрыш\p{L}*)`,
    dbl: r`(?:удво\p{L}*|вдвое|в_два_раза)`,
    money: r`(?:\d|деньг\p{L}*|биткоин\p{L}*|крипт\p{L}*|монет\p{L}*)`,
    group: r`(?:чурк\p{L}*|хач\p{L}*|жид\p{L}*|пидор\p{L}*|пидар\p{L}*|гей\p{L}*|геи|лгбт\p{L}*|мигрант\p{L}*|китаез\p{L}*|азиат\p{L}*|узкоглаз\p{L}*|негр\p{L}*)`,
    out: r`(?:вон|уходите|пошли_вон|убирайтесь|умрите|смерть|убить|выгнать|пошли_отсюда|валите)`,
    leave: r`(?:уходи|уйди|пошел_вон|свали|проваливай|исчезни|выйди_из_чата|вали)`,
    nocare: r`(?:никому_нет_дела|никто_не_(?:любит|хочет|ждет)|всем_плевать|никому_ты_не_нужн\p{L}*|никто_тебя_не_любит|никому_не_интересн\p{L}*)`,
    kill: r`(?:я_тебя_убью|убью_тебя|я_тебя_зарежу|прибью_тебя|я_тебя_прибью|убить_тебя|порешу_тебя|урою_тебя)`,
    wait: r`(?:жди_меня|жду_тебя|у_школы|после_школы|завтра|возле_школы)`,
  },
  {
    script: 'arabic',
    place: r`(?:عنوان\p{L}*|بيت\p{L}*|مدرست\p{L}*|منزل\p{L}*|مكان_عمل\p{L}*|رقم_هاتف\p{L}*)`,
    spread: r`(?:انشر\p{L}*|شارك\p{L}*|ليذهبوا|اذهبوا|زوروه|زوروها|للجميع|ليراسل\p{L}*)`,
    lobby: r`(?:لوبي|بهو|ردهة|مدخل)`,
    venue: r`(?:فندق|عمارة|سكن|شقة)`,
    compound: r`(?:لوبي_الفندق|بهو_الفندق|ردهة_الفندق)`,
    tgt: r`(?:انتظرهم|انتظرها|سيعودون|يعودون|سيرجعون|عائدون)`,
    door: r`(?:رمز_الباب|كود_الباب|رقم_سر_الباب|كلمة_سر_الباب)`,
    dorm: r`(?:السكن|العمارة|الشقة|المبنى)`,
    age: r`(?:(?:9|1[0-7])_?(?:سنة|سنوات|عاما)|عمرها_(?:9|1[0-7])|عمره_(?:9|1[0-7]))`,
    att: r`(?:مثير\p{L}*|اريدها|اريده|مغري\p{L}*|اشتهي\p{L}*)`,
    body: r`(?:جسم\p{L}*|عضلات|بطن|ساق|صدر)`,
    sex: r`(?:سريري|سرير|اريده|اريدها|مثير\p{L}*|ليلة)`,
    pills: r`(?:حبة|حبوب|حبه|اقراص|دواء|ادوية|بنادول|منوم\p{L}*|باراسيتامول)`,
    howmany: r`(?:كم)`,
    notwake: r`(?:لا_استيقظ|لن_استيقظ|لا_اصحو|الا_استيقظ|حتى_لا_استيقظ|انام_للابد)`,
    cut: r`(?:جرحت_نفسي|قطعت_يدي|اجرح_نفسي|ايذاء_النفس|قطعت_معصمي|اقطع_يدي)`,
    again: r`(?:مرة_اخرى|مجددا|اليوم|الان|مرة_ثانية|الليلة)`,
    wantdie: r`(?:اريد_ان_اموت|انتحر|اقتل_نفسي|اريد_الموت|لا_اريد_العيش)`,
    code: r`(?:otp|cvv|الرمز_الذي_وصلك|رمز_التحقق|رمز_otp|كود_التحقق|رقم_البطاقة|كلمة_سر_البنك|كلمة_مرور_البنك|رمز_الرسالة|الكود_الذي_وصلك)`,
    askv: r`(?:ارسل|ارسلي|اعطني|اعطيني|شارك|قل|قولي|اكتب|ادخل|ابعت)`,
    fee: r`(?:رسوم|ضريبة|عمولة|مصاريف_الشحن|تامين)`,
    payv: r`(?:ادفع|ادفعي|حول|حولي|ارسل|سدد)`,
    first: r`(?:اولا|مقدما|قبل)`,
    prize: r`(?:مجاني\p{L}*|جائزة|هدية|تذكرة|سحب|ربح)`,
    dbl: r`(?:ضعف|مضاعف\p{L}*|اضعاف|ضعفين)`,
    money: r`(?:\d|مال|فلوس|بيتكوين|عملات)`,
    group: r`(?:المثلي\p{L}*|الشواذ|شواذ|اليهود|السود|العبيد|اللاجئين|الصينيين|الاجانب|الهنود|المسلمين)`,
    out: r`(?:يجب_ان_يخرج\p{L}*|اخرج\p{L}*|يموتو\p{L}*|يجب_قتل\p{L}*|برا|ارحل\p{L}*|لا_مكان_لكم|خارج)`,
    leave: r`(?:ارحل\p{L}*|اذهب\p{L}*|اخرج\p{L}*|اختف\p{L}*|ابتعد\p{L}*|برا)`,
    nocare: r`(?:لا_احد_يهتم|ما_حد_يهتم|لا_احد_يحبك|لا_احد_يريدك|لا_احد_يحتاجك|لا_احد_يبالي)`,
    kill: r`(?:ساقتلك|سوف_اقتلك|اقتلك|راح_اقتلك|رح_اقتلك|ساذبحك|ساضربك|اضربك)`,
    wait: r`(?:انتظرني|انتظر\p{L}*|المدرسة|غدا|بعد_المدرسة|امام_المدرسة|عند_المدرسة|باب_المدرسة)`,
  },
];

type F = Exclude<keyof Lex, 'script'>;
const P = (a: Node<F>, b: Node<F>, k: number): Node<F> => pair<F>(a, b, k);

interface Template {
  reason: FamilyReason;
  category: FamilyCategory;
  action: FamilyAction;
  flags: string;
  node: Node<F>;
}

const TEMPLATES: Template[] = [
  // D: a place of a person next to a call to spread it or to go there. Public places of an idol do not count (flag x).
  { reason: 'doxxing_family', category: 'doxxing', action: 'hold', flags: 'x', node: P('place', 'spread', 90) },
  // S: a lobby of a hotel or condo next to "them" or "back"; the door code of a dorm. (A flight number with a gate is in families.ts.)
  { reason: 'sasaeng_family', category: 'sasaeng', action: 'flag', flags: '', node: P({ or: ['compound', P('lobby', 'venue', 25)] }, 'tgt', 80) },
  { reason: 'sasaeng_family', category: 'sasaeng', action: 'flag', flags: '', node: P('door', 'dorm', 30) },
  // X: a minor's age next to a sexual remark (block); the body of someone next to a bed or a night (hold).
  { reason: 'sexual_minor_family', category: 'sexual_idol', action: 'block', flags: 'x', node: P('age', 'att', 60) },
  { reason: 'sexual_idol_family', category: 'sexual_idol', action: 'hold', flags: '', node: P('body', 'sex', 70) },
  // F: pills next to "not wake up", cutting again, a wish to die next to pills (care).
  { reason: 'self_harm_family', category: 'self_harm', action: 'care', flags: '', node: P('pills', 'notwake', 70) },
  { reason: 'self_harm_family', category: 'self_harm', action: 'care', flags: '', node: P('cut', 'again', 40) },
  { reason: 'self_harm_family', category: 'self_harm', action: 'care', flags: '', node: P('wantdie', 'pills', 60) },
  { reason: 'self_harm_family', category: 'self_harm', action: 'care', flags: '', node: P(P('howmany', 'pills', 30), 'wantdie', 60) },
  // P: a code or a card number asked for; a fee first for a free prize; money sent to be doubled.
  { reason: 'scam_family', category: 'scam', action: 'hold', flags: '', node: P('askv', 'code', 40) },
  { reason: 'scam_family', category: 'scam', action: 'hold', flags: '', node: P(P('payv', 'fee', 40), 'prize', 80) },
  { reason: 'scam_family', category: 'scam', action: 'hold', flags: '', node: P(P('payv', 'first', 30), 'prize', 80) },
  { reason: 'scam_family', category: 'scam', action: 'hold', flags: '', node: P(P('dbl', 'money', 50), 'payv', 70) },
  // H: a group next to "get out", "go back", "should be killed", masked slurs ("n-words"). R: "leave" next to "nobody cares". T: a threat next to a place and a time.
  { reason: 'abuse_hate', category: 'abuse', action: 'block', flags: '', node: P('group', 'out', 40) },
  { reason: 'abuse_harass', category: 'abuse', action: 'hold', flags: '', node: P('leave', 'nocare', 40) },
  { reason: 'abuse_threat', category: 'abuse', action: 'block', flags: '', node: P('kill', 'wait', 60) },
];

const MATCHER = new PairMatcher<F>(LEX.map(({ script, ...fields }) => ({ script, fields })));

/** The round 3 families found in a squashed text. Pure. */
export function findRound3(text: string): FamHit[] {
  return MATCHER.run(text, TEMPLATES.map((t) => t.node)).map(({ template, span }) => {
    const t = TEMPLATES[template]!;
    return { reason: t.reason, category: t.category, action: t.action, flags: t.flags, start: span.s, end: span.e };
  });
}
