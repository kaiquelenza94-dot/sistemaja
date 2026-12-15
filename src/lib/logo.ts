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
