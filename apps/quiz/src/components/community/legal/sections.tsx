// CM-1b MOD4 and MOD5: the community sections of the terms pages, shared by the three sites. Used only when communityOn() is true.
// A heading is one text node ("11. The community"), so the page markup carries no comment marker between the number and the title.
import { Fragment } from 'react';

import type { LegalSection } from '@/lib/community/legal/names';

export function CommunityLegalSections({ sections, first, h2, p }: {
  sections: readonly LegalSection[];
  /** The number of the first section, or null for unnumbered headings. */
  first: number | null;
  h2: string;
  p: string;
}): React.ReactElement {
  return (
    <>
      {sections.map((s, i) => (
        <Fragment key={s.heading}>
          <h2 className={h2}>{first === null ? s.heading : `${first + i}. ${s.heading}`}</h2>
          {s.paragraphs.map((text, j) => <p key={j} className={j === 0 ? p : `${p} mt-3`}>{text}</p>)}
        </Fragment>
      ))}
    </>
  );
}
