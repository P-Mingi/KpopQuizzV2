'use client';

import { useState } from 'react';

import css from './course.module.css';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Delete', '0', 'OK'];

/** A number of up to three digits, typed on buttons (mouse, touch and keyboard alike). */
export function NumberPad({ disabled, onSubmit }: { disabled: boolean; onSubmit: (n: number) => void }): React.ReactElement {
  const [typed, setTyped] = useState('');
  const press = (k: string): void => {
    if (k === 'Delete') setTyped((t) => t.slice(0, -1));
    else if (k === 'OK') { if (typed) onSubmit(Number(typed)); }
    else setTyped((t) => (t.length < 3 ? t + k : t));
  };
  return (
    <>
      <p className={css.typed} aria-live="polite">{typed}</p>
      <div className={css.pad}>
        {KEYS.map((k) => <button key={k} type="button" className={css.option} disabled={disabled} onClick={() => press(k)}>{k}</button>)}
      </div>
    </>
  );
}
