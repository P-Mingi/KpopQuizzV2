'use client';

import { useState } from 'react';

import { BTN } from './ui';

export function CopyButton({ text, label }: { text: string; label: string }): React.ReactElement {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle');
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setState('ok');
    } catch {
      setState('fail');
    }
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className={BTN} onClick={() => void copy()}>{label}</button>
      <span role="status" aria-live="polite" className="text-xs text-secondary">{state === 'ok' ? 'Copié' : state === 'fail' ? 'Copie impossible : sélectionnez le texte à la main' : ''}</span>
    </span>
  );
}
