/** Course text carries one tag, <b>. It is rendered as an element; everything else stays text, which React escapes. */
export function BoldText({ text }: { text: string }): React.ReactElement {
  return <>{text.split(/<b>(.*?)<\/b>/).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</>;
}
