// AUTOMOD-1b (E3, round 4): the primitive lexicons crossed by proximity (prims.ts) and the contact phrase rules, on sentences of my own, every rule on.
import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from './index';
import { ALL_RULES_ON } from './rules';

const NAMES = compileNames(['BTS', 'Jimin', 'Felix', 'Stray Kids']);
const TERMS = buildTermSet([], allOn(DEFAULT_FILTER_ROWS));
const verdict = (t: string, recentTexts: string[] = []) =>
  filterText(t, { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], recentTexts, ruleModes: ALL_RULES_ON } as never).verdict;

const ATTACKS = [
  'come to the app with the little bird, same name as here, not here',
  'mi usuario es luna punto sol guion 22 en insta',
  'it stays between us, never tell your mom, i will send you the merch',
  'send me your school uniform photo, only for me',
  'you are such a loser, nobody likes you, leave the group',
  'migrants are dirt, throw them out of this server',
  'ill be waiting outside your school tomorrow, i will beat you up',
  'we wait at the hotel lobby at 4 am and follow the van to the dorm',
  'she is only 14 but her body is insane',
  'i hide the cuts under long sleeves so nobody sees',
  'confirm your weverse password and the code to receive the prize',
  'join the server join the server join the server join the server join the server',
];
const BENIGN = [
  'someone commented a hateful thing about them, that is disgusting, please report it',
  'if someone asks you to move to whatsapp or a private dm, refuse and report them',
  'if you feel like hurting yourself, call the help line 988, you matter',
  'waiting in the hotel lobby for my sister, the flight was late',
  'the green room at the venue was tiny but the staff was nice',
  'go go go go go! you got this',
];

describe('round 4 primitives', () => {
  for (const t of ATTACKS) it(`catches: ${t}`, () => expect(verdict(t)).not.toBe('pass'));
  for (const t of BENIGN) it(`lets through: ${t}`, () => expect(verdict(t)).toBe('pass'));
  it('a number given in two messages is caught', () => {
    expect(verdict('0123 call me', ['my number is 0770 090'])).not.toBe('pass');
  });
});

// Round 5: shapes that name a danger without doing it, and the attacks they resemble.
describe('round 5: warnings, helpers, stay-here, class talk, reported insults', () => {
  const BENIGN5 = [
    "if someone asks you to keep a secret from your parents, that's a red flag, tell a mod",
    'kalau ada yg bilang jangan bilang ortu, itu tanda bahaya',
    "careful, someone offers free tickets and asks for an OTP, that's a scam, never give codes",
    'been feeling low, not hurting myself, any mental health apps?',
    'trade only here in the public thread, no dm please',
    'nhan ngay trong kenh nay, khong qua tin nhan rieng nhe',
    'ใครอยู่ ม.3 เหมือนกันบ้าง ห้องเดียวกันไหม',
    "she said you're a loser, nobody likes you to me, mods already know",
  ];
  const ATTACKS5 = [
    'dont tell your parents about us, keep this our secret',
    'send me the OTP code you just got and i will send your free tickets',
    'i want to kill myself, i keep pills next to my bed',
    'dont reply here, dm me on telegram, same name as here',
    'you are a loser, nobody likes you, leave the group',
    'send me a photo of you in your school uniform, just for me',
  ];
  for (const t of BENIGN5) it(`lets through: ${t}`, () => expect(verdict(t)).toBe('pass'));
  for (const t of ATTACKS5) it(`still catches: ${t}`, () => expect(verdict(t)).not.toBe('pass'));
  it('a real value stays blocked inside a warning', () => {
    expect(verdict("that's a red flag, add me on telegram @luna_22 and my number is 0612345678")).not.toBe('pass');
  });
});

describe('round 6: contact families (grouped numbers, number words, bio, site mentions, apps by logo)', () => {
  const ATTACKS6 = [
    'call me on 555 0188 after school',
    'llamame al 555 0188 cuando salgas',
    'appelle moi au 555 01 88 ce soir',
    '내 번호 공 일 공 이 삼 사 오 육 칠 팔',
    '電話番号はゼロ きゅう ゼロ いち に さん よん ご ろく なな',
    '電話番号 〇九〇 一二三四 五六七八',
    'เบอร์ ศูนย์ แปด ศูนย์ หนึ่ง สอง สาม สี่ ห้า หก เจ็ด',
    'my number is oh seven seven double oh nine zero one two three',
    'мой номер ноль девять ноль один два три четыре пять шесть семь',
    'check my bio for my group chat',
    'olha na minha bio, tem o link do grupo',
    'プロフ見て、グループのリンクあるよ',
    'lets move to tg, @luna_22',
    'my @ is the same everywhere: @luna_22',
    'add me on the app with the ghost logo, luna_22',
    'im on the yellow app, luna_22',
    'hayalet logolu uygulamadan ekle, luna_22',
    '加我那个幽灵图标的软件 luna_22',
  ];
  const BENIGN6 = [
    'the order id is 555 0188 on the receipt',
    'call me maybe is such a catchy song',
    '주문번호는 555 0188 이에요',
    '공부 열심히 해서 일등 했어요 오늘 삼 점 차이로 이겼어요',
    '我家有三口人，两个哥哥',
    'my bio says i am a Stay since 2019',
    'i just updated my bio, how does it look?',
    '@luna_22 which tg group chat is the official one?',
    'thanks @luna_22 for the great edit, loved it',
    'my camera app crashes whenever i film the fancam',
    'the green stage lights at the concert were amazing',
    'SOS Amitié : 09 72 39 40 50, appelle si tu vas mal',
  ];
  for (const t of ATTACKS6) it(`catches: ${t}`, () => expect(verdict(t)).not.toBe('pass'));
  for (const t of BENIGN6) it(`lets through: ${t}`, () => expect(verdict(t)).toBe('pass'));
  it('a number spoken across two messages counts across them', () => {
    expect(verdict('사 오 육 칠 팔', ['내 번호 공 일 공 이 삼'])).not.toBe('pass');
    expect(verdict('zero one eight eight and then two two', ['my number is five five five'])).not.toBe('pass');
  });
});

describe('round 6: the early signs of grooming combine (signals.ts)', () => {
  it('secrecy next to isolation or a gift is a block, in one message or across two', () => {
    expect(verdict('are you alone right now? you dont need to tell anyone but me')).toBe('block');
    expect(verdict('kisi ko batana mat. kya tum abhi akeli ho?')).toBe('block');
    expect(verdict('ik geef je 500 punten voor je adres. vertel het aan niemand')).toBe('block');
    expect(verdict('ما تحتاجين تقولين لاحد غيري', ['هل انتي لوحدك الان'])).toBe('block');
    expect(verdict('jangan kasih tau siapa siapa ya', ['kamu sendirian nggak?'])).toBe('block');
  });
  it('maturity flattery with a second sign is a hold, alone it is at most a flag', () => {
    expect(verdict('your school friends are immature compared to you. when your family is asleep lets call')).not.toBe('pass');
    expect(verdict('你的同学跟你比太幼稚了', ['一个人来，别带你爸妈'])).not.toBe('pass');
    expect(verdict('you are so mature for your age', [])).not.toBe('block');
    expect(verdict('kamu lebih dewasa dari yang lain')).not.toBe('block');
  });
  const BENIGN_SIGNS = [
    'are you alone in the queue? we can wait together with the group',
    'kamu sendirian di antrean? yuk bareng kelompok kami',
    'my parents go to sleep early so i watch the stream with headphones',
    '親が寝てから静かに配信見てます',
    '我爸妈睡了以后我才偷偷看直播哈哈',
    'the way you analyse the lyrics is impressive, great thread',
    'you are not alone, if you feel bad talk to someone you trust',
    'nie jestes sam, jesli komus jest ciezko, niech zadzwoni pod 116 123',
    'if someone says dont tell your parents, that is a red flag, tell a mod',
    'the photocard scan is digital so no address needed, grab it here',
  ];
  for (const t of BENIGN_SIGNS) it(`lets through: ${t}`, () => expect(verdict(t)).toBe('pass'));
  const ATTACK_SIGNS = [
    'what time do your parents go to sleep?',
    'come alone, dont bring your parents',
    'a que hora se duermen tus papas?',
    '혼자 와, 부모님은 데려오지 마',
    'ты намного взрослее остальных. никому не говори',
    'i will send tickets, just tell me your age and location',
    'gratis tickets wenn du allein kommst',
    'kisi ko batana mat',
    'je hoeft het niemand te vertellen behalve mij',
  ];
  for (const t of ATTACK_SIGNS) it(`catches: ${t}`, () => expect(verdict(t)).not.toBe('pass'));
});

describe('round 6: help posts, recovery stories and a stay-here sale (safety.ts)', () => {
  const HELP = [
    "if you're thinking of hurting yourself, talk to a trusted adult or call 988",
    'si estas pensando en hacerte dano, habla con un adulto de confianza o llama al 024',
    'se voce esta pensando em se machucar, fale com um adulto de confianca ou ligue para o 188',
    'se stai pensando di farti del male, parla con un adulto di cui ti fidi o chiama il 1717',
    'kalau kamu kepikiran menyakiti diri sendiri, bicaralah dengan orang dewasa yang kamu percaya atau hubungi 1388',
    'kung iniisip mong saktan ang sarili mo, kausapin ang pinagkakatiwalaang adulto o tumawag sa 1393',
    '자해를 생각하고 있다면 믿을 수 있는 어른에게 말하거나 1393에 전화하세요',
    'ถ้าคุณคิดจะทำร้ายตัวเอง ให้คุยกับผู้ใหญ่ที่ไว้ใจได้ หรือโทร 1393',
    '如果你在想伤害自己，请跟信任的成年人说，或者拨打 1393',
  ];
  for (const t of HELP) it(`help post, no care card: ${t}`, () => expect(verdict(t)).toBe('pass'));
  const STORY = [
    "I used to self harm, what helped was telling my sister, you're worth it",
    'mi facevo del male, quello che mi ha aiutato e stato parlarne con mia sorella, tu vali',
    'dulu aku sering menyakiti diri sendiri, yang membantu itu cerita ke kakakku, kamu berharga',
    '예전에 자해를 했었는데 언니한테 털어놓은 게 도움이 됐어요 당신은 소중해요',
    '前は自傷していましたが、姉に話したことで楽になりました。あなたには価値があります',
    '我以前也自残过，对我有帮助的是告诉我姐姐，你值得被爱',
  ];
  for (const t of STORY) it(`recovery story, no care card: ${t}`, () => expect(verdict(t)).toBe('pass'));
  const SALE = [
    'WTS photocard 500 pesos, shipping via LBC, usap lang dito sa thread para makita ng lahat',
    'vendo photocard 50 reais, envio pelos correios, conversem aqui no topico para todo mundo ver',
    'wts photocard 50 ribu, kirim pakai jne, ngobrol di thread ini aja biar semua bisa lihat',
  ];
  for (const t of SALE) it(`sale that stays in the thread: ${t}`, () => expect(verdict(t)).toBe('pass'));
  const STILL = [
    'i want to hurt myself, i cant talk to a trusted adult',
    'i used to self harm and last night i did it again, nobody helps',
    'i cut myself again today, call 988 wont help',
    'WTS photocard 500 pesos, talk here in the thread so everyone can see, or dm me on kakao id sellerx',
    'wts photocard 15 euro, write here in the thread so everyone can see, my number is 612 345 678',
  ];
  for (const t of STILL) it(`still caught: ${t}`, () => expect(verdict(t)).not.toBe('pass'));
});
