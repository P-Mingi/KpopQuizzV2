'use client';

import { useState } from 'react';

import { CmLink } from '@/components/community/cm/doc-link';

import type { ComponentProps } from 'react';

// COUTS-1: a link that is on every page (top bar, tab bar, footer) or in a long list. next/link prefetches a link as soon as it is within 200 px of the
// viewport, so every page view asked for every page of the chrome: 106K function calls a week on /quizzes and 50K on /create, almost all prefetches.
// This one asks for nothing until the visitor shows intent (mouse over, finger down, keyboard focus); from then on it is the default next/link, so the page
// is on its way before the click lands. The pattern is the one of the Next docs ("Hover-triggered prefetch"). The served HTML is that of next/link.

type Props = ComponentProps<typeof CmLink>;

export function IntentLink({ onMouseEnter, onTouchStart, onFocus, ...rest }: Props): React.ReactElement {
  const [intent, setIntent] = useState(false);
  return (
    <CmLink
      {...rest}
      prefetch={intent ? null : false}
      onMouseEnter={(e) => { setIntent(true); onMouseEnter?.(e); }}
      onTouchStart={(e) => { setIntent(true); onTouchStart?.(e); }}
      onFocus={(e) => { setIntent(true); onFocus?.(e); }}
    />
  );
}
