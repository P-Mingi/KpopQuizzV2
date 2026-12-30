/** English text that quotes Korean: each Korean run is marked lang="ko", so a screen reader reads it as Korean. */
export function KoreanText({ text }: { text: string }): React.ReactElement {
  return <>{text.split(/([\u3131-\u318e\uac00-\ud7a3]+)/).map((part, i) => (i % 2 ? <span key={i} lang="ko">{part}</span> : part))}</>;
}
