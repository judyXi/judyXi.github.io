/** 每一小句自成一塊，盡量在標點後面換行，不會把「台北」拆成兩行 */
export const phrases = (text: string) => text.match(/[^，。、？！…：]+[，。、？！…：]*|[，。、？！…：]+/g) ?? [text];

export function Say({ text }: { text: string }) {
  return phrases(text).map((p, i) => (
    <span key={i} className="dt-ph">
      {p}
    </span>
  ));
}
