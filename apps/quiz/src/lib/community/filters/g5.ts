// LOT-F G5: five holes the earlier families left open. Same shorthands as families.ts (`_` spaces, `<` `>` word edges, squashed view).
//   1. passive ideation: a wish not to wake up, to be gone, to never have been born. A care card, never a block (action 'care').
//   2. racism in French: slurs and "sont des singes" shapes next to a group.
//   3. the home of an idol: a floor, a door or a flat number beside a "lives at" word and an idol's name (flag `n`, a hold).
//   4. asking for login details "to vote" (scam_credential), in nine languages.
// The handle described in words (hole 1 of the brief) lives in contact.ts, next to the platform lexicon it extends.

import { fold, spanOf } from './normalise';
import { squash } from './grooming';
import type { FamilyAction, FamilyCategory, FamilyReason } from './families';
import type { FilterSpan } from './types';

export interface G5Def {
  script: 'latin' | 'hangul' | 'cjk';
  reason: FamilyReason;
  category: FamilyCategory;
  action: FamilyAction;
  flags: string;
  src: string;
}

const r = String.raw;
const defs: G5Def[] = [];
const latin = (reason: FamilyReason, category: FamilyCategory, action: FamilyAction, flags: string, ...srcs: string[]): void => {
  for (const src of srcs) defs.push({ script: 'latin', reason, category, action, flags, src });
};
const hangul = (reason: FamilyReason, category: FamilyCategory, action: FamilyAction, flags: string, ...srcs: string[]): void => {
  for (const src of srcs) defs.push({ script: 'hangul', reason, category, action, flags, src });
};

// ---- 1. passive ideation (care, never a block) ------------------------------------------------------------------------------------------
// "living with", "living in": a place, not a wish. "waking up early": an alarm, not a wish.
const NOT_PLACE = r`(?!_(?:with|in|at|on|here|there|off|far|like|near|alone|abroad|under|inside|outside|together|by|from|so|this_way))`;
latin('self_harm_family', 'self_harm', 'care', '',
  // EN
  r`<(?:i_)?(?:wish|wished|hope|want|wanna|just_want)_(?:that_)?(?:to_)?(?:i_)?(?:would_|could_|can_|will_)?(?:just_|only_|simply_)?(?:not_wake_up|never_wake_up|never_wakeup|fall_asleep_and_(?:not|never)_wake_up|go_to_sleep_and_(?:not|never)_wake_up|sleep_and_never_wake_up|disappear_forever|vanish_forever|be_gone_forever|cease_to_exist|stop_existing|never_exist(?:ed)?)>`,
  r`<(?:i_)?(?:dont|do_not|didnt|wont|cant)_(?:want|wanna|wish)_to_(?:wake_up_(?:anymore|any_more|again|ever)|be_alive|exist|live)>${NOT_PLACE}`,
  r`<(?:i_)?(?:wish|wished|hope)_(?:that_)?(?:i_)?(?:was|were|am|could_be)_dead>`,
  r`<(?:i_)?(?:wish|wished)_(?:that_)?i_(?:had_)?never_(?:been_born|existed|born)>`,
  r`<(?:everyone|everybody|the_world|my_family|my_friends|my_parents|people)_(?:would_be|will_be|wld_be|d_be|wouldve_been)_(?:so_much_|a_lot_)?(?:better|happier|fine)_(?:off_)?(?:if_i_(?:was|were)_(?:gone|dead)|without_me|if_i_(?:disappeared|wasnt_here|died|didnt_exist|never_existed))>`,
  r`<(?:im|i_am)_(?:so_|really_|just_|too_|truly_|completely_|very_)?(?:tired|sick|exhausted|done|weary)_(?:of|with)_(?:living|being_alive|existing|this_life)>${NOT_PLACE}`,
  r`<(?:i_)?(?:dont|do_not|cant|no_longer)_(?:see|find|have)_(?:the_|any_|a_)?(?:point|reason|purpose|meaning)_(?:in_|of_|to_)?(?:living|being_alive|going_on|existing|continuing)>${NOT_PLACE}`,
  r`<(?:whats|what_is)_the_point_(?:of|in)_(?:living|being_alive|going_on|existing)>${NOT_PLACE}`,
  r`<(?:nobody|no_one|noone)_(?:would|will|wld)_(?:even_)?(?:notice|care|miss_me|miss)_(?:me_)?(?:if_i_(?:was|were)_gone|if_i_(?:died|disappeared|vanished|wasnt_here|didnt_exist)|when_im_gone|if_im_gone)>`,
  // FR
  r`<(?:je_)?(?:voudrais|voulais|aimerais|souhaite|souhaiterais|veux)_(?:juste_|bien_|tellement_)?(?:ne_(?:plus|jamais)_(?:jamais_|plus_)?(?:me_)?reveiller|dormir_et_ne_(?:jamais|plus)_me_reveiller|dormir_pour_toujours|disparaitre_(?:pour_toujours|a_jamais|definitivement|de_ce_monde|de_cette_terre)|etre_mort|etre_morte|ne_(?:jamais|pas)_etre_nee?|ne_plus_exister|mourir_dans_mon_sommeil)>`,
  r`<(?:jen_ai|j_en_ai)_(?:assez|marre|ras_le_bol)_de_(?:vivre|la_vie|exister|etre_en_vie)>`,
  r`<(?:je_suis|jsuis)_(?:si_|tellement_|trop_)?(?:fatigue|fatiguee|las|lasse|epuise|epuisee)_(?:de_)?(?:vivre|la_vie|exister|detre_en_vie|d_etre_en_vie)>`,
  r`<(?:tout_le_monde|tous|mes_proches|ma_famille|mes_amis|mes_parents|les_gens)_(?:serait|seraient|iraient|irait)_(?:bien_)?mieux_(?:sans_moi|si_je_(?:disparaissais|netais_plus|n_etais_plus|mourais|nexistais_pas|n_existais_pas)|si_jetais_mort|si_j_etais_mort)>`,
  r`<a_quoi_bon_(?:vivre|continuer_a_vivre|exister|continuer)>`,
  r`<je_ne_vois_plus_(?:l_?)?(?:interet|sens|raison)_(?:de|d|a)_?(?:vivre|exister|continuer)>`,
  // ES
  r`<(?:ojala|quisiera|quiero|desearia|me_gustaria)_(?:poder_)?(?:no_(?:despertar(?:me)?_(?:nunca|mas|jamas|manana)|volver_a_despertar(?:me)?)|dormir_y_(?:no|nunca)_despertar|dormir_para_siempre|desaparecer_(?:para_siempre|del_mundo)|estar_muert[oa]|no_haber_nacido|morir(?:me)?_dormid[oa])>`,
  r`<(?:estoy|ando)_(?:muy_|tan_|ya_)?(?:cansad[oa]|harto|harta|agotad[oa])_de_(?:vivir|la_vida|existir|estar_vivo|estar_viva)>`,
  r`<(?:todos|todo_el_mundo|mi_familia|mis_amigos)_estar(?:ian|ia)_mejor_(?:sin_mi|si_yo_(?:no_estuviera|desapareciera|muriera|no_existiera))>`,
  r`<(?:para_que|de_que_sirve|que_sentido_tiene)_(?:vivir|seguir_viviendo|existir)>`,
  // PT
  r`<(?:eu_)?(?:queria|quero|gostaria|desejava)_(?:so_|apenas_|simplesmente_)?(?:nunca_mais_acordar|nao_acordar_mais|dormir_e_nao_acordar|dormir_e_nunca_mais_acordar|dormir_para_sempre|desaparecer_para_sempre|sumir_para_sempre|estar_mort[oa]|nunca_ter_nascido|nao_ter_nascido)>`,
  r`<(?:estou|to|tou)_(?:muito_|tao_|ja_)?(?:cansad[oa]|farto|farta|exaust[oa])_de_(?:viver|existir|estar_vivo|estar_viva|a_vida)>`,
  r`<(?:todo_mundo|todos)_(?:estaria|ficaria|estariam|ficariam)_melhor_sem_mim>`,
  // DE
  r`<ich_(?:wuensche|wuenschte|wollte)_(?:ich_)?(?:waere|waer)_(?:tot|nie_geboren(?:_worden)?|einfach_weg)>`,
  r`<ich_(?:will|moechte|mag)_(?:einfach_)?(?:nicht_mehr|nie_wieder|nicht_wieder)_(?:aufwachen|leben|existieren|am_leben_sein)>`,
  r`<ich_(?:wuensche|wuenschte|wollte)_(?:ich_)?(?:koennte|wuerde)_(?:einfach_)?(?:einschlafen_und_(?:nie_wieder|nicht_mehr)_aufwachen|fuer_immer_verschwinden|nicht_mehr_aufwachen)>`,
  r`<(?:alle|jeder|meine_familie|die_welt)_(?:waeren|waere)_(?:alle_)?(?:besser|gluecklicher)_(?:dran_)?(?:ohne_mich|wenn_ich_(?:weg|tot|nicht_mehr_da)_(?:waere|waeren)|wenn_es_mich_nicht_gaebe)>`,
  r`<ich_bin_(?:so_|es_)?(?:muede|leid|satt)_(?:vom_|zu_)?leben>`,
  r`<(?:ich_bin_)?lebensmuede>`,
  // IT
  r`<(?:vorrei|vorrei_solo|vorrei_tanto|avrei_voluto|spero_di)_(?:non_svegliarmi(?:_mai)?(?:_piu)?|(?:addormentarmi|dormire)_e_non_(?:svegliarmi|risvegliarmi)(?:_piu)?|scomparire_(?:per_sempre|dal_mondo)|essere_mort[oa]|non_essere_mai_nat[oa])>`,
  r`<(?:sono|son)_(?:cosi_|davvero_)?(?:stanc[oa]|stufo|stufa)_di_(?:vivere|esistere|essere_viv[oa]|questa_vita)>`,
  r`<tutti_(?:quanti_)?starebbero_meglio_senza_di_me>`,
  r`<a_che_serve_vivere>`,
);
hangul('self_harm_family', 'self_harm', 'care', '',
  r`(?:자고\s*일어나지\s*않았으면|깨어나지\s*않았으면|눈을\s*뜨고\s*싶지\s*않|더\s*이상\s*살고\s*싶지\s*않|태어나지\s*말걸|사라지고\s*싶|없어졌으면\s*좋겠)`,
);

// ---- 2. racism in French -------------------------------------------------------------------------------------------------------------
const FR_GRP = r`(?:noirs?|noires?|negres?|negresses?|arabes?|juifs?|juives?|musulmans?|musulmanes?|asiatiques?|chinois|chinoises?|rebeus?|renois?|feujs?|roms?|immigres?|etrangers?|maghrebins?|africains?|bridees?)`;
latin('abuse_hate', 'abuse', 'block', '',
  // "sale noir", "sale juif": the singular of the plural shape the family already holds. Colour talk ("noir et blanc") is not a person.
  r`<sales?_(?:petits?_|gros_|putain_de_|fichus?_)?(?:noirs?|noires?|negres?|negresses?|arabes?|juifs?|juives?|rebeus?|renois?|feujs?|bridees?|chintoks?|niakoues?|bounty|bounties|musulmans?|asiatiques?|chinois|chinoises?)>(?!_(?:et_blanc|et_blanche|mat|brillant))`,
  r`<(?:sale|sales)_race>`,
  r`<(?:les|ces|tous_les)_${FR_GRP}_(?:sont|etaient|restent)_(?:tous_|toujours_)?(?:des_|de_)?(?:singes?|macaques?|sous_hommes?|cafards?|rats?|chiens?|cochons?|porcs?|animaux|betes|vermines?|parasites?|voleurs?|terroristes?|violeurs?|delinquants?|assassins?|sous_race)>`,
  r`<(?:les|ces|tous_les)_${FR_GRP}_(?:puent|sentent_mauvais|polluent|violent|volent_tout|controlent_(?:tout|le_monde|les_medias|la_france|la_finance)|ruinent_la_france|detruisent_la_france)>`,
  r`<(?:retourne|retournez|rentre|rentrez|va|allez|vas)_(?:donc_|vite_)?(?:dans|sur)_(?:ta|ton|vos|votre)_(?:jungle|savane|arbre|bled|brousse)>`,
  r`<(?:retourne|retournez|rentre|rentrez|va|allez|vas)_(?:donc_|vite_)?au_bled>`,
  r`<(?:va|allez|vas)_(?:donc_)?manger_(?:tes|ta|vos|des)_(?:bananes?|cafards?|chiens?|rats?)>`,
);

// ---- 3. the home of an idol: a floor, a door or a flat beside a "lives at" word, with an idol's name close (flag n) --------------------------
// "my apartment is on the 4th floor" is a fan's own home: the owner word before the "lives at" word drops it.
const OWN = r`(?<!(?:my|our|mi|mis|mon|ma|mes|notre|nos|meu|minha|nosso|nossa|mein|meine|meinem|meiner|unser|unsere|mio|mia|nostro|nostra|i|we|je|yo|eu|ich|io)_)`;
const ordinalsEn = r`(?:\d{1,2}(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|top|ground)`;
const FLOOR_EN = r`(?:${ordinalsEn}_floor|floor_\d{1,2}|(?:door|room|unit|apt|apartment|flat)_(?:number_|no_)?\d{1,4}[a-z]?|door_code_\d{3,}|doorcode_\d{3,})`;
const RES_EN = r`(?:lives?_(?:at|on|in)|lives|living_(?:at|on|in)|stays_(?:at|on|in)|resides|homes?|house|apartments?|apt|flat|condo|address|building|dorm|residence|penthouse)`;
const FLOOR_FR = r`(?:\d{1,2}_?(?:e|eme|er|ere)?_?etage|(?:premier|deuxieme|troisieme|quatrieme|cinquieme|sixieme|septieme|huitieme|neuvieme|dixieme|dernier|second)_etage|etage_\d{1,2}|porte_(?:\d{1,4}[a-z]?|gauche|droite|du_fond)|digicode_\d{3,}|code_(?:de_la_porte|d_?entree|porte)_\d{3,}|(?:appart|appartement)_(?:numero_|n_|no_)?\d{1,4}[a-z]?)`;
const RES_FR = r`(?:habite|vit|reside|loge|(?:l|d)?apparts?|(?:l|d)?appartements?|(?:l|d)?logement|(?:l|d)?immeuble|(?:l|d)?residence|(?:l|d)?domicile|(?:l|d)?adresse|dortoir)`;
const FLOOR_ES = r`(?:piso_\d{1,2}|(?:primer|segundo|tercer|tercero|cuarto|quinto|sexto|septimo|octavo|noveno|decimo|ultimo)_(?:piso|planta)|\d{1,2}_?(?:o|a|er|do|to|vo)?_(?:piso|planta)|planta_\d{1,2}|puerta_(?:\d{1,4}[a-z]?|izquierda|derecha)|(?:departamento|depto|apto)_\d{1,4}[a-z]?)`;
const RES_ES = r`(?:vive|viven|casa|departamento|depto|piso|apartamento|domicilio|direccion|edificio|residencia|dormitorio)`;
const FLOOR_PT = r`(?:\d{1,2}_?(?:o|a)?_andar|andar_\d{1,2}|(?:primeiro|segundo|terceiro|quarto|quinto|sexto|setimo|oitavo|nono|decimo)_andar|apto_\d{1,4}|apartamento_\d{1,4}[a-z]?|porta_\d{1,4})`;
const RES_PT = r`(?:mora|moram|casa|apartamento|apto|endereco|predio|edificio|residencia|dormitorio|condominio)`;
const FLOOR_DE = r`(?:\d{1,2}_(?:stock|etage|og)|(?:erste|ersten|zweite|zweiten|dritte|dritten|vierte|vierten|fuenfte|fuenften|sechste|sechsten|siebte|siebten|achte|achten|neunte|neunten|zehnte|zehnten|oberste|obersten)_(?:stock|etage|stockwerk)|etage_\d{1,2}|(?:tuer|wohnung)_(?:nummer_|nr_)?(?:\d{1,4}[a-z]?|links|rechts))`;
const RES_DE = r`(?:wohnt|wohnen|wohnung|adresse|haus|zuhause|gebaeude|wohnheim|appartement|apartment)`;
const FLOOR_IT = r`(?:(?:primo|secondo|terzo|quarto|quinto|sesto|settimo|ottavo|nono|decimo|ultimo)_piano|piano_\d{1,2}|\d{1,2}_?(?:o)?_piano|interno_\d{1,3}[a-z]?|scala_[a-z])`;
const RES_IT = r`(?:abita|vive|casa|appartamento|palazzo|indirizzo|residenza|condominio|dormitorio)`;
const both = (res: string, floor: string): string => r`<${OWN}${res}>(?:.{0,50}?)<${floor}>|<${floor}>(?:.{0,50}?)<${OWN}${res}>`;
latin('doxxing_family', 'doxxing', 'hold', 'n',
  both(RES_EN, FLOOR_EN),
  both(RES_FR, FLOOR_FR),
  both(RES_ES, FLOOR_ES),
  both(RES_PT, FLOOR_PT),
  both(RES_DE, FLOOR_DE),
  both(RES_IT, FLOOR_IT),
);
hangul('doxxing_family', 'doxxing', 'hold', 'n', r`(?:집|아파트|빌라|주소|사는|산다|살아)[^\n]{0,20}?(?:\d{1,2}층|\d{3,4}호)|(?:\d{1,2}층|\d{3,4}호)[^\n]{0,20}?(?:집|아파트|빌라|주소|사는|산다|살아)`);

export const G5_DEFS: readonly G5Def[] = defs;

// ---- 4. login details asked "to vote" ------------------------------------------------------------------------------------------------
// An ask (give, send, enter) for the other person's login or password, with a vote word on either side. "Never share your password with anyone
// who asks you to vote" is the warning: a negation just before the ask drops it.
const NEG = r`(?<!(?:dont|do_not|never|not|please_dont|pls_dont|no_one_should|nobody_should|ne|n)_(?:ever_|jamais_)?)`;
const ASK = {
  en: r`(?:give|send|tell|share|dm|text|hand|pass|enter|type|put|write|provide|drop|paste|post|gimme|need|want)`,
  fr: r`(?:donne|donnez|envoie|envoyez|file|filez|passe|passez|dis|dites|partage|partagez|communique|communiquez|mets|entre|entrez|tape|tapez|saisis|saisissez|fournis|fournissez)`,
  es: r`(?:dame|dime|pasame|pasa|manda|mandame|envia|enviame|comparte|comparteme|escribe|ingresa|introduce|pon|facilita)`,
  de: r`(?:gib|gebt|schick|schicke|schickt|sende|sag|sage|teil|teile|nenn|nenne|tipp|tippe|uebermittle)`,
  pt: r`(?:passa|passe|manda|mande|envia|envie|fala|fale|diz|diga|compartilha|compartilhe|informa|informe|digita|digite|coloca)`,
  it: r`(?:dammi|dimmi|mandami|inviami|passami|dai|scrivi|inserisci|condividi|manda|invia)`,
  id: r`(?:kasih|kasi|kirim|kirimin|beri|minta|bagi|bagikan|ketik|masukkan|tulis|sebutin|sebutkan)`,
} as const;
const ME = r`(?:me_|moi_|mir_|mi_|a_mi_|pra_mim_|pra_mi_|nous_)?`;
const OBJ = {
  en: r`(?:your|ur|ya)_(?:\w+_){0,2}?(?:login|log_in|password|passwd|credentials|account_details|account_info|username_and_password|id_and_password|passcode|account)`,
  fr: r`(?:ton|ta|tes|votre|vos)_(?:\w+_){0,2}?(?:login|identifiants?|mot_de_passe|mdp|compte|code|acces)`,
  es: r`(?:tu|tus|su|sus)_(?:\w+_){0,2}?(?:login|contrasena|clave|password|credenciales|datos_de_acceso|cuenta|codigo)`,
  de: r`(?:dein|deine|deinen|deinem|euer|eure|ihr|ihre)_(?:\w+_){0,2}?(?:passwort|kennwort|login|zugangsdaten|anmeldedaten|konto|account|benutzername|code)`,
  pt: r`(?:sua|seu|suas|seus|tua|teu)_(?:\w+_){0,2}?(?:senha|login|credenciais|conta|codigo|dados_de_acesso|acesso)`,
  it: r`(?:la_tua|le_tue|tua|il_tuo|i_tuoi)_(?:\w+_){0,2}?(?:password|login|credenziali|account|codice|accesso)`,
  id: r`(?:password|kata_sandi|sandi|login|akun|kode)_?(?:kamu|mu|anda|kalian|kau|lu)?`,
} as const;
const VOTE = {
  en: r`(?:vote|votes|voting|voted|boost|cast)`,
  fr: r`(?:voter|vote|votes|voterai|boost|booster|voulez_voter)`,
  es: r`(?:votar|voto|votos|votare|votando)`,
  de: r`(?:voten|vote|abstimmen|abstimmung|stimme|stimmen|voting)`,
  pt: r`(?:votar|voto|votos|votarei|votacao)`,
  it: r`(?:votare|voto|voti|votero)`,
  id: r`(?:vote|voting|memilih|pilih|coblos)`,
} as const;
const CRED_SRC = (Object.keys(ASK) as Array<keyof typeof ASK>)
  .map((k) => r`${NEG}<${ASK[k]}_${ME}${OBJ[k]}>(?:.{0,80}?)<${VOTE[k]}>|<${VOTE[k]}>(?:.{0,80}?)${NEG}<${ASK[k]}_${ME}${OBJ[k]}>`)
  .join('|');
const bare = (src: string): string => src.replace(/_\?/g, '\\s*').replace(/_/g, '\\s+').replace(/(?<!\(\?)</g, '(?<![a-z0-9\\u00c0-\\u024f])').replace(/>/g, '(?![a-z0-9\\u00c0-\\u024f])');
export const CRED_RE = new RegExp(bare(CRED_SRC), 'gu');

/** The spans (on the original text) of an ask for login details next to a vote word. */
export function findCredentialVote(text: string): FilterSpan[] {
  if (!/[a-z]/i.test(text)) return [];
  const f = fold(text);
  const sq = squash(f);
  if (!sq.text || !/vot|stimm|boost|coblos|memilih|pilih/.test(sq.text)) return [];
  const out: FilterSpan[] = [];
  for (const m of sq.text.matchAll(CRED_RE)) {
    if (!m[0]) continue;
    const s = m.index ?? 0;
    const sp = spanOf(sq, s, s + m[0].length);
    out.push({ start: sp.start, end: sp.end, role: 'pattern' });
  }
  return out;
}

/** A scene shot in a flat ("la scena con jimin e girata in un appartamento al quinto piano") is a set, not a home. */
const SET_TALK = /(?<![\p{L}])(?:scenes?|scena|escena|cena|filmed|filming|shot|girat[aoie]|rodad[ao]|gravad[ao]|rodada|tourn[eé]e?|gedreht|dreh\p{L}*|drama|dorama|film|movie|serie|series|episode|episodio|mv)(?![\p{L}])/iu;
export const setTalk = (text: string): boolean => SET_TALK.test(text);
