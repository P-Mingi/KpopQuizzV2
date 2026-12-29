'use client';

import { UxButton } from '@/components/ux-v1/button';
import { soundUrl } from '@/lib/learn/korean/sounds';

let playing: HTMLAudioElement | null = null;

/** Plays one sound at a time. The file is asked for on the tap only; a sound that cannot play is silent, the course goes on. */
function play(url: string): void {
  playing?.pause();
  playing = new Audio(url);
  void playing.play()?.catch(() => {});
}

/** "Listen" for a Korean text, nothing when that text has no sound (number lessons, a take the owner has not chosen). Never autoplays. */
/** `part` is the part of the course: the numbers have no sounds yet, so their lessons never offer one (some words would match). */
export function ListenButton({ text, part }: { text: string; part: 'letters' | 'words' | 'numbers' }): React.ReactElement | null {
  const url = part === 'numbers' ? null : soundUrl(text);
  if (!url) return null;
  return (
    <UxButton variant="ghost" size="lg" onClick={() => play(url)}>
      Listen<span className="sr-only" lang="ko"> {text}</span>
    </UxButton>
  );
}
