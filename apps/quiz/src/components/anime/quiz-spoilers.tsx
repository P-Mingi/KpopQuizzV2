import { Icon } from '@/components/ux-v1/icon';

import type { AnswerRow } from '@/lib/quiz/answers';
import type { P4ReviewQuestion } from '@/components/quiz/ux-v1/quiz-page';

// The questions above arc 0 on an anime quiz page (A5: "never visible without a click"). They are in the server HTML,
// the same for every reader, inside a closed <details> that data-nosnippet keeps out of search snippets. The JSON-LD
// does not carry them. Opening needs no JavaScript and nothing here ever opens a block by itself.

function Block({ summary, children }: { summary: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div data-nosnippet="">
      <details className="p4-acc p4-review anime-o3-spoil">
        <summary>{summary}<Icon name="chev" /></summary>
        <div className="p4-ab">{children}</div>
      </details>
    </div>
  );
}

/** The tagged questions with their options, numbered after the `from` questions shown above. */
export function SpoilerQuestions({ summary, questions, from }: { summary: string; questions: readonly P4ReviewQuestion[]; from: number }): React.ReactElement {
  return (
    <Block summary={summary}>
      <ol>
        {questions.map((r, i) => {
          const opts = r.options && r.options.length > 0 ? r.options : typeof r.correct === 'boolean' ? ['True', 'False'] : [];
          return (
            <li key={i}>
              <p><b>{from + i + 1}.</b> {r.question}</p>
              {r.clues && r.clues.length > 0 ? <ul>{r.clues.map((c, j) => <li key={j}>{c}</li>)}</ul> : null}
              {opts.length > 0 ? (
                <ul>{opts.map((o, j) => <li key={j}>{typeof o === 'string' ? o : (o as { label?: string })?.label ?? ''}</li>)}</ul>
              ) : null}
              {r.fun_fact ? <p className="p4-fun"><b>Fun fact:</b> {r.fun_fact}</p> : null}
            </li>
          );
        })}
      </ol>
    </Block>
  );
}

/** The answers of the tagged questions, numbered after the `from` questions shown above. */
export function SpoilerAnswers({ summary, rows, from }: { summary: string; rows: readonly AnswerRow[]; from: number }): React.ReactElement {
  return (
    <Block summary={summary}>
      <ol>
        {rows.map((a) => (
          <li key={a.qIndex}>
            <p><b>{from + a.n}.</b> {a.question}</p>
            <p><b>Answer:</b> {a.answer}</p>
            {a.explanation?.kind === 'verified' ? (
              <p className="p4-fun">{a.explanation.text} <a href={a.explanation.sourceUrl} rel="nofollow noopener" target="_blank">Source</a></p>
            ) : a.explanation?.kind === 'fun_fact' ? (
              <p className="p4-fun"><b>Fun fact:</b> {a.explanation.text}</p>
            ) : null}
          </li>
        ))}
      </ol>
    </Block>
  );
}
