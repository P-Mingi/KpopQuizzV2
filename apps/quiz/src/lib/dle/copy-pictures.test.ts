// ADSENSE-2 (question 30): what /daily says about pictures is what the code does.
import { describe, expect, it } from 'vitest';

import { dleCopy, gameCopy } from './copy';

describe('the picture sentences of the daily games', () => {
  it('Kpopdle: licensed, credited where the licence asks for it', () => {
    expect(dleCopy('en').how2).toContain('Every photo is licensed, and credited where its licence asks for it;');
    expect(dleCopy('fr').how2).toContain('créditées quand leur licence le demande');
  });

  it('Otakudle: the three anime games, by name', () => {
    expect(gameCopy('otakudle', 'en').how2).toContain('Character pictures in Otakudle, Otakudle One Piece and Otakudle Dragon Ball belong to their rights holders.');
    expect(gameCopy('otakudle', 'fr').how2).toContain('Otakudle, Otakudle One Piece et Otakudle Dragon Ball appartiennent à leurs ayants droit.');
  });
});
