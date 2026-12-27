import { cookies } from 'next/headers';
import { Suspense } from 'react';

import { NOTICE_COOKIE, parseNotice } from '@/lib/auth/suspension-notice';

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Account Suspended | KpopQuiz',
  robots: { index: false, follow: true },
};

const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// AD-4: the reason and the end of a suspension, when the sign-in just refused left them. Its own boundary, so the page itself stays
// a plain component.
async function SuspensionReason(): Promise<React.ReactElement | null> {
  const notice = parseNotice((await cookies()).get(NOTICE_COOKIE)?.value);
  if (!notice) return null;
  return (
    <p className="text-sm text-primary mb-2 break-words">
      Reason: {notice.reason}
      <br />
      {notice.until ? `Until ${date.format(new Date(notice.until))} (UTC).` : 'No end date.'}
    </p>
  );
}

export default function BannedPage(): React.ReactElement {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="text-center">
        <h1 className="text-lg font-medium text-primary mb-2">
          Your account has been suspended.
        </h1>
        <Suspense fallback={null}>
          <SuspensionReason />
        </Suspense>
        <p className="text-sm text-secondary">
          If you think this is a mistake, contact us at hello@kpopquiz.org
        </p>
      </div>
    </div>
  );
}
