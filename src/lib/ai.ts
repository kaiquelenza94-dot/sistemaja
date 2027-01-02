import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { nicheKey } from "@/lib/estetica";
import { brandLogos, sanitizeSvg } from "@/lib/logo";

const BrandSchema = z.object({
  names: z.array(z.object({ name: z.string(), tagline: z.string() })),
  color: z.string(),
  logo_svg: z.string(),
});
export type BrandIdea = { names: { name: string; tagline: string }[]; color: string; logo_svg: string; ai: boolean };

const FALLBACK: Record<string, string[]> = {
  barbearia: ["Navalha de Ouro", "Barba & Estilo", "Corte Nobre", "Dom Barbeiro", "Clube da Navalha"],
  salao: ["Studio Bella", "Espaço Glamour", "Essência Estética", "Ateliê da Beleza", "Mãos de Fada"],
  petshop: ["Patas Felizes", "Banho de Carinho", "Pet Cheiroso", "Au Au Spa", "Mundo Pet"],
  restaurante: ["Forno do Bairro", "Sabor da Praça", "Brasa & Massa", "Cantina Boa Mesa", "Ponto do Lanche"],
  clinica: ["Clínica Vida Plena", "Espaço Saúde", "Clínica Bem Cuidar", "Consultório Essencial", "Instituto Viver Bem"],
  nutricao: ["Prato Leve", "Nutre Bem", "Raiz Nutrição", "Mais Fibra", "Equilíbrio Nutri"],
  comercio: ["Loja Bem Viver", "Empório Central", "Casa & Estilo", "Ponto Certo", "Vitrine 10"],
  advocacia: ["Andrade & Lima Advocacia", "Prisma Advocacia", "Nobre Advogados", "Vértice Jurídico", "Alves & Costa Advocacia"],
  imobiliaria: ["Porto Lar Imóveis", "Chave Certa", "Morada Nova Imóveis", "Casa & Cia Imóveis", "Novo Endereço"],
  musculacao: ["Carga Máxima", "Ferro Diário", "Treino Forte", "Série Final", "Mais Um Quilo"],
  personal: ["Força Total", "Treino Pro", "Corpo em Ação", "Move Fit", "Evolução Personal"],
};

/** Sugere nomes, slogan, cor e uma logo em SVG. Usa IA se houver chave; senão, sugestões prontas. */
export async function generateBrand(niche: string, nicheName: string, hint: string, color: string): Promise<BrandIdea> {
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const client = new Anthropic();
      const res = await client.messages.parse({
        model: "claude-opus-5-5",
        max_tokens: 16000,
        output_config: { effort: "low", format: zodOutputFormat(BrandSchema) },
        messages: [{
          role: "user",
          content:
            `Crie a marca de um pequeno negócio brasileiro do nicho "${nicheName}".` +
            (hint ? ` Ideias do dono: "${hint.slice(0, 200)}".` : "") +
            ` Responda em português do Brasil.\n` +
            `- names: 5 opções de nome curto e memorável (máx. 24 caracteres), cada uma com um slogan de até 60 caracteres.\n` +
            `- color: uma cor principal em hexadecimal (#rrggbb) que combine com o nicho.\n` +
            `- logo_svg: uma logo simples e bonita para o PRIMEIRO nome, em SVG válido com viewBox="0 0 120 120", ` +
            `com cara de marca profissional: símbolo simples e reconhecível do nicho, estilo minimalista moderno, no máximo 3 cores harmoniosas, pode usar linearGradient (com id) e cantos arredondados, bem centralizado e legível em tamanho pequeno. ` +
            `Use só formas (rect, circle, path, polygon, ellipse, line, g, defs, linearGradient, stop) e no máximo um <text>. Sem imagens, links, scripts ou fontes externas.`,
        }],
      });
      const out = res.parsed_output;
      if (res.stop_reason !== "refusal" && out && out.names.length) {
        const svg = sanitizeSvg(out.logo_svg);
        const c = /^#[0-9a-fA-F]{6}$/.test(out.color) ? out.color : color;
        return {
          names: out.names.slice(0, 5).map((n) => ({ name: n.name.slice(0, 40), tagline: n.tagline.slice(0, 100) })),
          color: c,
          logo_svg: svg ?? brandLogos(niche, out.names[0].name)[0].svg,
          ai: true,
        };
      }
    } catch (e) {
      console.error("IA indisponível, usando sugestões prontas", e);
    }
  }
  const list = FALLBACK[nicheKey(niche)] ?? ["Meu Negócio"];
  const shuffled = [...list].sort(() => Math.random() - 0.5);
  const first = brandLogos(niche, shuffled[0])[0];
  return {
    names: shuffled.map((name) => ({ name, tagline: "" })),
    color: first.color,
    logo_svg: first.svg,
    ai: false,
  };
}
