/**
 * Cores do sistema: a pessoa escolhe a cor dos botões, do menu e do fundo, e aqui sai o resto
 * (cor do texto, dos cartões, das linhas), sempre com contraste de leitura (4,5 para 1) no claro e no escuro.
 * Sem nada de servidor: a prévia da tela de cores usa as mesmas contas.
 */
export type SystemColors = { primary_color: string; menu_color?: string | null; bg_color?: string | null };
export type CssVars = Record<`--${string}`, string>;

export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
/** Cor opcional vinda de formulário: vazio volta para o padrão do sistema. */
export const hexOrNull = (v: unknown) => (isHex(v) ? v.toLowerCase() : null);

type RGB = [number, number, number];
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
const hex = (c: RGB) => `#${c.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, "0")).join("")}`;
const lum = (h: string) => { const [r, g, b] = rgb(h).map(toLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export function contrast(a: string, b: string) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Mistura simples: p de "a" e o resto de "b" (igual ao color-mix do CSS em srgb). */
export const mix = (a: string, b: string, p: number) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v * p + y[i] * (1 - p)) as RGB); };

function toLch(h: string): RGB {
  const [r, g, b] = rgb(h).map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}

/** Muda só a claridade; se o tom não existir nela, tira saturação até existir. */
function atLight(h: string, L: number) {
  const [, c0, H] = toLch(h);
  for (let c = c0; ; c -= 0.004) {
    const C = Math.max(0, c), A = C * Math.cos(H), B = C * Math.sin(H);
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    const out = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s] as RGB;
    if (C === 0 || out.every((v) => v >= -0.001 && v <= 1.001)) return hex(out.map((v) => toGam(clamp(v))) as RGB);
  }
}

/** Branco ou preto, o que der leitura em cima da cor. */
export function textOn(bg: string) {
  if (contrast("#ffffff", bg) >= 4.5) return "#ffffff";
  return contrast("#0b1020", bg) >= 4.5 ? "#0b1020" : "#000000";
}

/** A própria cor, clareada ou escurecida só o necessário para ser lida em todos estes fundos. */
function readable(color: string, backs: string[], lighter: boolean) {
  const ok = (c: string) => backs.every((b) => contrast(c, b) >= 4.5);
  let L = toLch(color)[0], c = color;
  while (!ok(c) && L > 0 && L < 1) { L += lighter ? 0.01 : -0.01; c = atLight(color, clamp(L)); }
  return ok(c) ? c : lighter ? "#ffffff" : "#000000";
}

/** Letra na cor da marca: também precisa ser lida em cima do cartão levemente tingido por ela (.brand-soft, 11%). */
function accent(color: string, backs: string[], lighter: boolean) {
  let c = readable(color, backs, lighter);
  for (let i = 0; i < 6 && contrast(c, mix(c, backs[0], 0.12)) < 4.5; i++) c = readable(c, [...backs, mix(c, backs[0], 0.12)], lighter);
  return c;
}

/** Texto secundário: some um pouco no fundo, mas nunca abaixo da leitura. */
function softer(fg: string, bg: string, p: number) {
  for (let q = p; q < 1; q += 0.02) { const c = mix(fg, bg, q); if (contrast(c, bg) >= 4.6) return c; }
  return fg;
}

/** Cor de fundo clara pede o modo claro; escura pede o modo escuro. */
export const isLightColor = (h: string) => toLch(h)[0] >= 0.6;

const grad = (color: string, fg: string) => (fg === "#ffffff" ? mix(color, "#000000", 0.82) : mix(color, "#ffffff", 0.78));

/** Só a cor dos botões e destaques (cartões que mostram a cor de outro sistema). */
export function brandVars(color: string): CssVars {
  const c = isHex(color) ? color : "#7c3aed", fg = textOn(c);
  return { "--brand": c, "--brand-2": grad(c, fg), "--brand-fg": fg, "--e-marca": accent(c, ["#1c2436", "#0f1628"], true), "--c-marca": accent(c, ["#ffffff", "#eef2f7"], false) };
}

export function colorVars(s: SystemColors): CssVars {
  const v = brandVars(s.primary_color), brand = v["--brand"];
  if (isHex(s.bg_color)) {
    const L = toLch(s.bg_color)[0];
    // Escuro: usa a cor escolhida se ela já for escura; senão, o mesmo tom escurecido. No claro, o contrário.
    const eL = Math.min(L, 0.22), cL = Math.max(L, 0.945), e = (x: number) => atLight(s.bg_color!, x), eCard = e(Math.max(eL + 0.045, 0.17));
    const cFundo = L >= 0.945 ? s.bg_color : e(cL), cSel = e(cL - 0.005);
    Object.assign(v, {
      "--e-fundo": L <= 0.22 ? s.bg_color : e(eL), "--e-card": eCard, "--e-menu": e(Math.max(eL + 0.02, 0.14)), "--e-campo": e(Math.max(eL - 0.02, 0.08)), "--e-sel": e(Math.max(eL + 0.1, 0.24)),
      "--e-hero": e(Math.max(eL + 0.04, 0.16)), "--e-hero-2": e(Math.max(eL - 0.02, 0.06)), "--e-ag": e(Math.max(eL + 0.01, 0.12)), "--e-ag-linha": e(Math.max(eL + 0.1, 0.24)),
      "--c-fundo": cFundo, "--c-sel": cSel, "--c-borda": e(cL - 0.06), "--c-ag-topo": cSel, "--c-ag-linha": e(cL - 0.03),
      "--e-marca": accent(brand, [mix("#ffffff", eCard, 0.065), eCard], true), "--c-marca": accent(brand, ["#ffffff", cFundo, cSel], false),
    });
  }
  if (isHex(s.menu_color)) {
    const m = s.menu_color, fg = textOn(m), white = fg === "#ffffff", dark = lum(m) < 0.02, sel = white ? (dark ? mix("#ffffff", m, 0.1) : mix(m, "#000000", 0.84)) : lum(m) > 0.85 ? mix(m, "#000000", 0.95) : mix(m, "#ffffff", 0.6);
    // Botão da mesma cor do menu sumiria: dentro do menu ele vira o inverso (fundo claro com letra na cor do menu, ou o contrário)
    const hidden = contrast(brand, m) < 1.5, back = hidden ? fg : brand, on = hidden ? m : v["--brand-fg"];
    Object.assign(v, {
      "--m-fundo": m, "--m-t1": fg, "--m-t2": softer(fg, m, 0.88), "--m-t3": softer(fg, m, 0.72), "--m-sel": sel, "--m-borda": mix(fg, m, 0.2),
      "--m-brand": back, "--m-brand-2": hidden ? fg : v["--brand-2"], "--m-brand-fg": on, "--m-marca": readable(brand, [m, sel], white),
    });
  }
  return v;
}
