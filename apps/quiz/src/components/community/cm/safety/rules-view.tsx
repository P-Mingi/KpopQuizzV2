import { ANIME_NAME, HUB_DOMAIN, KPOP_DOMAIN } from '@/lib/community/site-names';
import Link from 'next/link';

import { COMMUNITY_RULES, HOW_WE_ENFORCE } from '@/lib/community/rules-text';
import { COURT_LINE } from '@/lib/community/server/notices';
import { NO_MONTH_YET } from '@/lib/community/transparency';

import { APPEAL_STEPS, LADDER, RULE_EXAMPLES, RULES_SECTIONS, RULES_UPDATED } from './rule-examples';
import { RuleItem } from './rule-item';
import { formatDay } from './time';

import type { SiteTransparency } from '@/lib/community/transparency';

export interface SpaceRulesBlock { label: string; rules: Array<{ code: string; text: string }> }
export interface PublicStaff { handle: string; flair: string; where: string }

export interface RulesBodyProps {
  rulesVersion: number;
  spaceRules: readonly SpaceRulesBlock[];
  /** Active staff only; empty hides the list (the paragraph stays). */
  staff: readonly PublicStaff[];
  transparency: readonly SiteTransparency[];
  contactEmail: string | null;
}

/** The answer block of the page (rule 3.1): 40 to 60 words, the answer first. */
export const RULES_INTRO = `The community rules are ten short rules that apply in every space on ${KPOP_DOMAIN}, ${ANIME_NAME} and ${HUB_DOMAIN}. They keep chat and posts friendly and safe for every fan. Each rule has a code, such as R2, that we quote in notices. When we act, you get a notice and one appeal within six months.`;
export const SPACE_RULES_INTRO = "Each space can add up to 3 rules of its own (S1 to S3), approved by the owner. They show on the space's About tab.";
export const NOTICE_PAGE_LINE = 'When we act, you get a notice page: what we did, why, the facts, how we decided, and your options.';
export const MODERATORS_TEXT = 'Volunteer fans, 18 or older, trained, with two-step sign-in. They act only under these rules, never in their own dispute, and never reveal who reported. Mingi, the owner, reads their actions every week and decides the hardest cases.';
export const TRANSPARENCY_INTRO = 'Real numbers per site, from our daily stats. Complete months only.';

/** "A first minor slip ... space ban." then "Serious harm ... 6 months." */
export function enforceParagraphs(): [string, string] {
  const at = HOW_WE_ENFORCE.indexOf('. ') + 1;
  return [HOW_WE_ENFORCE.slice(0, at), HOW_WE_ENFORCE.slice(at).trim()];
}

function H2({ id, children }: { id: string; children: React.ReactNode }): React.ReactElement {
  return <h2 id={id} className="mb-3 mt-10 scroll-mt-24 text-[22px] font-semibold tracking-tight">{children}</h2>;
}

/** One transparency block: the last complete month, or the plan's sentence. */
export function TransparencySite({ block }: { block: SiteTransparency }): React.ReactElement {
  return (
    <section className="ux-panel" aria-labelledby={`tr-${block.site}`} data-site={block.site}>
      <h3 id={`tr-${block.site}`} className="ux-panel-h">{block.label}</h3>
      {block.latest ? (
        <>
          <p className="mt-2 text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">{block.latest.monthLabel}</p>
          <p className="mt-1 text-[15px]">{block.latest.sentence}</p>
          {block.earlier.length ? (
            <details className="mt-3">
              <summary className="min-h-[44px] cursor-pointer text-[14px] font-semibold leading-[44px]">Earlier months</summary>
              {block.earlier.map((m) => (
                <div key={m.month} className="mt-2">
                  <p className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">{m.monthLabel}</p>
                  <p className="text-[15px]">{m.sentence}</p>
                </div>
              ))}
            </details>
          ) : null}
        </>
      ) : (
        <p className="mt-2 text-[15px] text-[var(--ux-muted)]">{NO_MONTH_YET}</p>
      )}
    </section>
  );
}

/** The body of /community/rules (S38). Server rendered: every rule, every number and every link is in the HTML. */
export function RulesBody({ rulesVersion, spaceRules, staff, transparency, contactEmail }: RulesBodyProps): React.ReactElement {
  const [p1, p2] = enforceParagraphs();
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="On this page" className="lg:sticky lg:top-24">
        <p className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">On this page</p>
        <ol className="grid gap-1 text-[15px]">
          {RULES_SECTIONS.map((s) => <li key={s.id}><a href={`#${s.id}`} className="inline-flex min-h-[44px] items-center underline-offset-2 hover:underline lg:min-h-[32px]">{s.label}</a></li>)}
        </ol>
        <p className="mt-4 text-[13px] text-[var(--ux-muted)]">{`Rules version ${rulesVersion} · updated `}<time dateTime={RULES_UPDATED}>{formatDay(`${RULES_UPDATED}T12:00:00Z`, 'UTC')}</time></p>
      </nav>

      <div className="min-w-0">
        <nav aria-label="Breadcrumb" className="ux-crumb"><Link href="/community">Community</Link><span aria-hidden="true">{'›'}</span><span aria-current="page">Rules</span></nav>
        <h1 className="mt-3 text-[34px] font-semibold leading-tight tracking-tight">Community rules</h1>
        <p className="mt-3 text-[16px] text-[var(--ux-muted)]">{RULES_INTRO}</p>

        <H2 id="rules">The 10 rules</H2>
        <div className="rounded-2xl border border-[var(--ux-line)] px-5">
          {COMMUNITY_RULES.map((r) => {
            const ex = RULE_EXAMPLES[r.code] ?? { ok: '', no: '' };
            return <RuleItem key={r.code} code={r.code} title={r.title} body={r.body} ok={ex.ok} no={ex.no} defaultOpen={r.code === 'R2'} />;
          })}
        </div>

        <H2 id="space-rules">Space rules</H2>
        <p className="text-[15px]">{SPACE_RULES_INTRO}</p>
        {spaceRules.length ? (
          <ul className="mt-3 grid gap-1 text-[15px]">
            {spaceRules.flatMap((s) => s.rules.map((r) => <li key={`${s.label}-${r.code}`}><b>{s.label}</b>{` · ${r.code} ${r.text}`}</li>))}
          </ul>
        ) : null}

        <H2 id="enforce">How we enforce</H2>
        <ol className="mb-3 grid gap-2 sm:grid-cols-2" aria-label="The ladder">
          {LADDER.map((l, i) => (
            <li key={l.t} className="rounded-xl bg-[var(--ux-surface)] p-3 text-[15px]"><b>{`${i + 1}. ${l.t}`}</b><span className="block text-[13px] text-[var(--ux-muted)]">{l.s}</span></li>
          ))}
        </ol>
        <p className="text-[15px]">{p1}</p>
        <p className="mt-2 text-[15px]">{p2}</p>
        <p className="mt-2 text-[15px]">{NOTICE_PAGE_LINE}</p>

        <H2 id="appeals">Appeals</H2>
        <ol className="grid gap-2 text-[15px]">{APPEAL_STEPS.map((t, i) => <li key={t}>{`${i + 1}. ${t}`}</li>)}</ol>
        <p className="mt-3 text-[15px]">{COURT_LINE}</p>
        <p className="mt-4 text-[15px] font-semibold">Something illegal, or no account?</p>
        <p className="mt-1"><Link href="/community/report" className="ux-btn ux-btn-ghost">Report content to us</Link></p>

        <H2 id="moderators">Who moderates</H2>
        <p className="text-[15px]">{MODERATORS_TEXT}</p>
        {staff.length ? (
          <>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {staff.map((m) => (
                <li key={m.handle} className="flex items-center gap-3 rounded-xl border border-[var(--ux-line)] p-3 text-[15px]">
                  <span aria-hidden="true" className="inline-grid h-9 w-9 place-items-center rounded-full bg-[var(--ux-pink-soft)] font-semibold text-[var(--ux-pink-ink)]">{m.handle.charAt(0).toUpperCase()}</span>
                  <span><b>{`@${m.handle}`}</b>{` · ${m.flair}`}<span className="block text-[13px] text-[var(--ux-muted)]">{m.where}</span></span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[13px] text-[var(--ux-muted)]">Only active staff are listed.</p>
          </>
        ) : null}
        <p className="mt-3"><Link href="/community/apply" className="ux-btn ux-btn-ghost">Apply to moderate</Link></p>

        <H2 id="transparency">Transparency</H2>
        <p className="mb-3 text-[15px]">{TRANSPARENCY_INTRO}</p>
        <div className="grid gap-3">{transparency.map((b) => <TransparencySite key={b.site} block={b} />)}</div>

        <H2 id="contact">Contact</H2>
        <p className="text-[15px]">
          {'About a decision: use Appeal on your notice. Anything else: '}
          {contactEmail ? <a href={`mailto:${contactEmail}`} className="underline">{contactEmail}</a> : <Link href="/contact" className="underline">contact us</Link>}
        </p>
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
          <li><Link href="/community/report" className="inline-flex min-h-[44px] items-center underline">Report content to us</Link></li>
          <li><Link href="/community" className="inline-flex min-h-[44px] items-center underline">Community</Link></li>
          <li><Link href="/community/requests" className="inline-flex min-h-[44px] items-center underline">Ask for a fan space</Link></li>
          <li><Link href="/privacy" className="inline-flex min-h-[44px] items-center underline">Privacy</Link></li>
          <li><Link href="/terms" className="inline-flex min-h-[44px] items-center underline">Terms</Link></li>
        </ul>
      </div>
    </div>
  );
}
