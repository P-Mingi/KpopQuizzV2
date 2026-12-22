import type { Metadata } from 'next';

export const metadata: Metadata = {
  // UX-1 A8 (prototype D, WCAG 2.4.2): the site template adds " | KpopQuiz" once; "in" in lower case like the site's button.
  title: 'Sign in',
  robots: { index: false, follow: true },
};

interface LoginLayoutProps {
  children: React.ReactNode;
}

export default function LoginLayout({ children }: LoginLayoutProps): React.ReactElement {
  return <>{children}</>;
}
