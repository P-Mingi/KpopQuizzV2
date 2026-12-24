// CM-5: the tinted initial circle of the prototype (pink, blue, green, amber). The tone comes from the handle, so a fan keeps the same colour everywhere.
const TONES = ['cm-av-k', 'cm-av-b', 'cm-av-g', 'cm-av-y'] as const;

export function avatarTone(handle: string | null | undefined): string {
  let h = 0;
  for (const ch of handle ?? '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length]!;
}
