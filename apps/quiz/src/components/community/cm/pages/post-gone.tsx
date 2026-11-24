// COMMUNITY-1, lane C (CMC). The not-found of a community segment (board S09 state 5): "This post is gone". A deleted or removed post, and a removed legacy
// post, answer a real 404 (rule 9.3) and Next draws this file; the robots meta is noindex by the 404 itself.
import Link from 'next/link';

import { UxPage } from '@/components/ux-v1/page';

export function PostGone(): React.ReactElement {
  return (
    <UxPage width="text" className="cm-page">
      <div className="cm-empty" role="status" data-testid="post-gone">
        <b style={{ fontSize: 28 }}>404</b>
        <h1 className="cm-h2">This post is gone</h1>
        <p>Its author deleted it, or it was removed under the community rules. Nothing else from the space was touched.</p>
        <Link className="ux-btn ux-btn-ghost" href="/community">Back to Community</Link>
      </div>
    </UxPage>
  );
}
