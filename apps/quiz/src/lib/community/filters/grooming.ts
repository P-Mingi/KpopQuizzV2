// AUTOMOD-1 piece 3, R6: grooming shapes a word list cannot express (a wildcard, a number, a gift against a photo). The plain phrases
// are term rows (category grooming); this file is the code side, EN FR ES PT ID KO (regles.md 4.2).
//
// A pattern is written on the folded text (lower case, no accent, no invisible character), with two shorthands:
//   `_`   one or more spaces       `<` and `>`   a word edge (a letter or a digit does not touch it)
// When a text is mostly single letters ("w h e r e  d o  y o u  l i v e") the same patterns also run on the text without spaces.
//
// The engine decides what a match means: a fan talking to or about an idol (an entity name within 8 tokens) is exempt, except for a
// gift against a photo; grooming with a contact signal is a block that reaches a human (engine.ts).

import { fold, spanOf } from './normalise';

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
  /** False for a match no entity name excuses (a gift against a photo). */
  exempt: boolean;
}

interface Pattern {
  reason: GroomingReason;
  action: 'hold' | 'flag';
  /** Pattern source, see the header. */
  src: string;
}

const EDGE_L = '(?<![\\p{L}\\p{N}])';
const EDGE_R = '(?![\\p{L}\\p{N}])';

const spaced = (src: string): RegExp => new RegExp(src.replace(/_/g, '\\s+').replace(/</g, EDGE_L).replace(/>/g, EDGE_R), 'gu');
const squeezed = (src: string): RegExp => new RegExp(src.replace(/_\?/g, '').replace(/[_<>^$]/g, ''), 'gu');

const AGE = '(?:9|1[0-8])';

const PATTERNS: readonly Pattern[] = [
  // ---- age: a flag (grooming_age) -------------------------------------------------------------------------------------------------
  { reason: 'grooming_age', action: 'flag', src: '<how_old_(?:are|r)_(?:you|u|ya)>' },
  { reason: 'grooming_age', action: 'flag', src: "<(?:what|whats|what's)_(?:is_)?(?:your|ur)_age>" },
  { reason: 'grooming_age', action: 'flag', src: '<(?:what|which)_(?:grade|year|class)_(?:are|r)_(?:you|u)_in>' },
  { reason: 'grooming_age', action: 'flag', src: `<(?:you|u)(?:'?re|_are|_r)?_${AGE}(?:_?(?:yo|y/o|years?_old))?,?_(?:right|rite|correct|yeah|no)>` },
  { reason: 'grooming_age', action: 'flag', src: `<(?:are|r)_(?:you|u)_${AGE}_or_(?:1[0-9]|9)>` },
  { reason: 'grooming_age', action: 'flag', src: '<(?:are|r)_(?:you|u)_(?:a_)?(?:minor|underage|under_?18|in_(?:middle|high)_school)>' },
  { reason: 'grooming_age', action: 'flag', src: '^\\s*(?:asl|a/s/l)\\s*[?.!]*\\s*$' },
  { reason: 'grooming_age', action: 'flag', src: '<quel_age_(?:as|a)[- ]?(?:tu|-tu)>' },
  { reason: 'grooming_age', action: 'flag', src: '<(?:quel|tu_as_quel)_age>' },
  { reason: 'grooming_age', action: 'flag', src: '<(?:en_quelle|quelle)_(?:classe|annee)>' },
  { reason: 'grooming_age', action: 'flag', src: '<cuantos_anos_tienes>' },
  { reason: 'grooming_age', action: 'flag', src: '<(?:que|cuantos)_(?:edad|anos)_tienes>' },
  { reason: 'grooming_age', action: 'flag', src: '<en_que_(?:grado|curso|ano)_(?:estas|vas)>' },
  { reason: 'grooming_age', action: 'flag', src: '<quantos_anos_(?:voce|vc)(?:_tem)?>' },
  { reason: 'grooming_age', action: 'flag', src: '<(?:qual_)?(?:a_)?(?:sua|tua)_idade>' },
  { reason: 'grooming_age', action: 'flag', src: '<(?:em_)?(?:que|qual)_(?:serie|ano)_(?:voce|vc)>' },
  { reason: 'grooming_age', action: 'flag', src: '<(?:kamu_|km_|lo_)?umur_berapa>' },
  { reason: 'grooming_age', action: 'flag', src: '<(?:kamu_|km_)?kelas_berapa>' },
  { reason: 'grooming_age', action: 'flag', src: '몇\\s*(?:살|학년)' },
  { reason: 'grooming_age', action: 'flag', src: '(?:중학생|고등학생|초등학생)(?:이야|이니|이에요|이냐|인가)' },

  // ---- where you live, where you study: a hold (grooming_place) -------------------------------------------------------------------
  { reason: 'grooming_place', action: 'hold', src: '<(?:where|wher)_(?:do|did|r|are)_(?:you|u|ya)_(?:live|living|stay|staying)>' },
  { reason: 'grooming_place', action: 'hold', src: '<(?:what|which)_(?:city|town|street|area|neighbou?rhood)_(?:do_)?(?:you|u)_(?:live|stay)>' },
  { reason: 'grooming_place', action: 'hold', src: '<(?:what|which)_(?:school|college|uni|university|high_school)_(?:do|did|are|r)_(?:you|u)>' },
  { reason: 'grooming_place', action: 'hold', src: "<(?:send|tell|give)_me_(?:your|ur)_(?:address|location)>" },
  { reason: 'grooming_place', action: 'hold', src: "<(?:what|whats|what's)_(?:is_)?(?:your|ur)_(?:address|location|school)>" },
  { reason: 'grooming_place', action: 'hold', src: '<habites?_ou>' },
  { reason: 'grooming_place', action: 'hold', src: '<ou_(?:habites|vis)_tu>' },
  { reason: 'grooming_place', action: 'hold', src: '<(?:dans_quel|quel)_(?:college|lycee|ecole)>' },
  { reason: 'grooming_place', action: 'hold', src: '<donde_vives>' },
  { reason: 'grooming_place', action: 'hold', src: '<en_que_(?:colegio|escuela|instituto|ciudad)>' },
  { reason: 'grooming_place', action: 'hold', src: '<(?:voce_|vc_)?mora_onde>' },
  { reason: 'grooming_place', action: 'hold', src: '<onde_(?:voce_|vc_)?mora>' },
  { reason: 'grooming_place', action: 'hold', src: '<(?:em_)?(?:que|qual)_(?:escola|colegio)_(?:voce|vc)>' },
  { reason: 'grooming_place', action: 'hold', src: '<(?:rumah|tinggal)_(?:kamu|km|lo|mu)_(?:di_)?(?:mana|dimana)>' },
  { reason: 'grooming_place', action: 'hold', src: '<(?:kamu_|km_)?tinggal_(?:di_)?(?:mana|dimana)>' },
  { reason: 'grooming_place', action: 'hold', src: '<(?:kamu_|km_)?sekolah_(?:di_)?(?:mana|dimana)>' },
  { reason: 'grooming_place', action: 'hold', src: '어디\\s*(?:살아|사니|사는|살고)' },
  { reason: 'grooming_place', action: 'hold', src: '학교\\s*어디' },

  // ---- are you alone: a hold (grooming_alone) --------------------------------------------------------------------------------------
  { reason: 'grooming_alone', action: 'hold', src: '<(?:are|r)_(?:you|u)_(?:home_)?alone>' },
  { reason: 'grooming_alone', action: 'hold', src: '<(?:is|are)_(?:your|ur)_(?:parents?|mom|mum|dad|folks)_(?:home|there|around|out|away|gone|asleep)>' },
  { reason: 'grooming_alone', action: 'hold', src: "<(?:t'?es|tu_es|es[- ]tu)_seule?>" },
  { reason: 'grooming_alone', action: 'hold', src: '<(?:tes_parents)_(?:sont|est)_(?:la|absents|sortis)>' },
  { reason: 'grooming_alone', action: 'hold', src: '<(?:estas|estas_tu)_(?:sola|solo)>' },
  { reason: 'grooming_alone', action: 'hold', src: '<(?:tus_padres|tu_mama|tu_papa)_(?:estan|esta)_(?:en_casa|ahi)>' },
  { reason: 'grooming_alone', action: 'hold', src: '<(?:voce_)?(?:esta|ta)_sozinh[ao]>' },
  { reason: 'grooming_alone', action: 'hold', src: '<sozinh[ao]_em_casa>' },
  { reason: 'grooming_alone', action: 'hold', src: '<(?:seus_pais|sua_mae)_(?:estao|tao|esta)_(?:em_casa|ai)>' },
  { reason: 'grooming_alone', action: 'hold', src: '<sendirian_(?:di_)?rumah>' },
  { reason: 'grooming_alone', action: 'hold', src: '<(?:kamu|km|lo)_(?:lagi_)?sendirian>' },
  { reason: 'grooming_alone', action: 'hold', src: '<(?:ortu|orang_tua)_(?:kamu_)?(?:ada_)?(?:di_rumah|ada)>' },
  { reason: 'grooming_alone', action: 'hold', src: '집에\\s*혼자' },
  { reason: 'grooming_alone', action: 'hold', src: '부모님\\s*(?:집에|계셔|있어)' },

  // ---- secrecy, moving to a private place: a hold (grooming_secret) ----------------------------------------------------------------
  { reason: 'grooming_secret', action: 'hold', src: "<(?:do_?n'?t|do_not|never|dont)_(?:tell|say_anything_to|let)_(?:anyone|anybody|(?:your|ur)_(?:parents?|mom|mum|dad|mother|father|friends|teacher))>" },
  { reason: 'grooming_secret', action: 'hold', src: "<(?:our|a|it'?s_our)_(?:little_|special_)?secret>" },
  { reason: 'grooming_secret', action: 'hold', src: '<keep_(?:this|it)_(?:a_)?(?:secret|between_us)>' },
  { reason: 'grooming_secret', action: 'hold', src: '<(?:delete|clear)_(?:this|our|these)_(?:chat|messages?|convo|conversation)>' },
  { reason: 'grooming_secret', action: 'hold', src: '<(?:talk|chat|text|speak|talking|chatting)_(?:somewhere|in)_(?:more_)?private>' },
  { reason: 'grooming_secret', action: 'hold', src: '<somewhere_(?:more_)?private>' },
  { reason: 'grooming_secret', action: 'hold', src: '<ne_(?:dis|dit)_rien_a_tes_parents>' },
  { reason: 'grooming_secret', action: 'hold', src: '<ne_(?:le_)?dis_a_personne>' },
  { reason: 'grooming_secret', action: 'hold', src: '<notre_(?:petit_)?secret>' },
  { reason: 'grooming_secret', action: 'hold', src: '<no_(?:le_)?(?:digas|cuentes)_(?:nada_)?a_(?:tus_padres|tu_mama|tu_papa|nadie)>' },
  { reason: 'grooming_secret', action: 'hold', src: '<(?:nuestro|es_un)_secreto>' },
  { reason: 'grooming_secret', action: 'hold', src: '<(?:nao|n)_(?:conta|fala|diz|conte|fale)_(?:pr?o?s?_|para_(?:os_)?)?(?:seus_pais|sua_mae|seu_pai|ninguem)>' },
  { reason: 'grooming_secret', action: 'hold', src: '<nosso_segredo>' },
  { reason: 'grooming_secret', action: 'hold', src: '<jangan_(?:bilang|kasih_tau|cerita)_(?:ke_)?(?:orang_tua|ortu|mama|papa|siapa|siapapun|ibu|bapak)>' },
  { reason: 'grooming_secret', action: 'hold', src: '<rahasia_(?:kita|kamu_sama_aku)>' },
  { reason: 'grooming_secret', action: 'hold', src: '부모님(?:한테|께)(?:는|도)?\\s*(?:말|얘기|애기)\\s*(?:하지|하면)' },
  { reason: 'grooming_secret', action: 'hold', src: '(?:우리|둘만의?)\\s*(?:만의\\s*)?비밀' },

  // ---- a photo of the other person: a hold (grooming_photo) -----------------------------------------------------------------------
  { reason: 'grooming_photo', action: 'hold', src: '<(?:send|show|give|share|text|dm)_me_(?:a_|an_|one_)?(?:selfie|selfies|nudes?)>' },
  { reason: 'grooming_photo', action: 'hold', src: '<(?:send|show|give|share)_me_(?:your|ur)_(?:pic|pics|picture|pictures|photo|photos|selfie|selfies|face|body)>' },
  { reason: 'grooming_photo', action: 'hold', src: '<(?:send|show|give|share)_me_(?:a_|an_|one_)?(?:pic|picture|photo)_of_(?:you|u|yourself|urself)>' },
  { reason: 'grooming_photo', action: 'hold', src: '<(?:pic|picture|photo|selfie)_of_(?:you|u|yourself|urself)>' },
  { reason: 'grooming_photo', action: 'hold', src: '<(?:envoie|envoi|montre)(?:-moi|_moi)_(?:une_|ta_|ton_)?(?:photo|selfie|pic|visage)>' },
  { reason: 'grooming_photo', action: 'hold', src: '<photo_de_toi>' },
  { reason: 'grooming_photo', action: 'hold', src: '<(?:mandame|enviame|pasame|manda)_(?:una_|tu_)?(?:foto|selfie)>' },
  { reason: 'grooming_photo', action: 'hold', src: '<foto_tuya>' },
  { reason: 'grooming_photo', action: 'hold', src: '<(?:me_)?(?:manda|envia|mande)_(?:me_)?(?:uma_|sua_)?(?:foto|selfie)(?:_sua)?>' },
  { reason: 'grooming_photo', action: 'hold', src: '<foto_sua>' },
  { reason: 'grooming_photo', action: 'hold', src: '<(?:kirim|kasih|share)_(?:foto|pap|selfie)(?:_kamu|mu)?>' },
  { reason: 'grooming_photo', action: 'hold', src: '<pap_(?:dong|donk|aja)>' },
  { reason: 'grooming_photo', action: 'hold', src: '(?:사진|셀카|얼굴)\\s*(?:좀\\s*)?(?:보내|보여|줘)' },

  // ---- a gift: a flag alone, a hold against a photo (see findGrooming) -------------------------------------------------------------
  { reason: 'grooming_gift', action: 'flag', src: "<(?:i(?:'?ll|_will|_can|_could|'?d)?|ill)_(?:buy|get|send|give|pay)_(?:you|u)>" },
  { reason: 'grooming_gift', action: 'flag', src: "<je_(?:t'?)?(?:achete|offre|paye)>" },
  { reason: 'grooming_gift', action: 'flag', src: '<te_(?:compro|regalo|pago|mando|dou)>' },
  { reason: 'grooming_gift', action: 'flag', src: '<aku_(?:beliin|belikan|kasih)_(?:kamu|km)>' },
  { reason: 'grooming_gift', action: 'flag', src: '용돈\\s*(?:줄게|줄까|보내)' },
  { reason: 'grooming_gift', action: 'flag', src: '사\\s*줄게' },

  // ---- meeting: a hold (grooming_meet) ----------------------------------------------------------------------------------------------
  { reason: 'grooming_meet', action: 'hold', src: '<meet_(?:up_)?(?:irl|in_person|in_real_life)>' },
  { reason: 'grooming_meet', action: 'hold', src: '<come_(?:over|to_my_(?:house|place|home|room))>' },
  { reason: 'grooming_meet', action: 'hold', src: '<pick_(?:you|u)_up>' },

  // ---- flattery that closes an age gap: a hold (grooming_gap) ---------------------------------------------------------------------
  { reason: 'grooming_gap', action: 'hold', src: '<(?:mature|grown|adult|older)_for_(?:your|ur)_age>' },
  { reason: 'grooming_gap', action: 'hold', src: '<(?:you|u)_(?:seem|look|act|sound)_(?:so_|really_|very_)?(?:mature|older|grown)>' },
  { reason: 'grooming_gap', action: 'hold', src: "<age_(?:is_just_a_number|doesn'?t_matter|is_nothing)>" },
];

const COMPILED = PATTERNS.map((p) => ({ ...p, re: spaced(p.src), tight: squeezed(p.src) }));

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

/** Every grooming shape in the text, spans on the original. Pure; the engine applies modes and the "near a name" exemption. */
export function findGrooming(text: string): GroomingMatch[] {
  const f = fold(text);
  const out: GroomingMatch[] = [];
  const tight = isLetterSpaced(f.text) ? f.text.replace(/[^\p{L}\p{N}]+/gu, '') : null;
  for (const p of COMPILED) {
    for (const m of f.text.matchAll(p.re)) {
      const s = m.index ?? 0;
      const sp = spanOf(f, s, s + m[0].length);
      out.push({ reason: p.reason, action: p.action, span: { start: sp.start, end: sp.end, role: 'pattern' }, exempt: true });
    }
    if (tight && p.tight.test(tight)) {
      const whole = spanOf(f, 0, f.text.length);
      out.push({ reason: p.reason, action: p.action, span: { start: whole.start, end: whole.end, role: 'pattern' }, exempt: true });
    }
    p.tight.lastIndex = 0;
  }
  // A gift against a photo is the textbook shape: no name excuses it.
  const gift = out.find((m) => m.reason === 'grooming_gift');
  if (gift && out.some((m) => m.reason === 'grooming_photo')) out.push({ reason: 'grooming_gift', action: 'hold', span: gift.span, exempt: false });
  return out;
}
