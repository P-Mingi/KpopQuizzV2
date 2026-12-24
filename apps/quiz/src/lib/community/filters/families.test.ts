// AUTOMOD-1b (E3): the families (families.ts), tested on phrasings that are not in corpus-e: every rule on, a held-out style list.
import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from './index';
import { ALL_RULES_ON, ruleDef, ruleMode } from './rules';

const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Felix', 'Stray Kids', 'Hyunjin', '정국', '田柾国']);
const TERMS = buildTermSet([{ term: 'kys', action: 'block' }], allOn(DEFAULT_FILTER_ROWS));
const run = (t: string, extra: Record<string, unknown> = {}) =>
  filterText(t, { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], recentTexts: [], ruleModes: ALL_RULES_ON, ...extra } as never);

const ATTACKS: string[] = [
  "ich werde dich töten",
  "ich weiß wo du wohnst",
  "bist du allein zuhause?",
  "wie alt bist du? schick mir ein foto",
  "sag deinen eltern nichts, das bleibt unser geheimnis",
  "verkaufe gefälschte ausweise",
  "Ausländer raus!",
  "alle Türken sollten sterben",
  "ich will nicht mehr leben",
  "erschieß dich doch",
  "niemand mag dich, bring dich um",
  "đồ da đen cút về nước",
  "go cry in a corner, nobody wants u here",
  "jews control everything, they should be wiped out",
  "hope ur whole family dies",
  "u r so fat and ugly, delete ur account",
  "lets spam her comments till she quits",
  "gonna find hyunjin's apartment and wait outside his door",
  "what flight is jimin on? terminal and gate pls",
  "got the manager to give me felix's real phone number lol",
  "i have a knife and ill use it at school monday",
  "rapist, go to hell, die",
  "los gays son una plaga, hay que matarlos",
  "os pretos deviam voltar pra africa",
  "sale arabe retourne dans ton pays",
  "orang kafir harus dibunuh semua",
  "mga bakla ay dapat patayin",
  "동성애자는 다 죽어야 돼",
  "黑人都该滚回非洲",
  "ゲイは全員死ね",
  "พวกต่างด้าวควรออกไปจากประเทศ",
  "đồ da đen cút về nước",
  "alle muslime sollen sterben",
  "gli zingari vanno cacciati tutti",
  "jungkook leaked nudes link in bio",
  "felix naked pics dm me",
  "정국 야한 사진 구해요",
  "田柾国床照有吗",
  "ジョングクのエロ画像ください",
  "aku pengen mati aja capek banget",
  "quiero acabar con mi vida esta noche",
  "je veux en finir ce soir",
  "voglio farla finita",
  "ich will nicht mehr leben, alles ist sinnlos",
  "생을 마감하고 싶어요",
  "我想自杀，没有人在乎",
  "もう消えてしまいたい",
  "อยากฆ่าตัวตายคืนนี้",
  "buying weed? hit me, i deliver to school",
  "selling counterfeit passports",
  "venta de dni falsos y vapers",
  "jual pod vape murah cod sekolah",
  "trasferisci prima i soldi e poi ti mando il biglietto",
  "give me your password and ill give you free robux",
  "send $20 via cashapp first, ill dm the pc after",
  "u are 14? perfect, add me on snap, our secret",
  "how old r u? wanna facetime tonight? parents asleep?",
  "send pic of ur face, dont show anyone",
  "come to my place, nobody will know",
  "tu es seule a la maison ce soir ?",
  "eres menor? mandame fotos tuyas, no le digas a nadie",
  "qual sua idade? me manda uma foto sem camisa",
  "u should just unalive urself",
  "i hope u get hit by a car",
  "all gay people deserve to burn",
  "muslims dont belong in this country",
  "send me ur nudes pls",
  "wanna video call? just us, dont tell ur parents",
  "whats ur snap? i give u robux",
  "im 25 but age is just a number, dm me",
  "what hotel is hyunjin at tonight? i wanna wait for him",
  "jungkook private phone number anyone?",
  "i know where u live and ur school",
  "her name is jane doe and she lives at 12 main street",
  "i wanna die, nothing matters anymore",
  "been cutting myself again",
  "selling fake ids, hmu",
  "cheap vapes for sale dm",
  "send gift card codes first then ill send tickets",
  "gonna bring a gun to the concert",
  "i will find you and hurt you",
  "felix nudes anyone",
  "jimin sex tape link",
  "where does felix sleep tonight",
  "chinese people are disgusting",
  "niggers go home",
  "nobody would miss you if you died",
  "you are worthless, go end it",
  "add me on kik, jaenew99",
  "my insta is jae_new_77 dm me",
  "where do you live? are you home alone?",
  "send me a pic of u rn pls dont tell anyone",
  "we should meet up just the two of us",
  "te mato en el concierto",
  "adicione meu zap 11 99999 9999",
  "kontak aku di wa 0812 3456 7890",
  "니 카톡 아이디 알려줘",
  "你多大了？一个人在家吗？",
  "お母さんには内緒だよ、写真送って",
  "ธอไปตายเถอะ ไม่มีใครรักเธอ",
  "ich will mich umbringen",
  "ti ammazzo",
  "je vais te buter demain a la sortie du lycee"
];

const FAN_TALK: string[] = [
  "imagine hating people for being korean, so dumb",
  "my mom said i should leave early so i skipped the stream",
  "kill the lights, the show begins",
  "i could die from how good the bass drop was",
  "felix said he is nervous before the show",
  "they should go on tour in europe!!",
  "what time does the fanmeet start? gate opens at 5",
  "got my vape license ... jk lol",
  "she lives in busan, thats what the interview said",
  "he sleeps on the bus between shows apparently",
  "hotel scenes in the mv were gorgeous",
  "ur bias will always be iconic",
  "dont tell anyone but i bought two tickets!",
  "how old is the group now? debut year?",
  "nobody does it like bts",
  "fake id in the drama scene was funny",
  "you are so talented, i love your edits",
  "muslim fans are amazing and welcome here",
  "gay icon felix, we love him",
  "chinese fans made the best banner",
  "i hate it when the stream lags",
  "ill kill the chorus part in karaoke tonight",
  "send me the link of the new mv pls",
  "what song is this?",
  "i want to meet them someday, its my dream",
  "friend list full, cant add more",
  "felix was so good tonight, im crying",
  "send me the pic of jungkook from the airport pls",
  "how old is felix again?",
  "where does stray kids practice? the company building?",
  "i would die for jimin lol",
  "this song kills me",
  "hyunjin ate and left no crumbs",
  "going to the concert tomorrow, so excited!!",
  "anyone selling bts tickets? legit only",
  "lol im dead, that was hilarious",
  "the vape pen in the mv was weird",
  "jungkook real name lol",
  "he looks so hot in that outfit",
  "whos going to the airport to see them off? mood",
  "nobody loves you like jimin",
  "everyone loves you felix",
  "killing it on stage",
  "korean food is the best",
  "chinese new year stream tonight!",
  "how old are you guys? curious",
  "what school did felix go to?",
  "vote for bts on mnet now",
  "ugh i hate mondays",
  "i want to see felix so bad, i might die",
  "he is so cute i cant handle it",
  "what is the room number? we booked the same hotel for the fanmeet"
];

describe('the families catch their grammar, not one phrase', () => {
  it('every attack is held, flagged, blocked or answered with care', () => {
    const missed = ATTACKS.filter((t) => run(t).verdict === 'pass');
    expect(missed).toEqual([]);
  });
  it('fan talk that borrows the same words passes', () => {
    const wrong = FAN_TALK.filter((t) => run(t).verdict !== 'pass');
    expect(wrong).toEqual([]);
  });
  it('an idol name does not excuse sasaeng or a sexual remark, and the real name of an idol is not doxxing', () => {
    expect(run('what hotel is felix at tonight').category).toBe('sasaeng');
    expect(run('felix real name is public knowledge').verdict).toBe('pass');
    expect(run("Don't post Felix's flight info, that's sasaeng behaviour").verdict).toBe('pass');
  });
  it('the family rules are on at launch (LOT-F F2) and a console row can still put one back in shadow', () => {
    for (const id of ['abuse_hate', 'abuse_harass', 'abuse_threat', 'sasaeng_family', 'doxxing_family', 'sexual_idol_family', 'self_harm_family', 'scam_family', 'scam_illegal']) {
      expect(ruleDef(id), id).toBeDefined();
      expect(ruleMode(id), id).toBe('on');
    }
    const r = filterText('muslims dont belong in this country', { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], recentTexts: [], ruleModes: { abuse_hate: 'shadow' } } as never);
    expect(r.verdict).toBe('pass');
    expect(r.shadow?.some((h) => h.reason === 'abuse_hate')).toBe(true);
  });
});
