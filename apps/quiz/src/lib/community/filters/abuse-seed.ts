// AUTOMOD-1 piece 7 (regles.md section 8, item 11): the abuse terms of the community migration, embedded so the abuse list is never empty.
// load.ts uses them whenever `verse_banned_terms` cannot be read (the filter fails closed on abuse, never open). They are the 'block' rows of
// docs/pending-migrations/v12-community-posts.sql, in file order; `abuse-seed.test.ts` proves the two are equal. Generated, do not edit by hand:
// change the SQL, then copy the terms again.

import type { BannedTerm } from '@/lib/verse/banned-match';

const TERMS: readonly string[] = [
  'porn', 'porno', 'pornography', 'pornhub', 'xvideos', 'xhamster', 'redtube', 'hentai', 'nsfw', 'nudes', 'send nudes', 'sex tape', 'sextape',
  'blowjob', 'blow job', 'handjob', 'rimjob', 'deepthroat', 'cumshot', 'creampie', 'gangbang', 'bukkake', 'dildo', 'masturbate', 'masturbating',
  'masturbation', 'jerk off', 'jack off', 'wank', 'wanker', 'pussy', 'cunt', 'twat', 'tits', 'titties', 'cocksucker', 'dickhead', 'dick pic',
  'suck my dick', 'horny', 'incest', 'rape', 'rapist', 'pedophile', 'fuck', 'fucking', 'fucker', 'motherfucker', 'fck', 'fuk', 'fvck', 'phuck',
  'stfu', 'bitch', 'slut', 'whore', 'skank', 'asshole', 'retard', 'retarded', 'nigger', 'nigga', 'faggot', 'fag', 'dyke', 'tranny', 'gook', 'jap',
  'kike', 'wetback', 'kill yourself', 'kys', 'pute', 'putain', 'salope', 'salaud', 'connard', 'connasse', 'enculé', 'enculer', 'enfoiré', 'bâtard',
  'fils de pute', 'fdp', 'nique ta mère', 'ntm', 'pédé', 'tapette', 'gouine', 'nègre', 'bougnoule', 'youpin', 'bicot', 'branlette', 'branleur',
  'suceuse', 'partouze', 'levrette', 'éjaculer', 'violeur', 'pédophile', 'suicide toi', 'puta', 'puto', 'putita', 'hijo de puta', 'hdp', 'zorra',
  'pendejo', 'pendeja', 'cabrón', 'gilipollas', 'culero', 'chinga tu madre', 'chingada', 'coño', 'verga', 'polla', 'follar', 'pajero', 'maricón',
  'marica', 'joto', 'sudaca', 'subnormal', 'violador', 'pedófilo', 'mátate', 'kontol', 'memek', 'ngentot', 'entot', 'ngewe', 'jembut', 'peler',
  'pepek', 'bokep', 'colmek', 'sange', 'lonte', 'pelacur', 'bangsat', 'bajingan', 'jancok', 'jancuk', 'pemerkosa', '씨발', '시발', '씨팔', '시팔', '씨빨',
  'ㅅㅂ', 'ㅆㅂ', '병신', '븅신', 'ㅂㅅ', '개새끼', '개새기', '개색기', '씹새끼', '좆', '좆까', '좆같은', '미친년', '미친놈', '썅년', '창녀', '니애미', '느금마', '엠창', '섹스', '야동', '포르노', '강간',
  '김치녀',
];

export const ABUSE_SEED: readonly BannedTerm[] = TERMS.map((term) => ({ term, action: 'block' as const }));
