/** 只在標點後面換行，不把詞拆成兩半。沒有標點又太長的，用 | 指定可以斷的地方 */
export default function Phrases({ children }: { children: string }) {
  return children.split("|").flatMap((s) => s.match(/[^，。？！]+[，。？！]*/g) ?? []).map((s, i) => <span key={i} className="rpc-ph">{s}</span>);
}
