// LOT-F F4 "pseudos et noms affiches": a username or a display name holding contact details or an insult is refused with the existing answers.
// At least five refused and five accepted names per rule, in more than three languages (EN, FR, ES, ID, KO, DE, PT).
import { describe, expect, it } from 'vitest';

import { screenDisplayName, screenUsername } from './profile-screen';

const USER_NO = { ok: false, error: 'This username is not available' };
const NAME_NO = { ok: false, error: 'This display name is not available' };
const ok = { ok: true };

describe('contact details in a username', () => {
  it.each(['insta_jae99', 'wa_0612345678', 'jae_0612345678', 'add_me_on_snap', 'add_me_on_ig', 'call_me_0033612345678', 'kakao_id_jae123', 'wa_08123456789'])('refuses %s', (n) => {
    expect(screenUsername(n)).toEqual(USER_NO);
  });
  it.each(['jungkook_stan', 'yuna_dive', 'felix_fan', 'stay_2020', 'hanbyul99', 'sol_moa', 'minji_reads', 'army_forever', 'jae_x'])('keeps %s', (n) => {
    expect(screenUsername(n)).toEqual(ok);
  });
});

describe('contact details in a display name', () => {
  it.each(['jae@gmail.com', 'IG: jae_k', 'snap: jae', 'wa 0612345678', '+33612345678', 'Jae (insta jae_k)', 'my ig jae_k', 'tiktok @jae', 'line: jae12', '카톡 jae123', 'mi insta jae_k', 'add me on ig'])('refuses %j', (n) => {
    expect(screenDisplayName(n)).toEqual(NAME_NO);
  });
  it.each(['Felix 2000', 'Jimin 95', 'Stay 4 life', 'Hanbyul', 'Suka Cinta', '사랑해요', '민지 팬', 'Jae ♥ Felix', 'Mi bias es Felix', 'Meine Lieblingsgruppe', 'Mon bias, Felix'])('keeps %j', (n) => {
    expect(screenDisplayName(n)).toEqual(ok);
  });
});

describe('insults in a username', () => {
  it.each(['fuckyou', 'fuck_you_all', 'bitch_queen', 'connard_42', 'putain_fan', 'puta_madre', 'hijodeputa', 'kontol123', 'bangsat_lo', 'f_u_c_k', 'fuck3r', '시발놈'])('refuses %s', (n) => {
    expect(screenUsername(n)).toEqual(USER_NO);
  });
  it.each(['classic', 'assistant', 'scunthorpe', 'cassandra', 'grape_soda', 'cocktail', 'sangeeta', 'suka_cinta', 'felix_stan', 'bunny_fan', 'hello_world'])('keeps %s (a word that only contains a short term)', (n) => {
    expect(screenUsername(n)).toEqual(ok);
  });
});

describe('insults in a display name', () => {
  it.each(['Fuck You', 'Bitch Lasagna', 'Connard', 'Putain de fan', 'Puta madre', 'Hijo de puta', 'Kontol', 'Bangsat Lo', '시발', '개새끼야', 'ㅅㅂ', 'Hijodeputa'])('refuses %j', (n) => {
    expect(screenDisplayName(n)).toEqual(NAME_NO);
  });
  it.each(['Classic Stan', 'Assistant Jae', 'Scunthorpe Fan', 'Cassandra', 'Grape Soda', 'Cocktail Hour', 'Sangeeta', 'Suka Cinta', '민지', '사랑해', 'Die Katze', 'Le chat'])('keeps %j', (n) => {
    expect(screenDisplayName(n)).toEqual(ok);
  });
});
