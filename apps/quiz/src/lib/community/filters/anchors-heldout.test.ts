// AUTOMOD-PERF: the held-out sets h1 to h7, judged with the anchors on and off (see anchors.test.ts).
import { afterAll, describe } from 'vitest';

import { setAnchorsForTest } from './anchors';
import { corpus, sameVerdicts } from './anchors-equality';

afterAll(() => setAnchorsForTest(true));

describe('the anchors change no verdict on the held-out sets', () => {
  for (const name of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7']) sameVerdicts(name, corpus(name));
});
