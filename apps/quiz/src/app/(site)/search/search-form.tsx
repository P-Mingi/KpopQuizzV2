'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

/** UX-1 Q11 (MO8): a pointer with hover (a desktop) gets the focus on arrival; a phone does not, so its keyboard does not cover the page. */
const DESKTOP_POINTER = '(hover: hover) and (pointer: fine)';

export function SearchForm({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window.matchMedia === 'function' && window.matchMedia(DESKTOP_POINTER).matches) input.current?.focus();
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = value.trim();
    if (q.length >= 2) {
      router.push(`/search?q=${encodeURIComponent(q)}`);
    }
  }

  // UX-1 Q11 (prototype D, "Après"): a 48 px row with 16 px text, so Safari iOS does not zoom the page on focus,
  // a "search" key on the phone keyboard, no capital and no autocorrect, and a 40 px clear button.
  return (
    <form className="kq-search-form" role="search" onSubmit={handleSubmit} style={{
      display: 'flex', alignItems: 'center', gap: 8,
      minHeight: 48, padding: '0 4px 0 14px', marginBottom: 16,
      background: 'var(--ux-surface, var(--bg-surface))', border: '1px solid var(--ux-hair, var(--border))',
      borderRadius: 12,
    }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--ux-input, var(--text-tertiary))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
        <circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" />
      </svg>
      <input
        ref={input}
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search quizzes, groups, members..."
        style={{
          flex: 1, minWidth: 0, border: 0, outline: 0, background: 'transparent', WebkitAppearance: 'none', appearance: 'none',
          color: 'var(--ux-ink, var(--text-primary))', fontSize: 16, fontFamily: 'inherit',
        }}
      />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => setValue('')} style={{
          width: 40, height: 40, display: 'grid', placeItems: 'center', flex: 'none',
          background: 0, border: 0, color: 'var(--ux-muted, var(--text-tertiary))', cursor: 'pointer', padding: 0, lineHeight: 1,
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      )}
    </form>
  );
}
