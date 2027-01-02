/** Código de barras Code 128 (lê números e letras, qualquer leitor de loja). Larguras das barras e espaços de cada símbolo. */
const P = "212222,222122,222221,121223,121322,131222,122213,122312,132212,221213,221312,231212,112232,122132,122231,113222,123122,123221,223211,221132,221231,213212,223112,312131,311222,321122,321221,312212,322112,322211,212123,212321,232121,111323,131123,131321,112313,132113,132311,211313,231113,231311,112133,112331,132131,113123,113321,133121,313121,211331,231131,213113,213311,213131,311123,311321,331121,312113,312311,332111,314111,221411,431111,111224,111422,121124,121421,141122,141221,112214,112412,122114,122411,142112,142211,241211,221114,413111,241112,134111,111242,121142,121241,114212,124112,124211,411212,421112,421211,212141,214121,412121,111143,111341,131141,114113,114311,411113,411311,113141,114131,311141,411131,211412,211214,211232,2331112".split(",");
/** Símbolos com início, conferência e fim. Número de tamanho par vai em pares (barras mais largas e fáceis de ler). */
export function code128(text: string) {
  const pairs = /^(\d\d)+$/.test(text), codes = pairs ? [105, ...text.match(/\d\d/g)!.map(Number)] : [104, ...[...text].map((c) => c.charCodeAt(0) - 32)];
  if (codes.some((c) => c < 0 || c > 105)) return null;
  return [...codes, codes.reduce((n, c, i) => n + c * Math.max(1, i), 0) % 103, 106].map((c) => P[c]);
}
/** Desenho em SVG: retângulos pretos e a largura total em módulos. */
export function barcodeBars(text: string) {
  const s = code128(text); if (!s) return null;
  const bars: [number, number][] = []; let x = 10;
  for (const sym of s) [...sym].forEach((w, i) => { if (i % 2 === 0) bars.push([x, Number(w)]); x += Number(w); });
  return { bars, width: x + 10 };
}
