/** 換行只斷在標點後面，不把一個詞拆成兩半 */
export function Phrases({ text }: { text: string }) {
  const parts = text.match(/[^，。！？、]+[，。！？、」]*/g) ?? [text];
  return (
    <>
      {parts.map((p, i) => (
        <span key={i} className="cc-ph">
          {p}
        </span>
      ))}
    </>
  );
}
