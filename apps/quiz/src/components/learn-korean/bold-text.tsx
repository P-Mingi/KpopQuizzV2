import { KoreanText } from './korean-text';

/** Course text carries one tag, <b>. It is rendered as an element, each Korean run marked lang="ko"; everything else stays text. */
export function BoldText({ text }: { text: string }): React.ReactElement {
  return <>{text.split(/<b>(.*?)<\/b>/).map((part, i) => (i % 2 ? <b key={i}><KoreanText text={part} /></b> : <KoreanText key={i} text={part} />))}</>;
}
