// The blocks of the pages that were too thin (ADSENSE-2): a section, numbered steps, rows that are links and questions.
// Server components. Their styles are styles/sites/anime/filled.css and styles/sites/hub/filled.css (.pr-*).
import { pr } from '@/components/pages/class';
import { IntentLink } from '@/components/ux-v1/intent-link';
import { Icon } from '@/components/ux-v1/icon';

export function Sec({ title, children }: { readonly title: string; readonly children: React.ReactNode }): React.ReactElement {
  return (
    <section className={pr('sec')}>
      <h2 className="ux-h2">{title}</h2>
      {children}
    </section>
  );
}

export interface Step { readonly title: string; readonly body: string }

export function Steps({ items, four = false }: { readonly items: readonly Step[]; readonly four?: boolean }): React.ReactElement {
  return (
    <ol className={`ux-panel ${pr('steps')}${four ? ` ${pr('n4')}` : ''}`}>
      {items.map((s) => <li key={s.title}><b>{s.title}</b>{s.body}</li>)}
    </ol>
  );
}

export interface Row { readonly title: string; readonly body: string; readonly href: string; readonly label: string }

/** A path of this site goes through the router; a full address (another site of the network, a mailbox) is a plain link. */
function RowLink({ href, children }: { readonly href: string; readonly children: React.ReactNode }): React.ReactElement {
  return href.startsWith('/')
    ? <IntentLink href={href} className={pr('row')}>{children}</IntentLink>
    : <a href={href} className={pr('row')}>{children}</a>;
}

export function Rows({ items, two = false }: { readonly items: readonly Row[]; readonly two?: boolean }): React.ReactElement {
  return (
    <ul className={`ux-panel ${pr('rows')}${two ? ` ${pr('two')}` : ''}`}>
      {items.map((r) => (
        <li key={r.title}>
          <RowLink href={r.href}>
            <span className={pr('row-t')}><b>{r.title}</b>{' '}<span>{r.body} <em>{r.label}</em></span></span>
            <Icon name="right" />
          </RowLink>
        </li>
      ))}
    </ul>
  );
}

export interface Question { readonly q: string; readonly a: React.ReactNode }

export function Faq({ items }: { readonly items: readonly Question[] }): React.ReactElement {
  return (
    <div className={pr('faq')}>
      {items.map((f) => (
        <details key={f.q} className="p4-acc">
          <summary>{f.q}<Icon name="chev" /></summary>
          <div className="p4-ab"><p>{f.a}</p></div>
        </details>
      ))}
    </div>
  );
}
