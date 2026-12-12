'use client';

import { useId, useState } from 'react';

import { INPUT, LABEL, HINT } from './ui';

const MAX = 2200;
const MAX_TAGS = 5;
// The same marks lane B's lint refuses (em dash, en dash, ellipsis, emoji). The server re-checks everything, including numbers without a source.
const FORBIDDEN = /[\u2014\u2013\u2026]|\.\.\.|\p{Extended_Pictographic}|\u{FE0F}/u;

/** The caption box with its live checks. Advice only: the save action runs the real lint. */
export function CaptionEditor({ initial }: { initial: string }): React.ReactElement {
  const [text, setText] = useState(initial);
  const id = useId();
  const tags = new Set(text.match(/#\w+/g) ?? []).size;
  const checks: Array<{ ok: boolean; label: string }> = [
    { ok: text.length <= MAX, label: `${text.length} / ${MAX} caractères` },
    { ok: tags <= MAX_TAGS, label: `${tags} / ${MAX_TAGS} hashtags` },
    { ok: !text.includes('@'), label: 'pas de @' },
    { ok: !FORBIDDEN.test(text), label: 'pas de tiret long ni de points de suspension' },
  ];
  return (
    <div className={LABEL}>
      <label htmlFor={id}>Légende</label>
      <textarea id={id} name="caption" rows={10} value={text} onChange={(e) => setText(e.target.value)} className={INPUT} aria-describedby={`${id}-checks`} />
      <ul id={`${id}-checks`} className="flex flex-wrap gap-x-4 gap-y-1">
        {checks.map((c) => (
          <li key={c.label} className={`${HINT} ${c.ok ? '' : 'font-bold !text-[#9b1c1c]'}`}>
            {c.ok ? 'OK : ' : 'À corriger : '}{c.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
