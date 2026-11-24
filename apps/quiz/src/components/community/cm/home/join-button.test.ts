// COMMUNITY-1, lane C (CMC): until the viewer state arrives the Join button is disabled, busy, and has no "Join {name}" name (no wrong state).
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => () => undefined }));
vi.mock('@/components/ux-v1/toast', () => ({ useUxToast: () => () => undefined }));

import { JoinButton } from './join-button';

describe('JoinButton while the viewer is loading', () => {
  const out = renderToStaticMarkup(h(JoinButton, { spaceId: 1, slug: 'stray-kids', name: 'Stray Kids' }));
  it('is marked loading, disabled and busy', () => {
    expect(out).toContain('data-viewer="loading"');
    expect(out).toMatch(/<button[^>]*disabled/);
    expect(out).toContain('aria-busy="true"');
  });
  it('does not claim to be "Join Stray Kids"', () => {
    expect(out).not.toContain('aria-label="Join Stray Kids"');
  });
});
