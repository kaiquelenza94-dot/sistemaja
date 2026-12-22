/** Pix "copia e cola" (BR Code estático do Banco Central), gerado sem depender de banco ou API. */
const field = (id: string, v: string) => `${id}${String(v.length).padStart(2, "0")}${v}`;
const plain = (s: string, max: number) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function crc16(s: string) {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let b = 0; b < 8; b++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; }
  return c.toString(16).toUpperCase().padStart(4, "0");
}

/** Telefone vai com +55, CPF e CNPJ só com números; e-mail e chave aleatória ficam como estão. */
export function normalizePixKey(key: string) {
  const k = key.trim(), d = k.replace(/\D/g, "");
  if (k.includes("@")) return k.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(k)) return k.toLowerCase();
  if (k.startsWith("+")) return `+${d}`;
  if (/^\(?\d{2}\)?\s?9\d{4}-?\d{4}$/.test(k) && (k.includes("(") || k.includes(" ") || !validCpf(d))) return `+55${d}`;
  return d.length === 11 || d.length === 14 ? d : k;
}
function validCpf(d: string) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const dig = (n: number) => { const s = [...d.slice(0, n)].reduce((t, x, i) => t + Number(x) * (n + 1 - i), 0); return ((s * 10) % 11) % 10; };
  return dig(9) === Number(d[9]) && dig(10) === Number(d[10]);
}

export function pixCode(o: { key: string; name: string; city: string; cents?: number; txid?: string }) {
  const body = field("00", "01") + field("26", field("00", "br.gov.bcb.pix") + field("01", normalizePixKey(o.key))) + field("52", "0000") + field("53", "986")
    + (o.cents ? field("54", (o.cents / 100).toFixed(2)) : "") + field("58", "BR") + field("59", plain(o.name, 25) || "LOJA") + field("60", plain(o.city, 15) || "BRASIL")
    + field("62", field("05", (o.txid ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***")) + "6304";
  return body + crc16(body);
}
