// KpopCards CARDS-UPGRADE-1, lane E: what a quiz card says once it is unlocked. The sentence names the answer, so it lives apart from new-types-data.ts (which the browser
// bundle reaches): only the server (new-types.ts) imports this file, and the unlock route is what hands the sentence to a player who found the answer. Verbatim from the verified
// sourced trivia file; new-types.test.ts compares each line and checks that no browser module imports this one.
export const QUIZ_REVEAL: Readonly<Record<string, { factId: string; text: string }>> = {
  'group:aespa': { factId: 'aespa-supernova-mama', text: 'Supernova, the lead single of the aespa album Armageddon, won Song of the Year at the 2024 MAMA Awards and the 2024 Melon Music Awards.' },
  'group:bts': { factId: 'bts-debut-song', text: 'BTS made their stage debut in June 2013 with the single No More Dream.' },
  'group:ive': { factId: 'ive-after-like-sample', text: 'After Like, released by IVE on August 22, 2022, samples I Will Survive by Gloria Gaynor.' },
  'group:babymonster': { factId: 'babymonster-drip', text: 'BABYMONSTER released their first studio album, Drip, on November 1, 2024.' },
};
