import { nicheKey } from "@/lib/estetica";

/** Gera uma logo simples em SVG (monograma) sem depender de serviços externos. */
export function monogramSvg(name: string, color: string, style = 0) {
  const words = name.trim().split(/\s+/).filter((w) => !/^(da|de|do|das|dos|e)$/i.test(w));
  const initials = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || "S").slice(0, 2)).toUpperCase();
  const safe = initials.replace(/[^A-Z0-9À-Ú]/g, "S");
  const c = /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#7c3aed";
  const shapes = [
    `<rect x="4" y="4" width="112" height="112" rx="28" fill="${c}"/>`,
    `<circle cx="60" cy="60" r="56" fill="${c}"/>`,
    `<path d="M60 4 L112 32 L112 88 L60 116 L8 88 L8 32 Z" fill="${c}"/>`,
    `<rect x="4" y="4" width="112" height="112" rx="56" fill="none" stroke="${c}" stroke-width="8"/>`,
  ];
  const textColor = style % 4 === 3 ? c : "#ffffff";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${shapes[style % 4]}<text x="60" y="61" dominant-baseline="central" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${safe.length > 1 ? 44 : 56}" fill="${textColor}">${safe}</text></svg>`;
}

/** Remove qualquer coisa perigosa de um SVG gerado (scripts, eventos, links externos). */
export function sanitizeSvg(svg: string): string | null {
  const s = svg.trim();
  if (!s.startsWith("<svg") || !s.endsWith("</svg>") || s.length > 20000) return null;
  if (/<script|on\w+\s*=|javascript:|<foreignObject|xlink:href\s*=\s*["']?(?!#)|href\s*=\s*["']?(?!#)|<image|<iframe|<!ENTITY|<!DOCTYPE/i.test(s)) return null;
  return s;
}

export function svgDataUrl(svg: string) {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

// ---------------------------------------------------------------------------
// Logos profissionais prontas: símbolo do nicho + moldura + paleta curada.
// ---------------------------------------------------------------------------

type Glyph = { body: string; fill?: boolean };

/** Símbolos desenhados numa grade de 48x48 (traço arredondado). */
const GLYPHS: Record<string, Glyph[]> = {
  barbearia: [
    { body: '<circle cx="14" cy="36" r="5.5"/><circle cx="34" cy="36" r="5.5"/><path d="M17.5 32L35 7M30.5 32L13 7"/>' },
    { body: '<rect x="16" y="5" width="16" height="38" rx="8"/><path d="M16 15l16-6M16 25l16-6M16 35l16-6"/>' },
  ],
  // Um desenho por opção: salão, estética e unhas dividem o mesmo sistema.
  salao: [
    { body: '<path d="M24 5c1.6 11 4.4 14 15 15.5-10.6 1.5-13.4 4.5-15 15.5-1.6-11-4.4-14-15-15.5C19.600 19 22.400 16 24 5z"/><path d="M38 33l1.200 3.800L43 38l-3.800 1.200L38 43l-1.200-3.800L33 38l3.800-1.200z"/>', fill: true },
    { body: '<path d="M24 42C11 36 8 22 12 9c9 2 15 9 12 33z"/><path d="M24 42c13-6 16-20 12-33-9 2-15 9-12 33z"/>' },
    { body: '<rect x="14" y="22" width="20" height="21" rx="5"/><rect x="19.500" y="6" width="9" height="16" rx="2.500"/><path d="M14 30h20"/>' },
    { body: '<circle cx="24" cy="19" r="13"/><path d="M24 32v11M18 43h12"/><path d="M17 15a8 8 0 0 1 6-5"/>' },
    { body: '<path d="M24 5C16 17 11 24 11 31a13 13 0 0 0 26 0c0-7-5-14-13-26z"/><path d="M18 32a6 6 0 0 0 6 6"/>' },
    { body: '<path d="M10 17l6-9h16l6 9-14 24z"/><path d="M10 17h28M18 17l6 24 6-24M16 8l8 9 8-9"/>' },
  ],
  petshop: [
    { body: '<ellipse cx="24" cy="32" rx="10" ry="8"/><circle cx="9.500" cy="22" r="4.200"/><circle cx="18.500" cy="12" r="4.200"/><circle cx="29.500" cy="12" r="4.200"/><circle cx="38.500" cy="22" r="4.200"/>', fill: true },
    { body: '<path d="M24 41S7 31 7 19a8.500 8.500 0 0 1 17-2 8.500 8.500 0 0 1 17 2c0 12-17 22-17 22z"/>' },
  ],
  personal: [
    { body: '<path d="M6 18v12M12 13v22M36 13v22M42 18v12M12 24h24"/>' },
    { body: '<path d="M27 4L10 27h13l-2 17 17-24H25z"/>', fill: true },
  ],
  musculacao: [
    { body: '<path d="M4 24h40M10 14v20M16 10v28M32 10v28M38 14v20"/>' },
    { body: '<path d="M16 20a8 8 0 1 1 16 0"/><path d="M14 20h20l5 9a14 14 0 1 1-30 0z"/>' },
    { body: '<path d="M7 38l11-12 8 7 15-20M31 13h10v10"/>' },
  ],
  restaurante: [
    { body: '<path d="M14 5v12a5 5 0 0 0 10 0V5M19 5v38M35 43V27M35 27c-5 0-6-5-6-10 0-7 3-12 6-12z"/>' },
    { body: '<path d="M6 13c11-7 25-7 36 0L24 43z"/><path d="M9.500 18.500c9-5 20-5 29 0"/><circle cx="20" cy="24" r="2.400"/><circle cx="28.500" cy="25" r="2.400"/><circle cx="24" cy="33" r="2.400"/>' },
  ],
  clinica: [
    { body: '<path d="M18 6h12v12h12v12H30v12H18V30H6V18h12z"/>' },
    { body: '<path d="M24 41S6 31 6 18.500A9.500 9.500 0 0 1 24 14a9.500 9.500 0 0 1 18 4.500C42 31 24 41 24 41z"/><path d="M6.500 23H17l3.500-6 6 12 3.500-6h11.500"/>' },
    { body: '<path d="M11 6H8v11a10 10 0 0 0 20 0V6h-3M18 27v5a9 9 0 0 0 18 0v-6"/><circle cx="36" cy="21.500" r="4.500"/>' },
  ],
  nutricao: [
    { body: '<path d="M24 42c-10 0-16-8-16-17 0-8 6-12 11-10 2 .8 3.500 1.500 5 1.500s3-.7 5-1.500c5-2 11 2 11 10 0 9-6 17-16 17z"/><path d="M24 16c0-5 3-9 8-10M24 16c-1-3-3-5-6-6"/>' },
    { body: '<path d="M6 25h36a18 18 0 0 1-36 0zM17 43h14"/><path d="M15 25c0-7 5-12 12-14 2 6 0 11-4 14M29 25c1-4 4-7 9-8 1 3 0 6-2 8"/>' },
    { body: '<path d="M9 39C7 21 18 8 40 8c1 21-11 33-27 31z"/><path d="M8 43c4-11 11-19 21-25"/>' },
  ],
  comercio: [
    { body: '<path d="M9 16h30l3 26H6zM17 21v-7a7 7 0 0 1 14 0v7"/>' },
    { body: '<path d="M7 20v22h34V20M5 20l4-13h30l4 13a6 6 0 0 1-12.700 0 6 6 0 0 1-12.600 0A6 6 0 0 1 5 20z"/><path d="M20 42V30h9v12"/>' },
    { body: '<path d="M25 6h17v17L24 41a4 4 0 0 1-5.600 0L7 29.600A4 4 0 0 1 7 24z"/><circle cx="33.500" cy="14.500" r="2.800"/>' },
  ],
  advocacia: [
    { body: '<path d="M24 7v33M15 41h18M9 14h30M9 14L3 28h12zM39 14l-6 14h12z"/><path d="M3 28a6 6 0 0 0 12 0M33 28a6 6 0 0 0 12 0"/>' },
    { body: '<path d="M5 18L24 7l19 11zM8 41h32M11 36h26M13 22v11M20.500 22v11M27.500 22v11M35 22v11"/>' },
    { body: '<path d="M24 6l16 6v11c0 10-7 16-16 19C15 39 8 33 8 23V12z"/><path d="M24 15v17M19 32h10M17 19h14"/>' },
  ],
  imobiliaria: [
    { body: '<path d="M5 24L24 7l19 17M10 20v21h28V20M20 41V29h8v12"/>' },
    { body: '<circle cx="15" cy="24" r="9"/><circle cx="15" cy="24" r="2.500"/><path d="M24 24h19v8M35 24v6"/>' },
    { body: '<path d="M7 42V16l14-8v34M21 20h20v22M4 42h40M12 20v0M12 27v0M12 34v0M28 27h6M28 34h6"/>' },
  ],
};

/** Paletas [cor principal escura, cor de destaque clara], escolhidas à mão por nicho. */
const PALETTES: Record<string, [string, string][]> = {
  barbearia: [["#161b26", "#c9a24b"], ["#1e3a5f", "#e8c27a"], ["#3a1f14", "#d9a066"]],
  salao: [["#7a1646", "#f6c6d8"], ["#0f5a54", "#a7f0d6"], ["#a31458", "#fde0ee"], ["#4c1d95", "#f0b6fb"], ["#8a4f4f", "#f8d9d0"], ["#8a2a4c", "#ffd9e6"]],
  petshop: [["#b8400c", "#ffd9b3"], ["#075985", "#bfe7fb"], ["#166534", "#c4f3d2"]],
  personal: [["#14532d", "#bdf5cf"], ["#151922", "#ff8a2b"], ["#1e40af", "#c4dcff"]],
  musculacao: [["#c2410c", "#ffd7b5"], ["#151922", "#ff7a2b"], ["#1f2937", "#facc15"]],
  restaurante: [["#b91c1c", "#ffd9a8"], ["#1f1a17", "#f2a33a"], ["#14532d", "#f7e0a3"]],
  clinica: [["#0e7490", "#c5f1fa"], ["#12386b", "#bcd9ff"], ["#0f5a4a", "#b5f0da"]],
  nutricao: [["#15803d", "#d9f99d"], ["#7c2d12", "#fed7aa"], ["#134e4a", "#fde68a"]],
  comercio: [["#0f4c5c", "#9be7dc"], ["#1f2347", "#ffb45e"], ["#7a1f3d", "#ffd6c2"]],
  advocacia: [["#1b2a4a", "#d8b46a"], ["#3a1620", "#e7c3a0"], ["#12372f", "#dcc48a"]],
  imobiliaria: [["#1d4ed8", "#cfe0ff"], ["#14342b", "#e3c27a"], ["#3b2417", "#f0c39a"]],
};

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + (amt < 0 ? v * amt : (255 - v) * amt))));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function glyphSvg(g: Glyph, color: string, size: number) {
  const s = size / 48;
  const attrs = g.fill ? `fill="${color}" stroke="${color}" stroke-width="2"` : `fill="none" stroke="${color}" stroke-width="3.200"`;
  return `<g transform="translate(${60 - size / 2} ${60 - size / 2}) scale(${s})" ${attrs} stroke-linecap="round" stroke-linejoin="round">${g.body}</g>`;
}

/** Cor da marca no sistema: se a cor principal da logo é muito escura, usa o dourado/destaque (fica bonito no tema escuro). */
function brandColor(c1: string, c2: string) {
  const n = parseInt(c1.slice(1), 16);
  const lum = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum < 0.2 ? shade(c2, -0.22) : c1;
}

export type LogoOption = { svg: string; color: string; label: string };

/** Seis opções de logo profissionais para o nicho. Não depende de IA nem de rede. */
export function brandLogos(niche: string, name: string): LogoOption[] {
  const glyphs = GLYPHS[nicheKey(niche)] ?? GLYPHS.barbearia;
  const pals = PALETTES[nicheKey(niche)] ?? PALETTES.barbearia;
  const words = name.trim().split(/\s+/).filter((w) => !/^(da|de|do|das|dos|e|&)$/i.test(w));
  const initial = (words[0]?.[0] ?? "S").toUpperCase().replace(/[^A-Z0-9À-Ú]/g, "S");
  const wrap = (inner: string, defs = "") =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${defs ? `<defs>${defs}</defs>` : ""}${inner}</svg>`;
  const grad = (id: string, a: string, b: string) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

  const out: LogoOption[] = [];
  for (let k = 0; k < 6; k++) {
    const [c1, c2] = pals[k % pals.length];
    const g = glyphs[Math.floor((k * glyphs.length) / 6)];
    let svg = "";
    let label = "";
    if (k === 0 || k === 3) {
      label = "Quadrado moderno";
      svg = wrap(`<rect x="4" y="4" width="112" height="112" rx="30" fill="url(#g${k})"/><rect x="11" y="11" width="98" height="98" rx="24" fill="none" stroke="${c2}" stroke-opacity=".45" stroke-width="2"/>${glyphSvg(g, "#ffffff", 62)}`, grad(`g${k}`, shade(c1, 0.12), shade(c1, -0.35)));
    } else if (k === 1 || k === 4) {
      label = "Anel elegante";
      svg = wrap(`<circle cx="60" cy="60" r="56" fill="${c1}"/><circle cx="60" cy="60" r="48" fill="none" stroke="${c2}" stroke-width="3"/><circle cx="60" cy="60" r="43" fill="none" stroke="${c2}" stroke-opacity=".35" stroke-width="1.500"/>${glyphSvg(g, c2, 54)}`);
    } else if (k === 2) {
      label = "Brasão";
      svg = wrap(`<path d="M60 4l47 17v36c0 30-20 49-47 59C33 106 13 87 13 57V21z" fill="url(#g2)"/><path d="M60 13l39 14v30c0 25-16 41-39 50C37 98 21 82 21 57V27z" fill="none" stroke="${c2}" stroke-width="2.500"/>${glyphSvg(g, c2, 50)}`, grad("g2", shade(c1, 0.1), shade(c1, -0.4)));
    } else if (k === 5) {
      label = "Monograma";
      svg = wrap(`<circle cx="60" cy="60" r="56" fill="${shade(c2, 0.55)}"/><circle cx="60" cy="60" r="50" fill="none" stroke="${c1}" stroke-width="3"/><circle cx="60" cy="60" r="44" fill="none" stroke="${c1}" stroke-opacity=".4" stroke-width="1.500"/><text x="60" y="62" dominant-baseline="central" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="56" fill="${c1}">${initial}</text>`);
    }
    out.push({ svg, color: brandColor(c1, c2), label });
  }
  return out;
}
