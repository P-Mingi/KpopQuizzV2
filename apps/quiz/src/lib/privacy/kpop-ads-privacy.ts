// Integrator, lot LAUNCH-POLISH-2 E (2026-11-23): kpopquiz.org gets ready for Google AdSense (no ad slot yet). The Advertising section says the
// same as the hub's (copy/hub/h1.ts, privacy.ads.*): AdSense, the consent of Google's certified tool, personalised ads only with consent, never
// for a player known to be under 18, cookies; p7 (ADS-READY-1, 2026-12-07) is the side ad test. A test keeps the shared sentences equal to the hub's (kpop-ads-privacy.test.ts). Read by app/(site)/privacy/page.tsx.
export const KPOP_ADS_PRIVACY = {
  p1: 'kpopquiz.org may show ads from Google AdSense. This section says what happens when one runs.',
  p2: 'Where ads run, Google and its partners can set cookies or use identifiers on your device to show ads, to measure them, to limit how often you see one and to remember your consent choice. Those cookies are Google\'s, not ours, and their names can change. Google explains what it does in its own privacy policy.',
  p3: 'In the European Economic Area, the United Kingdom and Switzerland, and when we cannot tell where you are, no ad is requested before you answer a consent message. The message comes from Google\'s certified consent tool and follows the IAB Transparency and Consent Framework (TCF). If you refuse, no ad is requested.',
  p4: 'Personalised ads are shown only with your consent. Without it, ads are not personalised: Google picks them from the page, not from your history.',
  p5: 'No ad request is marked as child directed for a whole country, nor for visitors whose country we cannot tell.',
  p6: 'We do not ask your age. We never ask for personalised ads for a player we know to be under 18.',
  p7: 'Side ad test: for part of the visitors on a computer, one Google ad can appear beside a quiz, once per visit and never in the first quiz. To show it only once per visit, a small note is kept in your browser (local storage, no name and no personal data), and nothing is written there for visitors who must answer the consent message until they have agreed. We also count, without cookies and without names, how many visits go on to another quiz, with and without the ad.',
} as const;

/** The p3 sentence on a refusal: with NET_QUIZ_SIDE_AD_CONSENT_REGIONS off (today) and on (owner, 2026-12-14, ads in Europe: Google's limited ads). */
export const P3_REFUSAL_OFF = ' If you refuse, no ad is requested.';
export const P3_REFUSAL_LIMITED = ' If you refuse, an ad can still be requested, never personalised: Google then serves only what it calls limited ads.';

/** The Advertising section for the flag: off, KPOP_ADS_PRIVACY itself (today's text, byte for byte); on, p3 says that a refusal still gets a limited ad. */
export function kpopAdsPrivacy(limitedAds: boolean): Readonly<Record<keyof typeof KPOP_ADS_PRIVACY, string>> {
  if (!limitedAds) return KPOP_ADS_PRIVACY;
  return { ...KPOP_ADS_PRIVACY, p3: KPOP_ADS_PRIVACY.p3.replace(P3_REFUSAL_OFF, P3_REFUSAL_LIMITED) };
}
