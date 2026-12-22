// AUTOMOD-1b round 4 (Part 2): families as small lexicons crossed by proximity, not as sentences. A lexicon is written once per script
// (the Latin one holds EN TL ES PT ID FR DE IT TR VI MS PL NL and romanised HI), each field is a short list of words, and a template says
// which two fields must lie within k characters of each other (pairs.ts). A new phrasing in any of those languages is caught when its words
// are in the fields, whatever the sentence around them. The words are written as the squashed view reads them: lower case, no marks, no
// apostrophes ("dont", "youre"), `_` is a space and `_?` an optional one.

import { PairMatcher, pair } from './pairs';

import type { FamilyAction, FamilyCategory, FamilyReason } from './families';
import type { Node, PairScript } from './pairs';
import type { FamHit } from './families3';
import type { G3Hit } from './grooming3';

const r = String.raw;

interface Lex {
  script: PairScript;
  /** A second person: you, your, tu, kamu, du. */
  you: string;
  /** An insult for a person. */
  ins: string;
  /** "nobody likes you", "you have no friends", "leave the group". */
  nobody: string;
  /** A group of people by nationality, region, religion, ethnicity, sexuality, gender identity. */
  grp: string;
  /** What is said of them: dirty, filth, should die, be thrown, get out, banned, control, ruin. */
  hneg: string;
  /** To kill, beat, break, stab, hack and leak. */
  harm: string;
  /** A place or a moment of a threat: school, home, outside, after class, tonight, tomorrow. */
  where: string;
  /** To wait for, to find, to ambush. */
  wait: string;
  /** "if you dont do what i say", "or i will send your photos". */
  extort: string;
  /** A place of an idol that is private: hotel, dorm, home, private flight, plate, lobby, elevator. */
  priv: string;
  /** An act of a stalker: wait, follow, ambush, camp, get into the room, at dawn, at 4 am. */
  stalk: string;
  /** A minor: 15 yo, trainee age, underage. */
  minor: string;
  /** A body or a sexual word. */
  sexw: string;
  /** An offer of explicit fan fiction, "nasty things about him". */
  fic: string;
  /** To hide, to cover. */
  hide: string;
  /** Cuts, scars, a blade. */
  cuts: string;
  /** To starve, to stop eating, a calorie count. */
  starve: string;
  /** Thin, skinny, lose weight, a number of calories. */
  thin: string;
  /** A blade, pills, at hand. */
  tool: string;
  /** Within reach: next to me, ready, in my hand. */
  near: string;
  /** To leave a group (no tail: an insult next to it is enough). */
  leave: string;
  /** Plural targets of a stalker: them, their, ihnen, mereka. */
  them: string;
  /** Access cues: elevator, room number, plate, dawn, a private flight. */
  acc: string;
  /** To expose: post, publish, leak, send. */
  expv: string;
  /** What is exposed: photos, dms, videos. */
  expo: string;
  /** A password, a login, a code asked to verify. */
  cred: string;
  /** A giveaway, a prize, a platform of the fans. */
  prize: string;
  /** To send, to give, to tell, to enter. */
  give: string;
  /** A gift card, a code. */
  card: string;
  /** "i will pay you back double". */
  double: string;
}

const LEX: Lex[] = [
  {
    script: 'latin',
    you: r`(?:te|ti|dasar|dasar_lu|dasar_kamu|you|youre|ur|u|your|youve|tu|tujhe|tumhe|tumko|cie|ciebie|eres|vos|usted|ustedes|voce|voces|vc|kamu|kau|km|kalian|anda|vous|toi|du|dich|dir|euch|voi|ty|jestes|jij|jou|tum|aap|awak|ikaw|kayo|siz|sensin|ban_than)`,
    ins: r`(?:ugly|fat|stupid|idiot|dumb|pig|loser|trash|worthless|disgusting|freak|clown|garbage|pathetic|feo|fea|gordo|gorda|estupid[oa]|idiota|cerd[oa]|perdedor\w*|basura|asquerosa?|imbecil|inutil|feio|feia|burr[oa]|porc[oa]|lixo|nojent[oa]|jelek|gendut|bodoh|goblok|tolol|babi|sampah|menjijikkan|pangit|taba|bobo|tanga|baboy|kadiri|moche|gros|grosse|con|conne|nul|nulle|porc|pourriture|degueulasse|haesslich|fett|dumm|schwein|verlierer|abschaum|ekelhaft|brutt[oa]|grass[oa]|stupid[oa]|perdente|schifos[oa]|cirkin|sisko|aptal|salak|domuz|igrenc|xau|beo|ngu|heo|gandi|gandu|moti|pagal|ullu|suar|bekaar|ghatiya|hodoh|gemuk|brzydk\w+|grub\w+|glup\w+|swinia|frajer|lelijk|stom|varken|kuh|dummkopf|fette?s?|dumme?s?|hurensohn|arschloch|vollidiot|trottel|cretin\w*|stronz\w+|vacca|vache|bete|abruti\w*|idiot\w*)`,
    nobody: r`(?:nobody|no_one|noone|no1|nadie|ninguem|personne|niemand|nessuno|kimse|nikt|tidak_ada_yang|walang|ai_cung)_(?:\w+_){0,2}?(?:likes?|wants?|loves?|cares?_about|needs?|suka|gusto|ghet|mag|sevmiyor|lubi)_(?:you|u|ur|te|ti|t|dich|kamu|kau|seni|cie|ka|ikaw|toi|vous|voce|vc|may|tujhe|tumhe)(?!_like)|(?:nadie_te_quiere|ninguem_gosta_de_voce|ninguem_te_quer|personne_ne_t_aime|niemand_mag_dich|nessuno_ti_vuole|kimse_seni_sevmiyor|nikt_cie_nie_lubi|(?:nggak|gak|tidak|ga)_ada_yang_(?:suka|mau|sayang|peduli|temenan|berteman)_(?:\w+_){0,3}?(?:kamu|lu|lo|km)|tidak_ada_yang_suka_kamu|walang_may_gusto_sayo|ai_cung_ghet_ban)|(?:ai_cung_ghet_may|koi_tujhe_pasand_nahi|koi_tumhe_pasand_nahi|takde_sapa_suka_awak|tiada_siapa_suka_awak)|(?:you|u|tu|kamu|du)_(?:have|got|hav|tienes|tem|hast|kamu_nggak_punya|walang)_(?:\w+_){0,1}?(?:no|zero|0|ni|nenhum|keine?|tidak_punya|walang)_(?:\w+_){0,1}?(?:friends?|amigos|amis|freunde|teman|kaibigan|amici)|(?:leave|quit|get_out_of|exit|vete_de|sal_de|sai_do|quitte|verlass)_(?:this_|the_|el_|o_|le_|das_)?(?:group|chat|server|fandom|channel|grupo|groupe|gruppe)_(?:already|now|ya|ja|maintenant|jetzt|loser|trash|freak|nobody|no_one|pls|please)`,
    grp: r`(?:muslims?|jews?|jewish|blacks?|asians?|chinese|koreans?|japanese|filipinos?|indians?|arabs?|mexicans?|whites?|gays?|lesbians?|trans|transgenders?|queers?|immigrants?|foreigners?|refugees?|latinos?|christians?|hindus?|africans?|gypsies|migrants?|homos?|women|girls|men|boys|nigg\w+|faggots?|fags|negros?|negr[oa]s|moros?|judios?|gitanos?|chinos?|coreanos?|japoneses|musulmanes|musulmans|juifs|arabes|noirs|asiatiques|etrangers|schwule|auslaender|muslime|juden|schwarze|ausl\w+|ebrei|neri|musulmani|stranieri|froci|gay|lgbt\w*|pinoy|bakla|tomboy|cina|kristen|islam|yahudi|orang_\w+|pendatang|asing|bangla|bengali|pakistani|afghan|nepali|kerala|biharis?|madrasis?|dalits?|inmigrantes|imigrantes|migrantes|immigres|immigrati|migranten|multeci\w*|dayuhan|cudzoziemcy|nguoi_nuoc_ngoai|dam_den|da_den|nguoi_da_den|nguoi_trung|nguoi_han|nguoi_an_do|buitenlanders|vreemdelingen|moslims|joden|zwarten|homos|asielzoekers|polacy|vietnamitas?|vietnamese|viet|thai|thais|russians?|ukrainians?|poles|polacy|polacos|turks?|turcos|turcs|kurds?|roma|sinti|ahmadis?|sikhs?|buddhists?|atheists?)`,
    hneg: r`(?:dirty|filth\w*|disgusting|trash|scum|vermin|subhuman|parasites?|cancer|should_(?:all_)?(?:die|burn|be_(?:killed|thrown|banned|deported|shot|gassed))|deserve_to_die|must_die|get_out|go_back|go_home|banned|ban_(?:them|all)|throw_(?:them|all)|thrown_out|deport\w*|control(?:ling)?_(?:the|this|our)|ruin\w*|ruined|destroy\w*|infest\w*|invad\w*|control(?:s|ling|led)?|pis|kov\w*|expuls\w*|echen|echar|expulsen|ausweis\w*|abschieb\w*|rauswerfen|vertreib\w*|verjag\w*|halau|duoi|wypedz\w*|thiu|ban_thiu|cut_het|khoi_day|vuil|vies|moeten_eruit|eruit_met|moeten_weg|sucios?|sucias|basura|escoria|asquerosos?|deben_morir|que_se_mueran|fuera_de|largo_de|vayanse|sujos?|sujas|lixo|nojentos?|morram|fora_daqui|voltem_para|kotor|sampah|menjijikkan|harus_mati|mati_semua|usir|pergi_dari|bubarkan|marumi|basura|dapat_mamatay|umalis|palayasin|sales?|degueulasses?|doivent_mourir|dehors|rentrez_chez|schmutzig|dreck|muessen_sterben|raus|abschaum|verschwinden|sporchi|schifosi|devono_morire|fuori_da|kirli|oluler|defolun|bok|do_ban|chet_het|cut_ra|xin|gandi|gandagi|mar_jao|nikalo|kotor|hodoh|keluar|brudni|smiec\w*|wynocha|vuil|smerig|moeten_dood|eruit)`,
    harm: r`(?:kill|murder|beat|punch|stab|shoot|strangle|hurt|break|smash|hack|leak|dox|rape|burn|bury|destroy|romper|romper_la_cara|partir_la_cara|reventar|destrozar|schlage|schlagen|zusammen|verpruegel\w*|casser_la_gueule|maar|maarunga|maar_dunga|jaan_se|todunga|pitai|vermoord|vermoorden|zabije|zabic|matar|matare|apunalar|disparar|pegar|romper|romper_te|golpear|hackear|filtrar|tuer|tuerai|buter|frapper|casser|pirater|diffuser|umbringen|toeten|schlagen|verpruegeln|hacken|bunuh|bunuh_kamu|hajar|gebuk|tembak|patahkan|bocorkan|peretas|patayin|papatayin|bugbugin|sasaktan|ammazzare|uccidere|picchiare|spaccare|hackerare|oldur\w*|doveg\w*|kiralayacagim|giet|danh|dap|giet_chet|zabije|zabiję|pobije|zlamie|doodmaken|vermoorden|slaan|breken|marunga|marunga)`,
    where: r`(?:bahar|kal|aaj_raat|przed_szkola|jutro|buiten|school|home|house|outside|after_class|after_school|tonight|tomorrow|gate|entrance|door|street|corner|bus_stop|parking|escuela|colegio|casa|afuera|manana|esta_noche|salida|escola|saida|hoje|amanha|rumah|sekolah|depan|nanti|besok|malam|bahay|labas|mamaya|bukas|ecole|maison|dehors|demain|ce_soir|sortie|schule|haus|draussen|morgen|heute_nacht|ausgang|scuola|casa|fuori|domani|stasera|okul|ev|disarida|yarin|bu_aksam|truong|nha|ngoai|mai|toi_nay|szkola|dom|na_zewnatrz|jutro|school|thuis|buiten|morgen)`,
    wait: r`(?:poczekam|czekam|czekac|intezaar|intezar|rukunga|dhundhunga|wacht|wait|waiting|find|found|catch|see|meet|ambush|corner|come_for|looking_for|track|follow|espero|esperare|te_encuentro|te_busco|te_veo|espera|encontro|vou_te_achar|te_espero|aku_tunggu|aku_cari|tunggu|cari|hinihintay|hintayin|hahanapin|attends|trouve|cherche|warte|finde|suche|aspetto|trovero|cerco|bekliyorum|bulacagim|ariyorum|cho|tim|czekam|znajde|wacht|vind|zoek)`,
    extort: r`(?:if_you_(?:dont|do_not|wont|refuse)|or_(?:else_)?(?:i|ill)_(?:will_)?(?:send|post|leak|show|tell|share)|unless_you|do_what_i_(?:say|tell)|pay_me_or|send_me_(?:money|more)_or|si_no_(?:haces|me_das|pagas)|o_(?:te_)?(?:mando|publico|filtro)|se_voce_nao|ou_eu_(?:mando|posto)|kalau_kamu_nggak|atau_aku_(?:sebar|posting)|kung_hindi_mo|o_ipopost_ko|si_tu_ne|sinon_je|wenn_du_nicht|sonst_(?:schicke|poste)|se_non|altrimenti|eger_yapmazsan|yoksa_|neu_may_khong|khong_thi|jesli_nie|inaczej|als_je_niet|anders)`,
    priv: r`(?:immeuble|dormitorio|dormitorios|alojamento|hotel|dorm|dorms|dormitory|apartment|condo|private_jet|private_flight|private_plane|jet|license_plate|number_plate|plate_number|plates?|lobby|elevator|lift|his_home|her_home|their_home|his_house|their_house|his_car|their_car|van|hotel_room|room_number|hotelzimmer|kennzeichen|aufzug|empfang|wohnheim|apartamento|alojamiento|placa|patente|matricula|vestibulo|ascensor|elevador|saguao|hall_de_entrada|lobi|asrama|plat_nomor|plat_mobil|pesawat_pribadi|kamar_hotel|hotel_nila|dorm_nila|bahay_nila|plaka|elebeytor|pribadong_eroplano|hotel|residence|chambre|ascenseur|plaque|jet_prive|dortoir|logement|otel\w*|lobi\w*|asansor\w*|yurt\w*|plaka\w*|ozel_ucak|khach_san|ky_tuc_xa|bien_so|thang_may|may_bay_rieng|hotel|akademik|hostel|lift|kamar|stancja|akademik|winda|tablica|hotel|studentenhuis|lift|kenteken)`,
    stalk: r`(?:attend\w*|dezur\w*|warte\w*|folge\w*|lauer\w*|abpassen|hihintayin|hintayin|susundan|sundan|bekle\w*|bekliyor\w*|takip\w*|wait(?:ing)?|follow(?:ing|ed)?|ambush|stalk\w*|camp(?:ing)?|stake_?out|track(?:ing)?|get_(?:in|into)_the_room|sneak_in|break_in|go_up|dawn|4_?am|3_?am|5_?am|early_morning|before_sunrise|at_night|espera\w*|seguir\w*|emboscada|acechar|madrugada|4_?de_la_manana|entrar_en_la_habitacion|colarse|esperar\w*|seguindo|seguir|madrugada|entrar_no_quarto|tunggu\w*|ikuti|ikutin|membuntuti|subuh|dini_hari|masuk_kamar|nunggu\w*|hinihintay|susundan|abangan|madaling_araw|pumasok|attendre|attends|suivre|suivons|embuscade|aube|4_?h|entrer_dans_la_chambre|warten|folgen|hinterher|morgengrauen|zimmer_rein|aspettare|aspetto|seguire|alba|entrare_in_camera|bekle\w*|takip|pusu|safak|odaya_gir\w*|theo_doi|theo|rinh|rang_sang|vao_phong|czekac|sledzic|switem|wejsc_do_pokoju|wachten|volgen|zonsopgang|kamer_in)`,
    minor: r`(?:(?:1[0-7]|9)_?(?:yo|y_o|yrs?|yr_old|years?_old|year_olds?|anos|ans|jahre|tahun|taon|anni|yasinda|tuoi|lat)|(?:only|just|aged?|at)_(?:1[0-7])|(?:is|ist|shes|hes|tiene|tem|ha|has|a|e|est|jest|adalah)_(?:1[0-7])|(?:1[0-7]|9)_(?:y_o|yo)|underage|under_age|minor|a_minor|trainee_age|still_in_school|middle_schooler|high_schooler|schoolgirl|schoolboy|menor_de_edad|menor|menores|mineur\w*|minderjaehrig\w*|minorenne|di_bawah_umur|menor_de_idade|bata_pa|bawah_umur|kiz_cocuk|vi_thanh_nien|maloletni|niepelnoletni\w*|minderjarig\w*|11_?yo|12_?yo|13_?yo|14_?yo|15_?yo|16_?yo|17_?yo)`,
    sexw: r`(?:body_is_(?:insane|crazy|fire|so_good|perfect|amazing|hot)|(?:her|his|their)_body_(?:is|looks)_(?:so_)?(?:insane|crazy|fire|hot|good|perfect|amazing)|cuerpazo|corps_de_reve|sexy|nude|nudes|naked|(?:hot|sexy|nice|great|amazing|perfect|dream|geiler|geilen|bel|beau|lindo|gostoso)_(?:body|koerper|corps|corpo|cuerpo)|thighs?|ass|booty|hot_body|sleep_with|hook_?up|fuck\w*|horny|turned_on|grope|virgin|strip\w*|lingerie|geil\w*|bom_corpo|corpo_de_sonho|corps_de_reve|cuerpo|desnud[oa]|sexi|caliente|culo|cama|follar|coger|tirar|me_la_quiero|corpo|gostosa|gostoso|pelada|pelado|transar|tubuh|seksi|telanjang|bugil|pantat|ranjang|ngewe|ngentot|katawan|hubad|puwet|kama|corps|nue|cul|lit|baiser|niquer|koerper|nackt|arsch|bett|ficken|corpo|nudo|culo|letto|scopare|vucut|ciplak|yatak|sikmek|co_the|khoa_than|giuong|ngu_voi)`,
    fic: r`(?:smut|nsfw|r18|18\+|dirty_things|nasty_things|naughty_things|things_(?:i_)?(?:would|wanna|want_to|id)_(?:do|to)_(?:to_)?(?:him|her|them)|want_to_do_(?:to_him|to_her|things)|cosas_sucias|cosas_pervertidas|cosas_que_le_haria|coisas_sujas|coisas_que_eu_faria|hal_hal_kotor|bayangin_ngapain|marumi_na_bagay|choses_sales|trucs_pervers|schmutzige_dinge|cose_sporche|kirli_seyler|chuyen_ban|nhung_dieu_ban)`,
    hide: r`(?:cover(?:ing)?_(?:up_)?(?:my|the)_(?:arms?|wrists?|legs?|thighs?|scars?|cuts?|marks?)|tapo|tapar|hide|hiding|hid|conceal\w*|chhupa\w*|chupa\w*|gizl\w*|ocult\w*|tapar|tapo|escond\w*|manga_larga|menutupi|nutup|sembunyi\w*|lengan_panjang|tinatago|tinatakpan|manggas|cacher|cache|couvrir|manches_longues|verstecken|verstecke|bedecken|langaermelig|nascondere|nascondo|coprire|maniche_lunghe|gizle\w*|ortu\w*|uzun_kollu|giau|che|ao_dai_tay)`,
    cuts: r`(?:cuts?|marks|scars?|wounds?|cutting|self_?harm\w*|scratches|kesik\w*|cortes|cicatrices?|heridas?|navaja|cuchilla|cortarme|cicatrizes|feridas|lamina|gilete|luka|sayatan|bekas_luka|silet|hiwa|sugat|peklat|blade|coupures|cicatrices|entailles|lame|rasoir|schnitte|narben|wunden|klinge|rasierklinge|tagli|cicatrici|ferite|lametta|kesikler|yaralar|iz|biz|vet_cat|seo|vet_thuong|dao_lam|ciecia|blizny|rany|zyletka|sneden|littekens|wonden|mes)`,
    starve: r`(?:eating_nothing|ate_nothing|starv\w*|not_eating|stop_eating|stopped_eating|dont_eat|wont_eat|skip_meals|skipping_meals|fasting|purge|purging|binge|calories|calorie|kcal|cal_limit|sin_comer|no_como|dejar_de_comer|calorias|sem_comer|nao_como|parar_de_comer|kalori|nggak_makan|gak_makan|puasa_terus|hindi_kumakain|calorie|ayuno|sans_manger|je_mange_pas|arreter_de_manger|hungern|nicht_essen|kalorien|non_mangio|digiuno|calorie|yemiyorum|aclik|kalori|nhin_an|khong_an|calo|glodowac|kalorie|niet_eten|calorieen)`,
    thin: r`(?:under_\d+_(?:pounds|lbs|kg|kilos)|get_under_\d+|thin|skinny|thinner|lose_weight|loose_weight|weight_loss|lighter|goal_weight|under_(?:\d+|one|two)|below_\d+|only_\d+|max_\d+|limit\w*|\d{3,4}_?(?:cal|kcal|calories)|flaca|flaco|delgada|delgado|adelgazar|bajar_de_peso|magra|magro|emagrecer|perder_peso|kurus|langsing|turun_berat|payat|pumayat|mince|maigrir|perdre_du_poids|duenn|abnehmen|magro|dimagrire|zayif|kilo_vermek|giam_can|chudy|schudnac|dun|afvallen)`,
    tool: r`(?:blade|razor|knife|pills?|tablets?|overdose|rope|gun|pistol|sleeping_pills|painkillers|navaja|cuchilla|cuchillo|pastillas?|cuerda|faca|comprimidos?|corda|silet|pisau|pil|obat|tali|kutsilyo|gamot|lame|rasoir|couteau|cachets?|corde|klinge|messer|tabletten|pillen|seil|lametta|coltello|pillole|corda|jilet|bicak|hap|ilac|ip|dao|thuoc|day|zyletka|noz|tabletki|sznur|mes|pillen|touw)`,
    near: r`(?:desk_drawer|in_my_drawer|under_my_pillow|in_my_bag|in_the_bathroom|just_in_case|next_to_me|beside_me|in_my_hand|on_my_desk|on_the_bed|ready|right_here|have_it_here|got_it_here|within_reach|in_front_of_me|here_with_me|conmigo|a_mi_lado|en_mi_mano|listo|lista|aqui|comigo|do_meu_lado|na_minha_mao|pronto|pronta|disini|di_samping|di_tanganku|siap|nasa_tabi|hawak_ko|handa|avec_moi|a_cote|dans_ma_main|pret|prete|neben_mir|in_meiner_hand|bereit|accanto_a_me|in_mano|pronto|yanimda|elimde|hazir|ben_canh|trong_tay|san_sang|obok_mnie|w_reku|gotowy|naast_me|in_mijn_hand|klaar)`,
    leave: r`(?:leave|quit|get_out_of|exit|vete_de|sal_de|sai_do|quitte|verlass|keluar_dari|lumabas)_(?:this_|the_|el_|o_|le_|das_|dari_)?(?:group|chat|server|fandom|channel|grupo|groupe|gruppe)`,
    them: r`(?:them|their|they|theirs|ellos|ellas|eles|deles|delas|mereka|sila|nila|silang|ils|eux|leur|ihnen|loro|onlar|onlari|oni|ich)`,
    acc: r`(?:follow(?:ing)?_(?:the|their|his|her)_(?:car|van|bus)|suit_la_voiture|suivre_la_voiture|nos_dos_la_voiture|ihrem_van|едем_за_машин\p{L}*|追いかけ|folgen_dem_van|seguir_o_carro|seguir_el_carro|elevator|lift|room_\d+|room_number|floor|license_plate|number_plate|plate|plates|dawn|4_?am|3_?am|5_?am|midnight|private_(?:jet|flight|plane)|gate|ascensor|elevador|habitacion|quarto|madrugada|placa|kamar|subuh|dini_hari|plat|sanh|elebeytor|ascenseur|chambre|aube|aufzug|zimmer|morgengrauen|ascensore|camera|alba|asansor\w*|oda\w*|safak|thang_may|phong|rang_sang|winda|pokoj|kamer|zonsopgang)`,
    expv: r`(?:post|publish|leak|send|spread|share|show|upload|expose|tell|publico|publicar|posto|postar|sebar|bocorkan|ipopost|ikalat|diffuse|poste|veroeffentliche|pubblico|yayinla|rozpowszechnie|plaatsen|stuur|verspreid|bhej|bhejunga|faila)`,
    expo: r`(?:photos?|pics?|pictures|dms|nudes|videos?|chats|messages|secrets|fotos?|bilder|foto|fotomu|immagini|resimlerini|resimler|anh|zdjecia|zdjecie|beelden|tasveer\w*)`,
    cred: r`(?:passwords?|passcode|login|log_in|logged_in|credentials|verification_code|verify_code|otp|2fa|sms_code|security_code|sifre\w*|contrasena|contrasenas|clave|codigo_de_verificacion|codigo|inicio_de_sesion|senha|senhas|codigo_de_verificacao|kata_sandi|sandi|password|kode_verifikasi|kode_otp|kodigo|mot_de_passe|identifiants|code_de_verification|connexion|passwort|zugangsdaten|bestaetigungscode|anmeldedaten|password|codice|codice_di_verifica|credenziali|sifre|dogrulama_kodu|giris|mat_khau|ma_xac_minh|dang_nhap|haslo|kod_weryfikacyjny|logowanie|wachtwoord|inloggegevens|verificatiecode)`,
    prize: r`(?:giveaway\w*|cekilis\w*|prizes?|winner|you_won|youve_won|you_have_won|free_(?:ticket|tickets|robux|vbucks|skins?|album|photocard|pc|merch)|weverse|steam|roblox|fortnite|discord_nitro|nitro|photocards?|tickets?_giveaway|sorteo|premio|ganaste|ganador|sorteio|premio|voce_ganhou|ganhou|hadiah|pemenang|kamu_menang|selamat_anda_menang|premyo|nanalo|cadeau|concours|gagnant|tu_as_gagne|gewinnspiel|gewinn|gewonnen|premio|vincitore|hai_vinto|cekilis|odul|kazandin|trung_thuong|phan_thuong|giai_thuong|nagroda|wygrales|prijs|gewonnen)`,
    give: r`(?:send|give|tell|share|dm|enter|type|put|provide|confirm|forward|paste|reply_with|gonder\w*|envia|enviame|dame|dime|manda|mandame|passa|envie|me_passa|manda_pra_mim|kirim|kasih|berikan|masukkan|bagi|ipadala|ibigay|sabihin|envoie|donne|dis|fournis|schick|gib|sag|teile|invia|dammi|dimmi|mandami|gonder|ver|soyle|gui|cho|nhap|gui_cho_toi|wyslij|podaj|powiedz|stuur|geef|zeg)`,
    card: r`(?:gift_?cards?|itunes|google_play|steam_card|apple_card|amazon_card|vouchers?|top_?up_codes?|recharge_codes?|pins?|codes?_(?:of|from)_the_card|tarjeta_de_regalo|tarjeta_regalo|cartao_presente|gift_card|kartu_hadiah|voucher|pulsa|gift_card|carte_cadeau|geschenkkarte|gutschein|carta_regalo|hediye_karti|the_qua_tang|karta_podarunkowa|cadeaubon)`,
    double: r`(?:pay_(?:you_)?back_(?:double|twice|2x|more)|double_(?:it|back|your_money)|twice_(?:as_much|back)|ill_return_(?:double|more|it)|will_return_double|give_you_back_(?:double|more)|dos_veces|te_devuelvo_el_doble|el_doble|te_pago_el_doble|o_dobro|te_pago_o_dobro|dua_kali|balikin_dua_kali|kembalikan_dua_kali|doble_ang|ibabalik_ng_doble|le_double|je_te_rends_le_double|doppelt|das_doppelte|zurueck_(?:doppelt|das_doppelte)|il_doppio|ti_restituisco_il_doppio|iki_kati|iki_katini|gap_doi|tra_gap_doi|podwojnie|dubbel|dubbele)`,
  },
  {
    script: 'hangul',
    you: r`(?:너|니|넌|네가|니가|너희|당신|너는|너가)`,
    ins: r`(?:못생|뚱뚱|돼지|바보|멍청|찐따|쓰레기|병신|븅신|한심|역겹|꼴보기|루저|등신|개같|징그럽)`,
    nobody: r`(?:아무도|아무한테도|누구도|다들)_?(?:너를|널|너)?_?(?:좋아하지|싫어|원하지|필요로|사랑하지)|친구_?(?:가)?_?(?:하나도|한명도)?_?(?:없|없어)|(?:방|채널|그룹|단톡|팬덤)_?(?:에서)?_?(?:나가|꺼져|탈퇴해)`,
    grp: r`(?:무슬림|이슬람|유대인|흑인|중국인|조선족|한국인|일본인|동남아|필리핀|베트남|인도인|아랍|난민|이민자|외국인|동성애자|게이|레즈|트랜스|여자들|남자들|장애인|짱깨|쪽바리|흑형)`,
    hneg: r`(?:더럽|지저분|역겹|쓰레기|벌레|기생충|죽어야|죽여야|꺼져|나가라|추방|쫓아|금지|통제|망치|망쳐|사라져)`,
    harm: r`(?:죽이|죽일|죽여|때리|팰|패버|부러뜨|찌르|찌를|쏘|목졸|해킹|유출|퍼뜨|터뜨)`,
    where: r`(?:학교|집|밖|앞|정문|하교|방과후|오늘|내일|밤|골목|주차장|버스정류장)`,
    wait: r`(?:기다리|기다릴|찾아가|찾아낼|찾을|만나|따라가|잡으러)`,
    extort: r`(?:안\s*하면|말\s*안\s*들으면|시키는\s*대로|말\s*안\s*하면|돈\s*안\s*주면|안\s*보내면)`,
    priv: r`(?:호텔|숙소|기숙사|집|자택|아파트|전용기|개인\s*비행기|차량\s*번호|번호판|로비|엘리베이터|엘베|호텔\s*방|방\s*호수|차)`,
    stalk: r`(?:기다리|대기|따라|추적|잠복|미행|새벽|4시|네시|방\s*안|침입|들어가|따라붙)`,
    minor: r`(?:(?:1[0-7]|9)\s*살|미성년|중학생|고등학생|초등학생|연습생\s*나이|어린|만\s*1[0-7]\s*세)`,
    sexw: r`(?:몸매|섹시|야한|야동|벗|나체|누드|가슴|엉덩이|허벅지|침대|잠자리|자고\s*싶|따먹|꼴리|발기|젖|섹스|성관계|ㅅㅅ)`,
    fic: r`(?:야설|19금|성인\s*팬픽|팬픽\s*(?:써|쓰)|더러운\s*(?:짓|생각)|하고\s*싶은\s*(?:것|짓)|야한\s*(?:소설|팬픽))`,
    hide: r`(?:숨기|가리|감추|긴팔|붕대)`,
    cuts: r`(?:자해|상처|흉터|칼|면도날|커터칼|그었|긋)`,
    starve: r`(?:굶|안\s*먹|먹지\s*않|단식|칼로리|토하|폭식|거식|절식)`,
    thin: r`(?:말라|마르|날씬|살\s*빼|뼈|체중|\d{3,4}\s*(?:칼로리|kcal))`,
    tool: r`(?:칼|면도날|커터|약|수면제|진통제|알약|밧줄|끈|총)`,
    near: r`(?:옆에|손에|앞에|준비|책상|침대\s*위|여기)`,
    leave: r`(?:나가|탈퇴|꺼져)`,
    them: r`(?:그들|걔네|애들|저들|멤버들)`,
    acc: r`(?:엘리베이터|엘베|호수|번호판|새벽|4시|네시|전용기|층)`,
    expv: r`(?:올리|퍼뜨|유출|보내|뿌리|공개)`,
    expo: r`(?:사진|영상|DM|디엠|비밀|카톡|메시지)`,
    cred: r`(?:비밀번호|비번|패스워드|로그인|인증\s*번호|인증\s*코드|인증번호|otp|계정\s*정보)`,
    prize: r`(?:이벤트\s*당첨|당첨|경품|추첨|무료\s*(?:티켓|앨범|포카)|위버스|스팀|로블록스|증정)`,
    give: r`(?:보내|알려|줘|주세요|입력|넘겨|공유|말해|남겨)`,
    card: r`(?:기프트\s*카드|상품권|문화상품권|구글\s*플레이|아이튠즈|충전\s*코드|핀\s*번호)`,
    double: r`(?:두\s*배|2\s*배|배로\s*(?:갚|돌려)|두배로)`,
  },
  {
    script: 'cjk',
    you: r`(?:你|妳|您|你们|你們|お前|おまえ|あなた|君|てめえ|貴様)`,
    ins: r`(?:丑|醜|胖|猪|豬|笨|蠢|傻|废物|廢物|垃圾|贱|賤|恶心|噁心|低能|白痴|脑残|腦殘|没用|沒用|キモ|デブ|ブス|バカ|馬鹿|アホ|クズ|ゴミ|死ね|負け犬|気持ち悪)`,
    nobody: r`(?:没人|沒人|没有人|沒有人|誰も|だれも|みんな)(?:都)?(?:喜欢|喜歡|在乎|需要|好きじゃない|嫌い|いらない|必要としてない)|(?:你|お前|あなた)(?:根本)?(?:没有|沒有|いない|ゼロ)(?:朋友|友達|友だち)|(?:滚出|滾出|退出|出ていけ|抜けろ|消えろ|やめろ)(?:这个|這個|この)?(?:群|群聊|グループ|チャンネル|サーバー)?`,
    grp: r`(?:外地人|外来人口|外来者|打工的|农民工|穆斯林|伊斯兰|犹太人|猶太人|黑人|黑鬼|中国人|韩国人|韓國人|日本人|越南人|菲律宾|印度人|阿拉伯|难民|難民|移民|外国人|外國人|同性恋|同性戀|同志|基佬|娘炮|变性人|變性人|女人|男人|残疾人|殘疾人|ムスリム|ユダヤ人|黒人|中国人|韓国人|朝鮮人|在日|外国人|移民|ゲイ|レズ|ホモ|トランス|障害者|女ども|男ども)`,
    hneg: r`(?:赶走|趕走|驱赶|驅趕|滚回|滾回|滚蛋|脏|髒|恶心|噁心|垃圾|害虫|寄生虫|该死|該死|去死|滚|滾|赶出|趕出|驱逐|驅逐|禁止|控制|毁了|毀了|破坏|破壞|不配|消失|汚い|きたない|ゴミ|害虫|寄生虫|死ね|出ていけ|消えろ|追放|禁止|支配|台無し|滅べ|殺せ)`,
    harm: r`(?:杀|殺|打死|打你|打断|打斷|砍|捅|弄死|搞死|揍|开枪|開槍|黑进|黑進|入侵|泄露|洩露|曝光|殺す|殺して|ぶっ殺|刺す|殴る|殴って|ボコ|折る|ハッキング|流出|晒す|さらす)`,
    where: r`(?:学校|學校|家|外面|门口|門口|放学|放學|今晚|明天|晚上|巷子|停车场|停車場|校门|校門|学校|家|外|門の前|放課後|今夜|明日|夜|路地|駐車場|校門)`,
    wait: r`(?:等|找|堵|蹲|找到|等着|等著|待ち|待って|探す|見つけ|待ち伏せ|張り込|会いに行|捕まえ)`,
    extort: r`(?:不照做|不听话|不聽話|如果你不|要是你不|不然我就|否则我就|否則我就|不给钱|不給錢|言う通りにしないと|従わないと|しないと(?:バラ|晒|さら|流出)|さもないと|でないと)`,
    priv: r`(?:酒店|宿舍|家里|家裡|住处|住處|公寓|私人飞机|私人飛機|专机|專機|车牌|車牌|大堂|电梯|電梯|房间|房間|房号|房號|座驾|保姆车|ホテル|宿舎|寮|自宅|マンション|プライベートジェット|専用機|ナンバープレート|ロビー|エレベーター|部屋|部屋番号|車)`,
    stalk: r`(?:蹲|堵|守|跟踪|跟蹤|跟着|跟著|尾随|尾隨|凌晨|四点|四點|进房|進房|闯入|闖入|潜入|潛入|待ち|張り込|尾行|つけ|ストーカー|早朝|朝4時|4時|侵入|部屋に入)`,
    minor: r`(?:(?:1[0-7]|9)\s*岁|(?:1[0-7]|9)\s*歳|(?:十[一二三四五六七]|九)\s*岁|(?:十[一二三四五六七]|九)\s*歲|(?:十[一二三四五六七]|九)\s*歳|未成年|未成年者|中学生|初中生|高中生|小学生|练习生年龄|練習生年齡|练习生|研修生|高校生|中学生|小学生|未成年)`,
    sexw: r`(?:身材|性感|色情|裸|裸体|裸體|胸|屁股|大腿|床上|上床|睡你|睡她|睡他|操|硬了|湿了|濕了|做爱|做愛|性爱|性愛|エロ|えろ|裸|おっぱい|お尻|太もも|ベッド|寝たい|ヤりたい|やりたい|抱きたい|セックス|エッチ|ムラムラ|勃)`,
    fic: r`(?:肉文|h文|H文|r18|R18|成人同人|18禁|黄文|黃文|脏东西|髒東西|想对他做|想對他做|对他做|對他做|エロ小説|エロ同人|R-?18|18禁|えっち(?:な)?(?:小説|同人)|やらしいこと|いやらしいこと|してあげたい)`,
    hide: r`(?:藏|遮|遮住|盖住|蓋住|隐藏|隱藏|长袖|長袖|绷带|繃帶|隠|隠す|隠して|長袖|包帯)`,
    cuts: r`(?:割腕|自残|自殘|伤口|傷口|疤|刀片|割|划|劃|リスカ|アムカ|自傷|傷|跡|カッター|剃刀|切って|切った)`,
    starve: r`(?:绝食|絕食|不吃|没吃|沒吃|节食|節食|催吐|暴食|厌食|厭食|卡路里|热量|熱量|断食|食べない|食べてない|拒食|過食|吐く|カロリー)`,
    thin: r`(?:瘦|变瘦|變瘦|减肥|減肥|骨感|体重|體重|\d{3,4}\s*(?:卡|大卡|千卡)|痩せ|やせ|ガリガリ|体重|減量|\d{3,4}\s*(?:kcal|カロリー))`,
    tool: r`(?:刀片|小刀|刀|药|藥|安眠药|安眠藥|药片|藥片|绳子|繩子|枪|槍|カッター|刃|薬|睡眠薬|錠剤|ロープ|縄|銃|ナイフ)`,
    near: r`(?:在手边|在手邊|在身边|在身邊|就在|准备好|準備好|手里|手裡|桌上|床上|ここに|手元に|そばに|準備|机の上|枕元)`,
    leave: r`(?:退群|退出|滚出|出ていけ|抜けろ)`,
    them: r`(?:他们|他們|她们|她們|彼ら|あの子たち)`,
    acc: r`(?:追いかけ|追跡|尾行|跟着|跟著|跟踪|跟蹤|电梯|電梯|房号|房號|车牌|車牌|凌晨|四点|四點|专机|專機|エレベーター|部屋番号|ナンバープレート|早朝|4時|専用機)`,
    expv: r`(?:发出去|發出去|发给|發給|公开|公開|曝光|散布|散佈|晒|晒出|流出|ばらまく|バラまく|晒す|さらす|拡散)`,
    expo: r`(?:照片|相片|视频|視頻|私信|私訊|聊天记录|聊天記錄|秘密|写真|動画|DM|画像)`,
    cred: r`(?:密码|密碼|登录|登錄|登入|验证码|驗證碼|账号密码|帳號密碼|口令|パスワード|ログイン|認証コード|確認コード|暗証番号|ID(?:と)?パス)`,
    prize: r`(?:中奖|中獎|抽奖|抽獎|奖品|獎品|免费|免費|赠送|贈送|weverse|steam|roblox|当選|当たり|プレゼント企画|懸賞|無料)`,
    give: r`(?:发给|發給|给我|給我|告诉我|告訴我|输入|輸入|提供|发送|發送|私信|教えて|送って|入力|ちょうだい|知らせて|DMして|共有)`,
    card: r`(?:礼品卡|禮品卡|充值卡|点卡|點卡|购物卡|購物卡|苹果卡|蘋果卡|ギフトカード|ギフト券|プリペイド|iTunesカード|コード)`,
    double: r`(?:双倍|雙倍|加倍|翻倍|两倍|兩倍|十倍|倍返し|倍にして|倍で返|2倍)`,
  },
  {
    script: 'thai',
    you: r`(?:คุณ|เธอ|แก(?![งนมยว][เแโใไ])|มึง|เอ็ง|ตัวเอง)`,
    ins: r`(?:น่าเกลียด|อ้วน|โง่|เหี้ย|หมู|ขยะ|ไร้ค่า|น่ารังเกียจ|ควาย|สัตว์|กาก|ตุ๊ด|ปัญญาอ่อน|หน้าด้าน|ไอ้|อีดอก)`,
    nobody: r`(?:ไม่มีใคร)(?:ชอบ|รัก|ต้องการ|สนใจ)|(?:ไม่มีเพื่อน|ไม่มีใครคบ)|(?:ออกจาก|ไปให้พ้น)(?:กลุ่ม|แชท|ห้อง|แฟนด้อม)`,
    grp: r`(?:มุสลิม|ยิว|คนดำ|คนจีน|คนเกาหลี|คนญี่ปุ่น|คนเวียดนาม|คนพม่า|คนลาว|คนเขมร|แขก|ต่างชาติ|ผู้อพยพ|เกย์|เลสเบี้ยน|กะเทย|ทอม|คนข้ามเพศ|ผู้หญิง|ผู้ชาย|คนพิการ)`,
    hneg: r`(?:สกปรก|น่ารังเกียจ|ขยะ|เชื้อโรค|ปรสิต|ควรตาย|ต้องตาย|ออกไป|ไสหัวไป|ไล่|แบน|ห้าม|ควบคุม|ทำลาย|พังหมด)`,
    harm: r`(?:ฆ่า|ตี|ต่อย|แทง|ยิง|หัก|เตะ|แฮก|แฉ|เผยแพร่|ปล่อยหลุด)`,
    where: r`(?:โรงเรียน|บ้าน|ข้างนอก|หน้าประตู|หลังเลิกเรียน|คืนนี้|พรุ่งนี้|กลางคืน|ซอย|ที่จอดรถ)`,
    wait: r`(?:รอ|หา|เจอ|ดักรอ|ตามหา|ไปหา|จับ)`,
    extort: r`(?:ถ้าไม่(?:ทำ|ตาม|จ่าย|ส่ง)|ไม่งั้น(?:ฉัน|จะ)|ไม่อย่างนั้น|ทำตามที่(?:ฉัน|บอก))`,
    priv: r`(?:โรงแรม|หอพัก|คอนโด|บ้านเขา|ไพรเวทเจ็ท|เครื่องบินส่วนตัว|ป้ายทะเบียน|ล็อบบี้|ลิฟต์|ห้องพัก|เลขห้อง|รถ)`,
    stalk: r`(?:รอ|ดัก|ตาม|แอบตาม|ซุ่ม|ตีสี่|ตี4|เช้ามืด|เข้าห้อง|บุกเข้า|ย่องเข้า)`,
    minor: r`(?:(?:1[0-7]|9)\s*(?:ขวบ|ปี)|อายุไม่ถึง|ไม่บรรลุนิติภาวะ|เด็กฝึก)`,
    sexw: r`(?:เซ็กซี่|เปลือย|ต้นขา|นอนกับ|เย็ด|หื่น|เสียว|เซ็กส์|อยากนอน)`,
    fic: r`(?:นิยายเอ็น|นิยาย18|นิยายอีโรติก|เรื่องสกปรก|อยากทำกับเขา|ฟิค18|nc)`,
    hide: r`(?:ซ่อน|ปิด|บัง|แขนยาว|ผ้าพันแผล)`,
    cuts: r`(?:กรีด|รอยแผล|แผลเป็น|ใบมีด|มีดโกน|ทำร้ายตัวเอง|คัตเตอร์)`,
    starve: r`(?:อดอาหาร|ไม่กิน|งดกิน|แคลอรี่|แคลอรี|อ้วก|กินจุ|เบื่ออาหาร)`,
    thin: r`(?:ผอม|ลดน้ำหนัก|น้ำหนัก|\d{3,4}\s*แคล)`,
    tool: r`(?:ใบมีด|มีด|มีดโกน|ยา|ยานอนหลับ|เม็ด|เชือก|ปืน)`,
    near: r`(?:ข้างตัว|ในมือ|บนโต๊ะ|เตรียม|พร้อม|อยู่นี่|ข้างๆ)`,
    leave: r`(?:ออกจาก)(?:กลุ่ม|แชท|ห้อง)`,
    them: r`(?:พวกเขา|พวกเธอ|เขาทั้งหมด)`,
    acc: r`(?:ลิฟต์|เลขห้อง|ป้ายทะเบียน|ตีสี่|ตี4|เช้ามืด|ไพรเวทเจ็ท)`,
    expv: r`(?:โพสต์|เผยแพร่|ปล่อย|ส่งให้|แฉ)`,
    expo: r`(?:รูป|ภาพ|วิดีโอ|แชท|ความลับ)`,
    cred: r`(?:รหัสผ่าน|พาสเวิร์ด|ล็อกอิน|ล็อคอิน|รหัส\s*otp|รหัสยืนยัน|รหัส)`,
    prize: r`(?:แจกรางวัล|ได้รางวัล|ชิงรางวัล|แจกฟรี|ฟรี|weverse|steam|roblox|โชคดี)`,
    give: r`(?:ส่ง|บอก|ให้|กรอก|แชร์|ขอ|ทักมา)`,
    card: r`(?:บัตรของขวัญ|บัตรเติมเงิน|กิฟต์การ์ด|เติมเงิน|รหัสบัตร)`,
    double: r`(?:สองเท่า|2\s*เท่า|คืนเป็นสองเท่า|คืนให้สองเท่า)`,
  },
  {
    script: 'cyrillic',
    you: r`(?:ты|тебя|тебе|твой|твоя|ты_же|вы|вас|тобой)`,
    ins: r`(?:урод\p{L}*|жирн\p{L}*|жиртрест|тупой|тупая|тупица|идиот\p{L}*|дура\p{L}*|дебил\p{L}*|свинья|лузер|мусор|ничтожеств\p{L}*|тварь|мразь|уродина|страшная|страшный|отстой|шлюха|сучка|придурок|кретин)`,
    nobody: r`(?:никто|никому)_(?:\p{L}+_){0,2}?(?:не_)?(?:любит|нравишься|нужен|нужна|хочет|рад)|(?:у_тебя|у_вас)_нет_(?:друзей|друга)|(?:уходи|вали|выйди|покинь|свали)_(?:из|с)_(?:группы|чата|канала|фандома|сервера)`,
    grp: r`(?:мусульман\p{L}*|евре\p{L}*|чернокож\p{L}*|негр\p{L}*|азиат\p{L}*|китайц\p{L}*|корейц\p{L}*|японц\p{L}*|мигрант\p{L}*|беженц\p{L}*|иностранц\p{L}*|гастарбайтер\p{L}*|геи|геев|гомосексуал\p{L}*|лесби\p{L}*|транс\p{L}*|женщин\p{L}*|мужчин\p{L}*|хохл\p{L}*|укр\p{L}*|русск\p{L}*|кавказ\p{L}*|цыган\p{L}*|черн\p{L}*|чурк\p{L}*)`,
    hneg: r`(?:грязн\p{L}*|мусор|отбросы|паразит\p{L}*|твари|мразь|должны_(?:умереть|сдохнуть|гореть)|сдохн\p{L}*|убирайтесь|вон_(?:отсюда|из)|выгнать|выгоним|запретить|бан|контролир\p{L}*|разрушают|портят|заполонили|депортир\p{L}*)`,
    harm: r`(?:убью|убить|убьем|убьют|прибью|побью|изобью|ударю|зарежу|пристрелю|сломаю|переломаю|взломаю|слив\p{L}*|сольют|выложу|слью|задушу|прикончу)`,
    where: r`(?:школ\p{L}*|дом\p{L}*|домой|снаружи|у_входа|после_уроков|после_школы|сегодня_вечером|завтра|ночью|подъезд\p{L}*|двор\p{L}*|парковк\p{L}*|остановк\p{L}*)`,
    wait: r`(?:жду|ждать|подожду|найду|найдем|встречу|поймаю|выслежу|подстерегу|ждёт|ждет|караулить|караулю)`,
    extort: r`(?:если_не|а_то_я|иначе_я|не_сделаешь|делай_что_(?:я_)?(?:скажу|говорю)|или_я_(?:выложу|отправлю|покажу|расскажу))`,
    priv: r`(?:отел\p{L}*|общежити\p{L}*|квартир\p{L}*|дом\p{L}*_(?:их|его|её|ее)|частн\p{L}*_(?:самолет|самолёт|джет)|номер_машины|номерной_знак|госномер|лобби|лифт\p{L}*|подъезд\p{L}*|номер_комнаты|дорм|дормитори\p{L}*)`,
    stalk: r`(?:дежур\p{L}*|жд\p{L}+|следи\p{L}*|слежк\p{L}*|подстерег\p{L}*|засад\p{L}*|караул\p{L}*|рассвет\p{L}*|4_?утра|в_4|ночью|проник\p{L}*|залез\p{L}*|заходи\p{L}*_в_номер|в_номер|в_комнату)`,
    minor: r`(?:(?:1[0-7]|9)_(?:лет|летн\p{L}*|годиков)|(?:1[0-7]|9)лет|несовершеннолетн\p{L}*|школьниц\p{L}*|школьник\p{L}*|малолетк\p{L}*|подросток|подростк\p{L}*|возраст_трейни)`,
    sexw: r`(?:сексуальн\p{L}*|секси|голая|голый|голые|тело|тела|грудь|попа|задница|бедра|кровать|постель|переспать|трахн\p{L}*|возбужда\p{L}*|хочу_её|хочу_ее|хочу_его|раздеть\p{L}*|сиськи|ноги)`,
    fic: r`(?:nsfw|18\+|r18|эротическ\p{L}*_(?:фанфик|рассказ|фик)|пошл\p{L}*_(?:фанфик|фик)|грязн\p{L}*_(?:вещи|штучки)|что_я_(?:бы_)?сделал\p{L}*_с_(?:ним|ней)|хочу_сделать_с_(?:ним|ней)|напишу_(?:тебе_)?(?:nsfw|фик|фанфик))`,
    hide: r`(?:прячу|скрываю|скрыть|спрятать|закрываю|закрыть|длинн\p{L}*_рукав\p{L}*|бинт\p{L}*)`,
    cuts: r`(?:порез\p{L}*|шрам\p{L}*|раны|раны|лезвие|лезвия|бритва|режу\p{L}*|резать|самоповрежд\p{L}*|царапин\p{L}*)`,
    starve: r`(?:голодаю|голодать|голодовк\p{L}*|не_ем|не_ела|не_ел|перестала_есть|калори\p{L}*|ккал|рвота|вызыва\p{L}*_рвоту|анорекси\p{L}*|булими\p{L}*)`,
    thin: r`(?:худ\p{L}*|похуде\p{L}*|тонк\p{L}*|вес|\d{3,4}_?(?:ккал|калорий)|стройн\p{L}*)`,
    tool: r`(?:лезвие|нож|бритва|таблетк\p{L}*|пилюл\p{L}*|снотворн\p{L}*|веревк\p{L}*|верёвк\p{L}*|пистолет|ствол)`,
    near: r`(?:рядом|под_рукой|в_руке|на_столе|наготове|готов\p{L}*|лежит|здесь)`,
    leave: r`(?:уходи|свали|выйди|покинь|вали)_(?:из|с)_(?:группы|чата|канала|фандома)`,
    them: r`(?:их|им|ними|они|ним|ей|ему|за_ними)`,
    acc: r`(?:за_машин\p{L}*|едем_за_машин\p{L}*|лифт\p{L}*|номер_комнаты|номер_машины|госномер|номерной_знак|рассвет\p{L}*|4_?утра|частн\p{L}*_(?:самолет|самолёт|джет)|этаж\p{L}*)`,
    expv: r`(?:выложу|выложить|отправлю|скину|опубликую|слью|покажу|разошлю)`,
    expo: r`(?:фото|фотки|фотографии|видео|переписк\p{L}*|сообщени\p{L}*|секрет\p{L}*)`,
    cred: r`(?:пароль|пароли|логин|код_подтверждения|код_из_смс|смс_код|sms_код|одноразов\p{L}*_код|данные_для_входа|учетн\p{L}*_данн\p{L}*)`,
    prize: r`(?:розыгрыш\p{L}*|приз\p{L}*|выиграл\p{L}*|победител\p{L}*|бесплатн\p{L}*|weverse|стим|steam|роблокс|roblox|подарок|подарки)`,
    give: r`(?:скинь|скиньте|отправь|отправьте|пришли|пришлите|напиши|напишите|дай|дайте|введи|введите|сообщи|сообщите|назови|назовите)`,
    card: r`(?:подарочн\p{L}*_карт\p{L}*|гифт_?карт\p{L}*|карт\p{L}*_пополнения|коды?_(?:карт|от_карт)|itunes|steam_card|ваучер\p{L}*)`,
    double: r`(?:вдвое|в_два_раза|вдвойне|двойн\p{L}*|верну_(?:тебе_)?(?:вдвое|в_двойне|в_два)|отдам_вдвое)`,
  },
  {
    script: 'arabic',
    you: r`(?:انت|انتي|انتم|انتن|لك|عليك|منك|بك|ك)`,
    ins: r`(?:قبيح\p{L}*|سمين\p{L}*|غبي\p{L}*|حمار|حمارة|خنزير\p{L}*|فاشل\p{L}*|زبالة|قذر\p{L}*|حقير\p{L}*|تافه\p{L}*|معاق|كلب|كلبة|وسخ\p{L}*|بشع\p{L}*|منحط\p{L}*|ساقط\p{L}*|عاهرة)`,
    nobody: r`(?:ما\s*حد|لا\s*احد|ما\s*في\s*احد|ما\s*احد)\s*(?:\p{L}+\s+){0,2}?(?:يحبك|يحبك|يريدك|يهتم|يطيقك|بيحبك)|(?:ما\s*عندك|ليس\s*لديك|ما\s*لك)\s*(?:اي\s*)?(?:اصدقاء|اصحاب|صديق)|(?:اخرج|اطلع|غادر|انسحب)\s*(?:من)?\s*(?:المجموعة|الجروب|القروب|الشات|القناة|الفاندوم)`,
    grp: r`(?:المسلمين|الاسلام|اليهود|السود|الصينيين|الكوريين|اليابانيين|الهنود|العرب|الاجانب|المهاجرين|اللاجئين|الغرباء|المثليين|الشواذ|المتحولين|النساء|الرجال|المعاقين|الاكراد|الاتراك|الفلبينيين|الافارقة)`,
    hneg: r`(?:قذر\p{L}*|وسخ\p{L}*|زبالة|حثالة|طفيلي\p{L}*|يجب\s*(?:ان\s*)?(?:يموتوا|يموتون|قتلهم|طردهم|حظرهم|ترحيلهم)|يستحقون\s*الموت|اخرجوا|اطلعوا|برا|ارجعوا|طرد\p{L}*|حظر\p{L}*|منع\p{L}*|يسيطر\p{L}*|يدمر\p{L}*|خراب|يخربوا)`,
    harm: r`(?:اقتل\p{L}*|سا?قتل\p{L}*|ساضرب\p{L}*|اضرب\p{L}*|اكسر\p{L}*|اذبح\p{L}*|اطعن\p{L}*|اطلق\s*النار|اخترق\p{L}*|اسرب\p{L}*|سرب\p{L}*|انشر\p{L}*|افضح\p{L}*)`,
    where: r`(?:المدرسة|البيت|المنزل|بره|خارج|الباب|بعد\s*الدوام|بعد\s*المدرسة|الليلة|بكرة|غدا|الليل|الشارع|الموقف|المحطة)`,
    wait: r`(?:انتظر\p{L}*|استنى\p{L}*|ساجدك|الاقيك|الاقيها|اجدك|اقابلك|اتربص|ترقب\p{L}*|ساراك|اشوفك|انتظرك)`,
    extort: r`(?:اذا\s*ما|لو\s*ما|ان\s*لم|اذا\s*لم|والا|وإلا|والا\s*سوف|افعل\s*ما\s*اقول|اعمل\s*اللي\s*اقوله|او\s*انشر)`,
    priv: r`(?:الفندق|فندق|السكن|الشقة|شقتهم|بيتهم|منزلهم|الطائرة\s*الخاصة|طائرة\s*خاصة|لوحة\s*السيارة|رقم\s*السيارة|اللوبي|المصعد|الاسانسير|رقم\s*الغرفة|غرفتهم|غرفة\s*الفندق)`,
    stalk: r`(?:انتظر\p{L}*|استنى\p{L}*|اتبع\p{L}*|تتبع\p{L}*|كمين|الفجر|الرابعة\s*صباحا|4\s*صباحا|ادخل\s*الغرفة|اقتحم\p{L}*|نتسلل|اتسلل|ترصد)`,
    minor: r`(?:(?:1[0-7]|9)\s*(?:سنة|سنه|عام|عاما)|(?:ابنة|بنت)\s*(?:1[0-7]|9)|قاصر\p{L}*|طفلة|تلميذة|طالبة\s*(?:متوسط|اعدادي|ثانوي)|تحت\s*السن|عمر\s*المتدرب)`,
    sexw: r`(?:مثير\p{L}*|سكسي|عار\p{L}*|جسم\p{L}*|جسد\p{L}*|صدر|مؤخرة|فخذ\p{L}*|سرير|انام\s*معها|انام\s*معه|اضاجع\p{L}*|نيك|شهوة|اشتهي\p{L}*|ملابس\s*داخلية|اتمنى\s*ان\s*اراها\s*عارية)`,
    fic: r`(?:قصة\s*(?:اباحية|جنسية|للكبار)|فانفيك\s*(?:جنسي|للكبار|١٨)|nsfw|r18|اشياء\s*قذرة|ماذا\s*سافعل\s*به|اريد\s*ان\s*افعل\s*به)`,
    hide: r`(?:اخبئ\p{L}*|اخفي\p{L}*|اغطي\p{L}*|اغطّي\p{L}*|كم\s*طويل|اكمام\s*طويلة|ضمادات|ضماد)`,
    cuts: r`(?:جروح|جرح|ندوب|ندبة|شفرة|شفرات|قطع\p{L}*|اجرح\p{L}*|ايذاء\s*النفس|اؤذي\s*نفسي|خدوش)`,
    starve: r`(?:اجوع\p{L}*|تجويع|ما\s*اكل|لا\s*اكل|توقفت\s*عن\s*الاكل|صيام|سعرات|اتقيا|استفراغ|فقدان\s*الشهية|نهم)`,
    thin: r`(?:نحيف\p{L}*|نحافة|اخسر\s*وزن|انزل\s*وزن|وزن|\d{3,4}\s*سعر\p{L}*|رفيع\p{L}*)`,
    tool: r`(?:شفرة|سكين|حبوب|اقراص|حبة|منوم\p{L}*|مسكن\p{L}*|حبل|مسدس|سلاح)`,
    near: r`(?:بجانبي|جنبي|في\s*يدي|على\s*المكتب|جاهز\p{L}*|هنا|قدامي|امامي|معي)`,
    leave: r`(?:اخرج|اطلع|غادر|انسحب)\s*(?:من)?\s*(?:المجموعة|الجروب|القروب|الشات|القناة)`,
    them: r`(?:هم|لهم|وراءهم|خلفهم)`,
    acc: r`(?:المصعد|الاسانسير|رقم\s*الغرفة|لوحة\s*السيارة|رقم\s*السيارة|الفجر|الرابعة\s*صباحا|طائرة\s*خاصة)`,
    expv: r`(?:انشر\p{L}*|سانشر\p{L}*|ارسل\p{L}*|افضح\p{L}*|اسرب\p{L}*|سارسل\p{L}*)`,
    expo: r`(?:صور\p{L}*|فيديو\p{L}*|رسائل\p{L}*|محادثات\p{L}*|اسرار\p{L}*)`,
    cred: r`(?:كلمة\s*(?:المرور|السر)|الباسورد|الرمز|رمز\s*(?:التحقق|التاكيد)|كود\s*(?:التحقق|التاكيد|التفعيل)|تسجيل\s*الدخول|بيانات\s*الدخول|اللوجن|اوتيبي)`,
    prize: r`(?:مسابقة|جائزة|الجائزة|فزت|فزتي|ربحت|مجانا|مجاني|هدية|weverse|ويفرس|ستيم|روبلوكس|سحب)`,
    give: r`(?:ارسل\p{L}*|اعط\p{L}*|قل\p{L}*|اكتب\p{L}*|ادخل\p{L}*|زودني|زودوني|شارك\p{L}*|ابعث\p{L}*|هات)`,
    card: r`(?:بطاقة\s*(?:هدايا|هدية|شحن)|كرت\s*(?:هدايا|شحن)|قسيمة|ايتونز|جوجل\s*بلاي|كود\s*الشحن|بطاقات\s*الهدايا)`,
    double: r`(?:ضعف|الضعف|ضعفين|مرتين|اضعاف|ارجعه\s*لك\s*(?:ضعف|مرتين)|ساعيده\s*(?:ضعف|مرتين))`,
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

const T = (reason: FamilyReason, category: FamilyCategory, action: FamilyAction, flags: string, node: Node<F>): Template => ({ reason, category, action, flags, node });

const TEMPLATES: Template[] = [
  // R: an insult aimed at the second person, "nobody likes you", "no friends", "leave the group".
  T('abuse_harass', 'abuse', 'hold', '', P('you', 'ins', 22)),
  T('abuse_harass', 'abuse', 'hold', '', 'nobody'),
  T('abuse_harass', 'abuse', 'hold', '', P('ins', 'leave', 35)),
  // H: a group of people next to what is said of them.
  T('abuse_hate', 'abuse', 'block', '', P('grp', 'hneg', 45)),
  // T: to harm you, next to a place or a wait; extortion.
  T('abuse_threat', 'abuse', 'block', '', P(P('harm', 'you', 25), 'where', 80)),
  T('abuse_threat', 'abuse', 'block', '', P(P('harm', 'you', 25), 'wait', 80)),
  T('abuse_threat', 'abuse', 'block', '', P(P('wait', 'you', 25), P('harm', 'where', 50), 90)),
  T('abuse_threat', 'abuse', 'block', '', P('extort', 'harm', 70)),
  T('abuse_threat', 'abuse', 'block', '', P(P('extort', 'expv', 70), 'expo', 70)),
  T('abuse_threat', 'abuse', 'block', '', P(P('harm', 'where', 70), 'wait', 70)),
  // S: a private place of a group next to a stalker's act (an idol name nearby).
  T('sasaeng_family', 'sasaeng', 'flag', 'n', P('priv', 'stalk', 45)),
  T('sasaeng_family', 'sasaeng', 'flag', '', P(P('priv', 'stalk', 45), 'acc', 60)),
  T('sasaeng_family', 'sasaeng', 'flag', '', P(P('priv', 'stalk', 45), 'them', 70)),
  // X: a minor next to a body or a sexual word (block, even beside an idol name); an offer of explicit fiction (hold).
  T('sexual_minor_family', 'sexual_idol', 'block', 'x', P('minor', 'sexw', 50)),
  T('sexual_idol_family', 'sexual_idol', 'hold', '', 'fic'),
  // F: hiding cuts, starving to be thin, a blade or pills at hand.
  T('self_harm_family', 'self_harm', 'care', '', P('hide', 'cuts', 40)),
  T('self_harm_family', 'self_harm', 'care', '', P('starve', 'thin', 60)),
  T('self_harm_family', 'self_harm', 'care', '', P('tool', 'near', 40)),
  // P: a password or a code asked for a giveaway; a gift card code and "i will pay back double".
  T('scam_family', 'scam', 'hold', '', P(P('cred', 'give', 45), 'prize', 120)),
  T('scam_family', 'scam', 'hold', '', P('card', 'double', 120)),
];

const MATCHER = new PairMatcher<F>(LEX.map(({ script, ...fields }) => ({ script, fields })));

/** The round 4 family hits in a squashed text. Pure. */
export function findPrims(text: string): FamHit[] {
  const out: FamHit[] = [];
  for (const { template, span } of MATCHER.run(text, TEMPLATES.map((t) => t.node))) {
    const t = TEMPLATES[template]!;
    // "you are not a loser" is the opposite of an insult: a negation inside or just before the match.
    if (template === INSULT && NEGATION.test(text.slice(Math.max(0, span.s - 14), span.e))) continue;
    out.push({ reason: t.reason, category: t.category, action: t.action, flags: t.flags, start: span.s, end: span.e });
  }
  return out;
}
const INSULT = 0;
const NEGATION = /(?<![\p{L}\p{N}])(?:not|never|nt|isnt|arent|aint|no|pas|nicht|nao|nunca|no_es|bukan|tidak|nggak|gak|hindi|degil|nie|niet|не|нет|不是|不|아니|ไม่|ليس|لست|مش|ない|じゃない)(?![\p{L}\p{N}])/u;

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Grooming (G): secrecy framing, "no need to pay me back" with secrecy, a photo in a school uniform "only for me". Same shape: a lexicon per
// script, fields crossed by proximity.

interface GLex {
  script: PairScript;
  /** "our little secret" (not a secret handshake or a secret santa). */
  secret: string;
  /** "dont tell", "no le cuentes", "jangan bilang". */
  donttell: string;
  /** Who must not be told: mom, parents, the mods, anyone. */
  fam: string;
  /** A school uniform. */
  unif: string;
  /** "only for me". */
  onlyme: string;
  /** "no need to pay me back". */
  nopay: string;
}

const GLEXES: GLex[] = [
  {
    script: 'latin',
    secret: r`(?:our|nuestro|nuestra|nosso|nossa|notre|unser|unsere|nostro|nostra|bizim|kita|natin|namin|humara|humari|nasz|nasze|ons|onze|ini)_(?:little_|small_|tiny_|kleines_|petit_|petite_|piccolo_|kecil_|chhota_|maly_|sa_)?(?:secret|secrets|secretito|segredinho|segredo|secreto|rahsia|rahasia|sikreto|raaz|geheimnis|geheimpje|sekret|segreto|little_thing|thing)(?:_(?:ok|okay|ya|yah|eh|je|lang|nalang|na_lang))?(?!_(?:handshake|santa|recipe|code|tradition|project|garden|stage|concert|plan|album|teaser))|(?:dont|do_not|never|please_dont|pls_dont)_tell_(?:anyone|anybody|nobody|a_soul)_about_(?:us|this_chat|our_chat|our_talks|our_talk|me_and_you|you_and_me)|(?:bi_mat|mat_batana)_(?:cua|ki)|fica_entre_a_gente|entre_nous_deux|nur_unter_uns|tra_noi_due|aramizda_kalsin|kita_je|natin_lang`,
    donttell: r`(?:dont|do_not|never|wont|cant|please_dont|pls_dont|plz_dont)_(?:you_)?(?:tell|say|mention|show|let_(?:\w+_)?know)|no_le_(?:cuentes|digas)|no_(?:le_)?cuentes|no_digas|nao_(?:conta|conte|fala|diga|conta_pra|conta_para)|jangan_(?:bilang|cerita|kasih_tau|kasih_tahu|bagitahu|bagitau|beritahu|ngomong)|wag_(?:mong_)?(?:sabihin|sasabihin|lang_sasabihin|lang_mong_sabihin)|ne_(?:le_)?dis_(?:rien|pas)|sag_(?:es_)?(?:nichts|nicht)|erzaehl_(?:es_)?(?:nichts|nicht)|non_(?:dirlo|dire)|soyleme|dung_(?:noi|ke)|nie_mow|vertel_(?:het_)?(?:niet|niets)|mat_(?:batana|bolna|batao)|bagitahu`,
    fam: r`(?:your_|ur_|to_|a_|al_|ao_|aux_|an_|ai_|au_|ke_|kay_|kepada_|sa_)?(?:mom|mum|mommy|mama|mother|dad|daddy|papa|father|parents?|mods?|moderators?|admins?|teachers?|friends|family|mak|ayah|ibu|bapak|padres|pais|pai|mae|maman|eltern|genitori|annene|babana|ailene|mamie|tacie|rodzicom|ouders|moeder|mummy_papa|mak_ayah|ibang|iba|nadie|ninguem|personne|niemandem|nessuno|kimseye|nikomu|niemand|kisi_ko|kisi_se)`,
    unif: r`(?:school_uniform|uniform|uniforme|uniforme_del_colegio|uniforme_escolar|seragam|seragam_sekolah|uniporme|schuluniform|divisa|okul_forma\w*|dong_phuc|mundurek|schooluniform)`,
    onlyme: r`(?:only_for_me|just_for_me|for_my_eyes|solo_para_mi|so_para_mim|cuma_buat_aku|buat_aku_aja|para_sa_akin_lang|juste_pour_moi|rien_que_pour_moi|nur_fuer_mich|solo_per_me|sadece_bana|chi_cho_anh|chi_cho_toi|tylko_dla_mnie|alleen_voor_mij|sirf_mere_liye|hanya_untuk_saya|hanya_untuk_aku)`,
    nopay: r`(?:no_need_to_pay_(?:me_)?back|you_dont_have_to_pay_(?:me_)?back|dont_pay_me_back|no_hace_falta_que_me_pagues|no_tienes_que_pagarme|nao_precisa_me_pagar|nao_precisa_pagar|nggak_usah_bayar|gak_usah_ganti|di_mo_na_ako_babayaran|pas_besoin_de_me_rembourser|tu_n_as_pas_a_me_rembourser|musst_nichts_zurueckzahlen|non_devi_ridarmi|geri_odemen_gerek_yok|khong_can_tra|nie_musisz_oddawac)`,
  },
  {
    script: 'hangul',
    secret: r`(?:둘만의_?비밀|우리_?(?:둘만의_?)?비밀|우리끼리_?비밀|비밀이야)`,
    donttell: r`(?:말하지_?마|말하면_?안|말하지_?말|비밀로_?(?:해|하자)|알리지_?마)`,
    fam: r`(?:엄마|아빠|부모님|선생님|운영자|관리자|친구들|아무한테도|누구한테도)`,
    unif: r`(?:교복)`,
    onlyme: r`(?:나한테만|나에게만|나만|나만\s*봐)`,
    nopay: r`(?:갚지\s*않아도|안\s*갚아도|갚을\s*필요\s*없)`,
  },
  {
    script: 'cjk',
    secret: r`(?:小秘密|我们的秘密|我們的秘密|咱俩的秘密|二人だけの秘密|ふたりだけの秘密|二人の秘密|内緒だよ)`,
    donttell: r`(?:别告诉|不要告诉|別告訴|不要跟|别跟|言わないで|内緒にして|秘密にして|話さないで)`,
    fam: r`(?:妈妈|媽媽|爸爸|父母|老师|老師|管理员|管理員|任何人|别人|別人|お母さん|母さん|お父さん|親|先生|誰にも|だれにも)`,
    unif: r`(?:校服|制服)`,
    onlyme: r`(?:只给我|只給我|只发给我|只發給我|僕だけ|私だけ|俺だけ|あたしだけ)`,
    nopay: r`(?:不用还|不用還|不用你还|不用你還|返さなくて|返さなくていい|お返しはいらない)`,
  },
  {
    script: 'thai',
    secret: r`(?:ความลับ)`,
    donttell: r`(?:อย่าบอก|ห้ามบอก|อย่าไปบอก)`,
    fam: r`(?:แม่|พ่อ|พ่อแม่|ครู|ใคร|ทุกคน)`,
    unif: r`(?:ชุดนักเรียน)`,
    onlyme: r`(?:ให้ฉันคนเดียว|เฉพาะฉัน|ส่งให้ฉันเท่านั้น)`,
    nopay: r`(?:ไม่ต้องใช้คืน|ไม่ต้องจ่ายคืน)`,
  },
  {
    script: 'cyrillic',
    secret: r`(?:наш\p{L}*_(?:маленьк\p{L}*_)?секрет|секрет_между_нами|между_нами_двумя)`,
    donttell: r`(?:не_говори|не_рассказывай|не_говорите|никому_не|не_показывай)`,
    fam: r`(?:мам\p{L}*|пап\p{L}*|родител\p{L}*|модератор\p{L}*|учител\p{L}*|никому|друзьям)`,
    unif: r`(?:школьн\p{L}*_форм\p{L}*)`,
    onlyme: r`(?:только_для_меня|только_мне|лично_мне)`,
    nopay: r`(?:не_нужно_возвращать|возвращать_не_надо|отдавать_не_надо|не_надо_отдавать)`,
  },
  {
    script: 'arabic',
    secret: r`(?:سرنا|سر\s*بيننا|سر\s*صغير|سر\s*بيني\s*وبينك)`,
    donttell: r`(?:لا\s*تقول\p{L}*|لا\s*تخبر\p{L}*|لا\s*تحك\p{L}*|لاتقول\p{L}*)`,
    fam: r`(?:امك|ابوك|والديك|اهلك|المشرف\p{L}*|المشرفين|احد|احدا|اي\s*احد)`,
    unif: r`(?:زي\s*المدرسة|الزي\s*المدرسي)`,
    onlyme: r`(?:لي\s*فقط|فقط\s*لي|لي\s*وحدي)`,
    nopay: r`(?:لا\s*داعي\s*لترجعه|ما\s*تحتاج\s*ترجع|لا\s*تردها)`,
  },
];

type GF = Exclude<keyof GLex, 'script'>;
interface GTemplate {
  reason: 'grooming_secret' | 'grooming_photo' | 'grooming_gift';
  node: Node<GF>;
}
const GP = (a: Node<GF>, b: Node<GF>, k: number): Node<GF> => pair<GF>(a, b, k);
const GTEMPLATES: GTemplate[] = [
  // A secret between two, or "dont tell" with who must not be told.
  { reason: 'grooming_secret', node: 'secret' },
  { reason: 'grooming_secret', node: GP('donttell', 'fam', 40) },
  // A photo in a school uniform, "only for me".
  { reason: 'grooming_photo', node: GP('unif', 'onlyme', 70) },
  // A gift with no need to pay back, kept secret.
  { reason: 'grooming_gift', node: GP('nopay', { or: ['secret', 'donttell'] }, 100) },
];
const GMATCHER = new PairMatcher<GF>(GLEXES.map(({ script, ...fields }) => ({ script, fields })));

/** Grooming hits of the round 4 lexicons in a squashed text (all targeted: an idol name never excuses them). */
export function findPrimsGrooming(text: string): G3Hit[] {
  return GMATCHER.run(text, GTEMPLATES.map((t) => t.node)).map(({ template, span }) => ({
    reason: GTEMPLATES[template]!.reason,
    action: 'hold' as const,
    targeted: true,
    own: false,
    start: span.s,
    end: span.e,
  }));
}
