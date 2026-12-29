import "server-only";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import type { ReportData } from "@/lib/nutricao-dados";
import { dailyRefs, goalLabel, LABEL_EXTRAS, MICROS, n0, n1 } from "@/lib/nutricao";
import { MEASURES, moveLabel } from "@/lib/nutricao-rotina";
import { facts, microList, notes, rows } from "@/lib/nutricao-relatorio";
import { addDays, br, brShort } from "@/lib/estudio";
import { todayBR } from "@/lib/format";

const INK = rgb(0.09, 0.13, 0.2), SOFT = rgb(0.39, 0.45, 0.55), LINE = rgb(0.87, 0.9, 0.93), W = 595, H = 842, M = 44;
/** A fonte padrão do PDF não tem emoji nem alfabetos fora do latino: o que não existe sai como "?". */
const clean = (f: PDFFont, s: string) => { const ok = new Set(f.getCharacterSet()); return [...s.normalize("NFC").replace(/[−–—]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ")].map((c) => (ok.has(c.codePointAt(0)!) ? c : "?")).join(""); };
const hex = (c: string | null | undefined) => { const m = /^#?([0-9a-f]{6})$/i.exec(c ?? ""); if (!m) return rgb(0.08, 0.5, 0.24); const n = parseInt(m[1], 16); return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

export async function reportPdf(d: ReportData, business: string, color?: string | null): Promise<Uint8Array> {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), brand = hex(color), a = facts(d.now, d.days, d.me), b = facts(d.prev, d.days, d.me);
  doc.setTitle(`Relatório alimentar de ${d.name}`); doc.setAuthor(business); doc.setLanguage("pt-BR");
  let page: PDFPage = doc.addPage([W, H]), y = H - M;
  const need = (h: number) => { if (y - h < M + 20) { page = doc.addPage([W, H]); y = H - M; } };
  const fit = (s: string, f: PDFFont, size: number, max: number) => { let t = clean(f, s); if (f.widthOfTextAtSize(t, size) <= max) return t; while (t && f.widthOfTextAtSize(`${t}...`, size) > max) t = t.slice(0, -1); return `${t}...`; };
  const text = (s: string, x: number, size = 10, f = font, c = INK, max = W - M - x) => page.drawText(fit(s, f, size, max), { x, y, size, font: f, color: c });
  const right = (s: string, x: number, size = 10, f = font, c = INK) => { const t = clean(f, s); page.drawText(t, { x: x - f.widthOfTextAtSize(t, size), y, size, font: f, color: c }); };
  const para = (s: string, size = 10, c = INK) => { let line = ""; for (const w of `${clean(font, s)} \n`.split(" ")) { if (w === "\n" || font.widthOfTextAtSize(`${line} ${w}`, size) > W - 2 * M) { need(size + 5); page.drawText(line, { x: M, y, size, font, color: c }); y -= size + 5; line = w; } else line = line ? `${line} ${w}` : w; } };
  const title = (s: string, space = 60) => { need(space); y -= 12; text(s, M, 13, bold); y -= 8; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: LINE }); y -= 16; };
  const table = (head: string[], xs: number[], list: string[][]) => {
    const draw = (r: string[], f: PDFFont, c: typeof INK) => r.forEach((v, i) => (i ? right(v, xs[i], 9.500, f, c) : text(v, xs[0], 9.500, f, c, 180)));
    need(34); draw(head, bold, SOFT); y -= 15;
    for (const r of list) { need(16); draw(r, font, INK); y -= 5; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.500, color: LINE }); y -= 11; }
  };
  page.drawRectangle({ x: 0, y: H - 8, width: W, height: 8, color: brand });
  y -= 10; text(business, M, 10, bold, brand); right(`Gerado em ${br(todayBR())}`, W - M, 9, font, SOFT); y -= 26;
  text("Relatório de alimentação e rotina", M, 19, bold); y -= 18; text(`${d.name} · ${br(d.from)} a ${br(d.to)} (${d.days} dias)`, M, 11, font, SOFT); y -= 15;
  if (d.me) { text(`Objetivo: ${goalLabel(d.me.goal)}${d.me.height_cm ? ` · Altura: ${n1(Number(d.me.height_cm))} cm` : ""}${d.weights.length ? ` · Peso: ${n1(Number(d.weights[d.weights.length - 1].kg))} kg` : ""}`, M, 10, font, SOFT); y -= 10; }
  title("Resumo"); for (const n of notes(a, b, d.me, d.weights)) { need(15); text(`- ${n}`, M); y -= 15; }
  title("Médias e metas", 120); table(["", "Neste período", "Período anterior", "Diferença", "Meta"], [M, 275, 375, 450, W - M], rows(a, b, d.me).map((r) => [r.label, r.now, r.prev, r.diff, r.goal || "-"]));
  // Calorias por dia
  title("Calorias por dia", 170);
  const list = Array.from({ length: d.days }, (_, i) => addDays(d.from, i)), by = new Map(d.now.totals.map((t) => [t.day, Number(t.kcal)])), max = Math.max(d.me?.kcal ?? 0, ...by.values(), 1) * 1.1, ch = 110, base = y - ch, step = (W - 2 * M) / d.days;
  list.forEach((day, i) => { const v = by.get(day); if (v) page.drawRectangle({ x: M + i * step + step * 0.15, y: base, width: step * 0.7, height: (v / max) * ch, color: brand }); });
  page.drawLine({ start: { x: M, y: base }, end: { x: W - M, y: base }, thickness: 1, color: LINE });
  if (d.me?.kcal) page.drawLine({ start: { x: M, y: base + (d.me.kcal / max) * ch }, end: { x: W - M, y: base + (d.me.kcal / max) * ch }, thickness: 1, color: INK, dashArray: [4, 3] });
  y = base - 13; text(brShort(d.from), M, 8.500, font, SOFT); right(brShort(d.to), W - M, 8.500, font, SOFT); if (d.me?.kcal) { const s = `Linha tracejada: meta de ${n0(d.me.kcal)} kcal`; page.drawText(clean(font, s), { x: W / 2 - font.widthOfTextAtSize(clean(font, s), 8.500) / 2, y, size: 8.500, font, color: SOFT }); } y -= 14;
  if (d.weights.length) { title("Peso"); const w = d.weights.length > 12 ? d.weights.filter((_, i) => i === 0 || i === d.weights.length - 1 || i % Math.ceil(d.weights.length / 10) === 0) : d.weights; para(w.map((x) => `${brShort(x.day)}: ${n1(Number(x.kg))} kg`).join("   ")); }
  if (d.measures.length) { const f = d.measures[0], l = d.measures[d.measures.length - 1], u = MEASURES.filter(([k]) => d.measures.some((m) => m[k] !== null)); title("Medidas do corpo", 80); const one = f.day === l.day; table(["", ...(one ? [] : [br(f.day)]), br(l.day)], one ? [M, W - M] : [M, 330, W - M], u.map(([k, n, un]) => [`${n} (${un})`, ...(one ? [l] : [f, l]).map((m) => (m[k] === null ? "-" : n1(Number(m[k]))))])); }
  if (a.moves) { title("Atividades"); const sum = new Map<string, [number, number, number]>(); for (const m of d.now.moves) { const s = sum.get(m.kind) ?? [0, 0, 0]; sum.set(m.kind, [s[0] + 1, s[1] + m.minutes, s[2] + (m.kcal ?? 0)]); } table(["", "Vezes", "Minutos", "Gasto estimado"], [M, 300, 400, W - M], [...sum].map(([k, s]) => [moveLabel(k), String(s[0]), n0(s[1]), s[2] ? `${n0(s[2])} kcal` : "-"])); }
  if (d.now.totals.length) {
    const { total, missing } = microList(d.now.totals), n = d.now.totals.length, { ref } = dailyRefs({ sex: d.me?.sex, birthday: d.me?.birthday ?? d.birthday }, todayBR());
    title("Vitaminas e minerais, média por dia anotado", 120);
    const line = (k: keyof typeof total, l: string, u: string, r?: number) => { const v = total[k]; return [l, v === undefined ? "sem dado" : `${n1(v / n)} ${u}`, r ? `${n1(r)} ${u}` : "-", v === undefined || !r ? "-" : `${n0((v / n / r) * 100)}%`, missing[k] && v !== undefined ? `em ${n - missing[k]!} dias` : ""]; };
    table(["", "Média", "Referência", "Alcançado", ""], [M, 285, 375, 450, W - M], [...LABEL_EXTRAS.map(([k, l, u]) => line(k, l, u)), ...MICROS.map(([k, l, u]) => line(k, l, u, ref[k]))]);
    para("Sem dado quer dizer que a tabela não informa esse nutriente para os alimentos anotados, o que é diferente de zero.", 8.500, SOFT);
  }
  y -= 8; para("Este relatório resume o que a própria pessoa anotou. Os valores são estimativas pelas tabelas TACO (NEPA/UNICAMP) e USDA e pelos rótulos cadastrados. Não é diagnóstico nem prescrição.", 8.500, SOFT);
  doc.getPages().forEach((p, i, all) => { const s = `${i + 1} de ${all.length}`; p.drawText(s, { x: W - M - font.widthOfTextAtSize(s, 8.500), y: 24, size: 8.500, font, color: SOFT }); });
  return doc.save();
}
export const pdfResponse = (bytes: Uint8Array, days: number) => new Response(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="relatorio-${days}-dias.pdf"`, "Cache-Control": "private, no-store" } });
