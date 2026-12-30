// Owner rule (pictures stay visible), 30/12: a card whose framing no longer matches its cut file still shows that file.
import { describe, expect, it } from 'vitest';

import { photoPicture } from './ui-model';

type P = Parameters<typeof photoPicture>[0];
const base = { url: 'https://x.test/a-50-30-1x.webp', url2x: 'https://x.test/a-50-30-2x.webp', fileFocalX: 50, fileFocalY: 30, focalX: 50, focalY: 30, sourceUrl: null, src: null };

describe('photoPicture', () => {
  it('a fresh cut file: the file and its 2x', () => {
    expect(photoPicture(base as unknown as P)).toEqual({ src: base.url, srcSet: `${base.url} 1x, ${base.url2x} 2x`, cut: true });
  });
  it('a framing moved after the cut (Holo, 49 and 24): still the file, never no picture', () => {
    expect(photoPicture({ ...base, focalX: 49, focalY: 24 } as unknown as P)).toEqual({ src: base.url, srcSet: `${base.url} 1x, ${base.url2x} 2x`, cut: true });
  });
  it('a moved framing with a source: the source first, as before', () => {
    expect(photoPicture({ ...base, focalX: 49, focalY: 24, sourceUrl: 'https://x.test/src.jpg' } as unknown as P)).toEqual({ src: 'https://x.test/src.jpg', srcSet: null, cut: false });
  });
  it('no file and no source: no picture', () => {
    expect(photoPicture({ ...base, url: null, url2x: null } as unknown as P)).toBeNull();
  });
});
