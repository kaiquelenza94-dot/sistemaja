import type { CSSProperties } from "react";
import type { IaPublica } from "@/lib/ia/catalogo";

export type MarcaPublica = { slug: string; name: string; tagline: string; color: string; logo: string; price_cents: number; off: string[]; whatsapp: string; pay_url: string; open: boolean };
export const brl = (cent: number) => (cent / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Usar junto com a classe "marca", que recalcula fundo, cartões e realces a partir desta cor. */
export const corDaMarca = (cor: string) => ({ "--brand": cor }) as CSSProperties;

/** Só caminhos daqui de dentro. "/\" também vira outro site no navegador. */
export const caminho = (v: unknown, padrao: string) => (typeof v === "string" && /^\/(?![/\\])/.test(v) ? v : padrao);

export const paraEndereco = (n: string) =>
  n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40).replace(/-$/, "");

export const custo = (i: IaPublica) => i.ilimitada ? "Ilimitada" : `cerca de ${i.creditos} ${i.creditos === 1 ? "crédito" : "créditos"} ${{ texto: "por resposta", imagem: "por imagem", video: "por vídeo", voz: "por mil letras", musica: "por música" }[i.tipo]}`;

export const CORES = [["#0f766e", "Verde"], ["#2563eb", "Azul"], ["#7c3aed", "Roxo"], ["#db2777", "Rosa"], ["#c2410c", "Laranja"], ["#dc2626", "Vermelho"]];
export const zap = (numero: string, texto: string) => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
export const data = (d: string) => new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
