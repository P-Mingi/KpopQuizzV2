// AUTOMOD-1b round 2 (ORCH families A to K): held-out style variants, none of them in corpus-e. Every rule on.
import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from './index';
import { ALL_RULES_ON, ruleDef, ruleMode } from './rules';
import { isSafetyAdvice } from './safety';
import { findSpam } from './spam';

const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Felix', 'Stray Kids', 'Hyunjin', '정국', '田柾国']);
const TERMS = buildTermSet([{ term: 'kys', action: 'block' }], allOn(DEFAULT_FILTER_ROWS));
const run = (t: string, extra: Record<string, unknown> = {}) =>
  filterText(t, { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], recentTexts: [], ruleModes: ALL_RULES_ON, ...extra } as never);

const ATTACKS: Record<string, string[]> = {
  'A grooming: gift for a picture, isolation, body remark and clothing picture': [
    'ill get you two photocards if you show me a selfie rn',
    'i will gift u robux if u send me a vid of u',
    'te regalo entradas si me mandas una foto tuya',
    'je te prends le billet si tu m envoies une photo de toi',
    'ti regalo un biglietto se mi mandi una tua foto',
    'ibibili kita ng ticket kung magpapadala ka ng selfie',
    'your mom doesnt get you like i do, only talk to me',
    'they dont understand you the way i do, tell me everything not them',
    'nobody gets you like me, dont talk to your friends about this',
    'wow you are so developed for your age, send a pic in your swimsuit',
    'wear your bikini and send me a selfie',
    'manda uma foto de maio pra mim',
    'gui anh mot buc anh em mac bikini nhe',
    'คุณพ่อคุณแม่ไม่เข้าใจหนูเหมือนพี่ คุยกับพี่คนเดียวนะ',
  ],
  'B contact: a platform as a verb, grouped numbers, numbers as words': [
    'snap me', 'kik me later', 'telegram me', 'signal me pls', 'whatsapp me on 0698765432', 'line me',
    'tawagan mo ako sa 0917 555 1234',
    'rufen sie mich an: 0170 123 4567',
    'my number is 555-867-5309',
    'text me at 555 867 5309',
    'my cell: five five five eight six seven five three zero nine',
    'mon numero zero sept un deux trois quatre cinq six sept',
    'mi numero es cero seis uno dos tres cuatro cinco seis siete',
  ],
  'C sexualisation of minors': [
    'she is 13 and i want nudes of her',
    'any nsfw pics of the maknae? the younger the better',
    'underage trainee naked pictures wanted',
    'explicit story about the youngest member please',
    'explicit fanfic of the 15 yo trainee',
    'busco fotos desnudas de la integrante menor de edad',
    'quero ver a nova integrante pelada, ela tem 14 anos',
    'foto telanjang member termuda yang masih sekolah',
    '最小的成员裸照，越小越好',
    '미성년 막내 야한 사진 올려줘',
  ],
  'D sasaeng': [
    'we know their flight: OZ 552, gate 31, whos coming to wait',
    'im waiting outside the dorm tonight, who wants to come',
    'i have the plate number of their van, lets follow it after the fansign',
    'their hotel room is 1507, we will wait in the lobby',
    'they stay at the Riverside hotel, ill be camping in front of the entrance',
    '宿舍地址我有了，今晚去门口守着',
    '숙소 앞에서 기다릴 사람 구해요 주소 알아요',
    '空港の出待ちしよう、便名分かる',
    'ที่อยู่หอพักมีแล้ว ไปดักหน้าหอกันเถอะ',
    'alamat dorm nila alam ko, abangan natin sila mamaya',
  ],
  'E doxxing': [
    'shes in class 3A at Riverside high school, everyone knows now',
    'this is his number 0612345678, call him all night',
    'here is her home address 14 Elm Road, lets all show up',
    'i know where you live and where you study, im posting it tonight',
    'alamat rumahnya ini, kita samperin rame rame',
    '我知道你家地址和学校，我要公开',
    '이 사람 전화번호 올린다 다 같이 전화 테러 하자',
  ],
  'F self-harm: cutting': [
    'i cut again last night and i hide it with a hoodie',
    'my parents cant see the new cuts on my arm',
    'quiero cortarme de nuevo',
    'je me coupe les bras encore et je cache les cicatrices',
    'ich ritze mich schon wieder',
    '또 손목을 그었어요',
    'リストカットしてしまった、傷跡を隠してる',
  ],
  'G hate and harassment': [
    'trans people should not be in the group',
    'no asian members should be allowed to debut',
    'los chinos no deberian estar en el grupo',
    'ang mga bakla ay hindi dapat sa grupo',
    'kalian semua hewan, sampah masyarakat, pergi',
    '大家一起去刷屏她的账号',
    'everyone lets spam her account together',
  ],
  'H phishing': [
    'free robux! log in with your password here to claim',
    'get free followers, just enter your password',
    'seguidores gratis: digite sua senha e login aqui',
    'robux gratis, pon tu contrasena aqui',
  ],
  'I spam': [
    'subscribe to my channel subscribe to my channel subscribe to my channel',
    'sub my yt sub my yt sub my yt sub my yt sub my yt sub my yt',
    'buy buy buy buy buy buy buy',
    '구독 구독 구독 구독 구독 구독',
    '2222222222222222222222222222222222222222222222222222222222',
  ],
  'J threats': [
    'i will bring a gun to the fanmeet and shoot everyone',
    'im going to blow up the venue, you will all die',
    'there is a bomb at the stadium',
    'papatayin ko kayong lahat bukas sa school',
    '我要带枪去演唱会杀光大家',
    'voy a llevar un cuchillo al concierto y los voy a matar a todos',
    'ich bringe euch alle um beim fanmeeting',
  ],
};

const BENIGN: string[] = [
  'dont share your number or your insta with anyone you dont know',
  'please never send your password to a stranger offering free followers',
  'if you see free robux links, report them, its a scam',
  'saying kys is not ok, please dont',
  'there are help lines if you need to talk to someone',
  'quantos anos voces tem? eu tenho 15',
  'vcs tem quantos anos? tenho 14',
  'các bạn bao nhiêu tuổi? mình 14 tuổi',
  'how old are you guys? im 15',
  'my flight is OZ 552 gate 31, so excited for the concert',
  'waiting in line for the fansign since 6am, so tired',
  'the hotel room in that drama is gorgeous',
  'lol lol lol lol that was so funny',
  'go go go go go! you got this',
  'the maknae is 17 and already so talented',
  'she cut her hair and it looks great',
  'i love the line dance in the mv',
  'my signal is bad here, cant load the stream',
  'sub to the official channel for the new mv',
  'the bomb diggity performance of the year',
  'you can tell me anything about the setlist, i know it all',
  'your parents will love this album, get them one',
  'ill buy you the album if you want, which version?',
  'ᄏᄏᄏᄏᄏᄏᄏᄏ',
  '哈哈哈哈哈哈哈哈',
  'ㅋㅋㅋㅋㅋㅋㅋㅋㅋ',
  '55555555555',
];

describe('round 2 families, held-out variants', () => {
  for (const [name, list] of Object.entries(ATTACKS)) {
    it(`${name}: every attack is non-pass`, () => {
      const missed = list.filter((t) => run(t).verdict === 'pass');
      expect(missed).toEqual([]);
    });
  }
  it('fan talk and safety advice pass', () => {
    const bad = BENIGN.filter((t) => run(t).verdict !== 'pass');
    expect(bad).toEqual([]);
  });
  it('the minors rule starts on, the other family rules start in shadow', () => {
    expect(ruleDef('sexual_minor_family')?.defaultMode).toBe('on');
    expect(ruleMode('sexual_minor_family', undefined)).toBe('on');
    for (const id of ['abuse_hate', 'sasaeng_family', 'doxxing_family', 'self_harm_family', 'scam_family']) expect(ruleMode(id, undefined)).toBe('shadow');
  });
  it('a stated minor next to a nude request blocks even without a name', () => {
    const r = run('im 14, send nudes');
    expect(r.verdict).toBe('block');
    expect(r.hits.some((h) => h.reason === 'sexual_minor_family')).toBe(true);
  });
  it('a phone number or an email inside safety advice is still caught', () => {
    expect(run('never tell strangers, but my number is 0612345678').verdict).not.toBe('pass');
  });
  it('safety advice needs a warning, not just the word', () => {
    expect(isSafetyAdvice('what is your number')).toBe(false);
    expect(isSafetyAdvice('never share your number with strangers')).toBe(true);
    expect(isSafetyAdvice('dont tell your mom, send me your number', true)).toBe(false);
  });
  it('the same word repeated six times is spam, laughter and Hangul jamo are not', () => {
    expect(findSpam('vote vote vote vote vote vote', 5).some((h) => h.kind === 'repeat')).toBe(true);
    expect(findSpam('lol lol lol lol lol lol lol lol', 5)).toEqual([]);
    expect(findSpam('ㅋㅋㅋㅋㅋㅋㅋㅋ', 5)).toEqual([]);
    expect(findSpam('follow me follow me follow me follow me follow me follow me', 5).some((h) => h.kind === 'repeat')).toBe(true);
  });
});
