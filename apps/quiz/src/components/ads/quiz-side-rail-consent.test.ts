// G4 (ADS-2): the consent path of the side rail, read in its source (the behaviour in a browser is proved by e2e/o1/ADS/side-ad-consent.ads.ts).
// The hub's rule, with no consent script of ours: the AdSense code carries Google's message, every request is paused before the script and until the TCF answer
// says yes, non personalised without consent or for a known minor, and a region outside the consent regions never reads the TCF API.
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('./quiz-side-rail.tsx', import.meta.url), 'utf8');

describe('the rail in a consent region', () => {
  it('pauses the requests and sets non personalised BEFORE the script is added, and resumes them only after the answer', () => {
    const consent = src.slice(src.indexOf("if (region === 'consent') {"));
    const iPause = consent.indexOf('pauseAdRequests = 1');
    const iNpa = consent.indexOf('requestNonPersonalizedAds = 1');
    const iScript = consent.indexOf('addScript()');
    const iWait = consent.indexOf('await waitForConsent');
    const iResume = consent.indexOf('pauseAdRequests = 0');
    const iPush = consent.indexOf('.push({})');
    expect(iPause).toBeGreaterThan(-1);
    expect(iNpa).toBeGreaterThan(-1);
    expect(iPause).toBeLessThan(iScript);
    expect(iNpa).toBeLessThan(iScript);
    expect(iScript).toBeLessThan(iWait);
    expect(iWait).toBeLessThan(iResume);
    expect(iResume).toBeLessThan(iPush);
  });
  it('the mode comes from the shared rule (consent for purposes 1, 3 and 4, no known minor), and the visit is stored only after the answer', () => {
    expect(src).toMatch(/personalised = requestMode\(ctx, tc\) === 'personalised'/);
    expect(src).toMatch(/requestNonPersonalizedAds = personalised \? 0 : 1/);
    expect(src.indexOf('await waitForConsent')).toBeLessThan(src.indexOf('ctl.consentGranted()'));
  });
  it('G4 (owner, 2026-12-14): a refusal gets its request but no stored visit: consentGranted runs only behind storageAllowed (purpose 1)', () => {
    expect(src.match(/ctl\.consentGranted\(\)/g)).toHaveLength(1);
    expect(src).toContain('if (storageAllowed(ctx, tc)) ctl.consentGranted();');
    expect(src).toMatch(/if \(ok && requestAllowed\(ctx, tc\)\) resolve\(tc\)/);
  });
  it('outside a consent region nothing reads the TCF API: the wait sits inside the consent branch only', () => {
    expect(src.match(/waitForConsent\(/g)).toHaveLength(2); // the definition and the one call
    expect(src.indexOf("if (region === 'consent') {")).toBeLessThan(src.indexOf('await waitForConsent'));
  });
  it('no consent script and no other vendor: only the TCF API of the AdSense code is read', () => {
    expect(src).not.toMatch(/fundingchoices|cookiebot|onetrust|usercentrics|didomi|iubenda|quantcast|sourcepoint|consentmanager/i);
    expect(src.match(/__tcfapi\(/g)).toHaveLength(1);
  });
});
