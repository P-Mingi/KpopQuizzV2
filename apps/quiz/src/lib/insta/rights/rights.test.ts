import { describe, expect, it } from 'vitest';

import { checkImageRights, RightsRefused, type ImageClaim } from './rights';

const refused = (c: ImageClaim, code: string): void => {
  try {
    checkImageRights(c);
  } catch (e) {
    expect(e).toBeInstanceOf(RightsRefused);
    expect((e as RightsRefused).code).toBe(code);
    return;
  }
  throw new Error('should have been refused');
};

describe('rights guard', () => {
  it('accepts our own graphics', () => {
    expect(checkImageRights({ source: 'render', ref: 'mascot-default' })).toMatchObject({ ok: true, creditLine: null, overlayTextAllowed: true });
  });
  it('refuses a render source given as a link', () => {
    refused({ source: 'render', ref: 'https://example.org/a.png' }, 'render_input_url');
  });
  it('accepts a verified Commons photo and builds the credit line', () => {
    const v = checkImageRights({ source: 'commons', ref: 'commons:File_Example.jpg', licence: 'CC BY 4.0', author: 'A. Author', fileTitle: 'File:Example.jpg', verified: true });
    expect(v.creditLine).toBe('Photo: A. Author (CC BY 4.0) via Wikimedia Commons');
    expect(v.overlayTextAllowed).toBe(true);
  });
  it('never lets text over a CC BY-SA photo', () => {
    const v = checkImageRights({ source: 'commons', ref: 'commons:x', licence: 'CC BY-SA 3.0', author: 'B', fileTitle: null, verified: true });
    expect(v.overlayTextAllowed).toBe(false);
  });
  it('refuses unverified, off-list or author-less Commons photos', () => {
    refused({ source: 'commons', ref: 'commons:x', licence: 'CC BY 4.0', author: 'A', fileTitle: null, verified: false }, 'commons_unverified');
    refused({ source: 'commons', ref: 'commons:x', licence: 'CC BY-NC 4.0', author: 'A', fileTitle: null, verified: true }, 'commons_unverified');
    refused({ source: 'commons', ref: 'commons:x', licence: 'CC BY 4.0', author: null, fileTitle: null, verified: true }, 'commons_unverified');
  });
  it('needs the owner attestation', () => {
    refused({ source: 'owner', ref: 'upload:1', attestedOwn: false, noMinor: true, credit: null }, 'owner_unattested');
    refused({ source: 'owner', ref: 'upload:1', attestedOwn: true, noMinor: false, credit: null }, 'owner_unattested');
    expect(checkImageRights({ source: 'owner', ref: 'upload:1', attestedOwn: true, noMinor: true, credit: 'The owner' }).creditLine).toBe('Photo: The owner');
  });
  it('refuses idol photos, group logos, creator covers and every other source', () => {
    for (const ref of ['public/idols/some-idol.webp', '/idols/x.jpg', 'idol-photos/abc.jpg', 'storage/group-logo.png', 'public/logos/x.png', 'quiz-images/cover-1.jpg', 'covers/q1.png']) {
      refused({ source: 'owner', ref, attestedOwn: true, noMinor: true, credit: null }, 'source_not_allowed');
    }
    refused({ source: 'scrape', ref: 'x' }, 'source_not_allowed');
    refused({ source: 'render', ref: '' }, 'source_not_allowed');
  });
});
