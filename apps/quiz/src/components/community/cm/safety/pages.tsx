import Link from 'next/link';

import { PublicNoticeForm, NoticeAside } from './public-notice-form';
import { ApplyAside, ApplyCrumb, ModApplicationForm } from './apply-form';
import { NoticePage } from './notice-page';
import { RulesBody } from './rules-view';
import { prefillUrl } from './public-notice-model';

import { UxPage } from '@/components/ux-v1/page';
import { RULES_VERSION } from '@/lib/community/types';
import { loadApplySpaces, loadPublicStaff, loadSpaceRules, loadTransparency } from '@/lib/community/server/transparency';
import { SITE } from '@/lib/site/registry';

// The bodies of the safety pages (S21, S24, S37, S38), shared by the kpop pages, the anime twins and the hub copies (Twins rule 18): a page
// file only gates on `communityOn()`, sets its metadata and renders one of these.

/** /community/rules: the rules, the space rules, the transparency block. Server data fails soft (no data = the plan's sentence). */
export async function RulesPageBody(): Promise<React.ReactElement> {
  const [transparency, spaceRules, staff] = await Promise.all([loadTransparency(new Date()), loadSpaceRules(SITE.id), loadPublicStaff(SITE.id)]);
  return (
    <UxPage width="wide">
      <RulesBody rulesVersion={RULES_VERSION} spaceRules={spaceRules} staff={staff} transparency={transparency} contactEmail={SITE.seo.organization.email} />
    </UxPage>
  );
}

/** /community/report: the public notice form. `?url=` is taken only when it is a link of the three sites. */
export function ReportPageBody({ url }: { url?: string | string[] | undefined }): React.ReactElement {
  return (
    <UxPage width="wide">
      <nav aria-label="Breadcrumb" className="ux-crumb"><Link href="/community">Community</Link><span aria-hidden="true">{'›'}</span><span aria-current="page">Report content</span></nav>
      <h1 className="mt-3 text-[34px] font-semibold leading-tight tracking-tight">Report content to us</h1>
      <p className="mb-8 mt-3 max-w-2xl text-[16px] text-[var(--ux-muted)]">Anyone can send this notice, signed in or not. A person reads every one.</p>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="ux-box"><PublicNoticeForm initialUrl={prefillUrl(url)} /></div>
        <NoticeAside />
      </div>
    </UxPage>
  );
}

/** /community/notices/[id]: the statement of reasons and the appeal. Loaded in the browser (the notice is private to its fan). */
export function NoticePageBody({ id }: { id: number }): React.ReactElement {
  return (
    <UxPage width="wide">
      <NoticePage id={id} />
    </UxPage>
  );
}

/** /community/apply: the moderator application. */
export async function ApplyPageBody({ space }: { space?: string | string[] | undefined }): Promise<React.ReactElement> {
  const spaces = await loadApplySpaces(SITE.id);
  const wanted = Array.isArray(space) ? space[0] : space;
  return (
    <UxPage width="wide">
      <ApplyCrumb />
      <h1 className="mt-3 text-[34px] font-semibold leading-tight tracking-tight">Help run a fan space</h1>
      <p className="mb-8 mt-3 max-w-2xl text-[16px] text-[var(--ux-muted)]">Moderators are volunteer fans. About 2 hours a week, trained first, 30 days of probation.</p>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="ux-box"><ModApplicationForm spaces={spaces} defaultTarget={wanted} /></div>
        <ApplyAside />
      </div>
    </UxPage>
  );
}
