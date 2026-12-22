// 把幾張 A4 圖包成一份 PDF，一張一頁。手機不能直接列印時，存 PDF 去超商印。
// 只寫必要的東西：沒有作者、時間、標題。
const PT_W = 595.28;
const PT_H = 841.89;

export type Page = { jpeg: Uint8Array; w: number; h: number };

export function makePdf(pages: readonly Page[]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const at: number[] = [];
  let size = 0;
  const put = (x: string | Uint8Array) => {
    const b = typeof x === "string" ? enc.encode(x) : x;
    parts.push(b);
    size += b.length;
  };
  const object = (n: number, head: string, stream?: Uint8Array) => {
    at[n] = size;
    put(`${n} 0 obj\n${head}\n`);
    if (stream) {
      put("stream\n");
      put(stream);
      put("\nendstream\n");
    }
    put("endobj\n");
  };
  put("%PDF-1.4\n");
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const first = 3;
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first + i * 3} 0 R`).join(" ")}] >>`);
  pages.forEach((p, i) => {
    const n = first + i * 3;
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PT_W} ${PT_H}] /Resources << /XObject << /A ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    const draw = enc.encode(`q ${PT_W} 0 0 ${PT_H} 0 0 cm /A Do Q`);
    object(n + 1, `<< /Length ${draw.length} >>`, draw);
    object(n + 2, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
  });
  const xref = size;
  const count = first + pages.length * 3;
  put(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) put(`${String(at[n]).padStart(10, "0")} 00000 n \n`);
  put(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let o = 0;
  for (const b of parts) {
    out.set(b, o);
    o += b.length;
  }
  return out;
}
