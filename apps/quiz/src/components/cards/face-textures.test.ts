import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textureCss } from './face-textures';

describe('the generated textures of the card faces', () => {
  it('cards-face-tex.css is exactly what face-textures.ts generates (regenerate it, never edit it)', () => {
    const file = readFileSync(join(__dirname, '../../styles/cards/cards-face-tex.css'), 'utf8');
    expect(file).toBe(textureCss());
  });
  it('holds no em dash, en dash or ellipsis character', () => {
    const bad = new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]`);
    expect(bad.test(textureCss())).toBe(false);
  });
});
