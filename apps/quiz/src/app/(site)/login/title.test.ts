// UX-1 A8 (prototype D, WCAG 2.4.2): the /login title is "Sign in"; the site template adds " | KpopQuiz" once.
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/passport-ui/login-body', () => ({ LoginBody: () => null }));

describe('/login title', () => {
  it('kpop: "Sign in", no brand of its own, still noindex', async () => {
    const { metadata } = await import('./layout');
    expect(metadata.title).toBe('Sign in');
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it('the sister sites say the same', async () => {
    const { metadata } = await import('../../sites/[site]/login/page');
    expect(metadata.title).toBe('Sign in');
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });
});
