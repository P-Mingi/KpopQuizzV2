'use client';

// COMMUNITY-1, lane C (CMC). The not-found of a community segment. A deleted or removed post, and a removed legacy post, answer a real 404 (rule 9.3) and
// Next draws this file: on a post address (/community/{space}/p/{id}-{slug}) it is the S09 state 5 page, "This post is gone", with a link back to the space.
// Any other unknown address under /community gets the plain 404 (fidelity review 14). The robots meta is noindex by the 404 itself.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext } from 'react';

import { UxPage } from '@/components/ux-v1/page';

// The space label ("STAY space") comes from the segment layout (gone-layout.tsx): a not-found file receives no params, a layout does.
const GoneLabel = createContext<string | null>(null);
export function GoneProvider({ label, children }: { label: string | null; children: React.ReactNode }): React.ReactElement {
  return <GoneLabel.Provider value={label}>{children}</GoneLabel.Provider>;
}

export function PostGone(): React.ReactElement {
  const label = useContext(GoneLabel);
  const path = usePathname() ?? '';
  const post = /^\/community\/([^/]+)\/p\/\d+/.exec(path);
  if (!post) {
    return (
      <UxPage width="text" className="cm-page">
        <div className="cm-empty" role="status" data-testid="community-404">
          <b style={{ fontSize: 28 }}>404</b>
          <h1 className="cm-h2">Page not found</h1>
          <p>This address is not part of the community.</p>
          <Link className="ux-btn ux-btn-ghost" href="/community">Back to Community</Link>
        </div>
      </UxPage>
    );
  }
  return (
    <UxPage width="text" className="cm-page">
      <div className="cm-empty" role="status" data-testid="post-gone">
        <b style={{ fontSize: 28 }}>404</b>
        <h1 className="cm-h2">This post is gone</h1>
        <p>Its author deleted it, or it was removed under the community rules. Nothing else from {label ?? 'the space'} was touched.</p>
        <Link className="ux-btn ux-btn-ghost" href={`/community/${post[1]}`}>Back to {label ?? 'the space'}</Link>
      </div>
    </UxPage>
  );
}
