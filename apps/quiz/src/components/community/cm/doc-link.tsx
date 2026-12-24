import Link from 'next/link';

import { linkPlan } from '@/lib/community/doc-load';

import type { ComponentProps } from 'react';

// CM-ADS: next/link for every href but a community one; a community href is a plain anchor, so the browser does a real document load and the
// ad script of the page left behind goes with it (lib/community/doc-load.ts). With the public community flag off this is next/link, as today.
// A plain <a href> and a next/link render the same attributes, so a page's HTML is the same either way (a base path is added by hand here).

type Props = ComponentProps<typeof Link>;
// The props only next/link understands; none of them reaches the anchor.
type LinkOnly = { shallow?: boolean; passHref?: boolean; legacyBehavior?: boolean; locale?: string | false };

export function CmLink(props: Props): React.ReactElement {
  const plan = linkPlan(props.href);
  if (plan.kind === 'link') return <Link {...props} />;
  const rest: Record<string, unknown> = { ...(props as Props & LinkOnly) };
  for (const k of ['href', 'children', 'prefetch', 'replace', 'scroll', 'shallow', 'passHref', 'legacyBehavior', 'locale']) delete rest[k];
  return <a {...rest} href={plan.href}>{props.children}</a>;
}
