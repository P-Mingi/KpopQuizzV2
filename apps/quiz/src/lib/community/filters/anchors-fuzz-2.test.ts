// AUTOMOD-PERF: part 2 of 4 of the fuzz of 20000 mutated texts (anchors-equality.ts), anchors on against off.
import { afterAll, describe } from 'vitest';

import { setAnchorsForTest } from './anchors';
import { sameFuzzVerdicts } from './anchors-equality';

afterAll(() => setAnchorsForTest(true));

describe('the anchors change no verdict on mutated texts', () => {
  sameFuzzVerdicts(202, 5000);
});
