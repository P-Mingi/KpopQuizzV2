import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

// CM-PC01: the card is the same for every fan. No bio, and "View passport" is drawn without reading the card, so nothing on it can tell an age.
const SRC = readFileSync(join(__dirname, 'profile-card.tsx'), 'utf8');

describe('profile-card.tsx: the same buttons for everybody', () => {
  it('"View passport" does not depend on the card read, a bio or an adult flag', () => {
    const fn = SRC.slice(SRC.indexOf('function PassportLink'), SRC.indexOf('/** The rest of the card'));
    expect(fn).toContain('View passport');
    expect(fn).not.toMatch(/useProfileCard|bio|adult|return null/);
    expect(SRC).not.toMatch(/showsPassportLink|\.adult|adult\?|card\.bio/);
  });
  it('the passport link is drawn for every card, signed in or not', () => {
    const actions = SRC.slice(SRC.indexOf('cm-profile-actions'));
    expect(actions.indexOf('<PassportLink')).toBeGreaterThan(-1);
    expect(actions.indexOf('<PassportLink')).toBeLessThan(actions.indexOf('signedIn && !self'));
  });
  it('no age wording and no locked passport state in the card', () => {
    expect(SRC.replace(/\/\/.*$/gm, '')).not.toMatch(/15 to 17|15-17|minor|teen|under 18|\blocked\b/i);
  });
});
