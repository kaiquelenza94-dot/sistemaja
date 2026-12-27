import type { CSSProperties } from "react";
import { POSTE, SIMBOLOS, TRACOS } from "@/lib/desenhos";
import type { IaPublica } from "@/lib/ia/catalogo";
import { Logo } from "@/components/Marca";

const cor = (c: string) => ({ "--c": c }) as CSSProperties;
export type NomeIcone = keyof typeof TRACOS;
export const Ic = ({ n }: { n: NomeIcone }) => <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRACOS[n]} /></svg>;
export const Tom = ({ n, c }: { n: NomeIcone; c: string }) => <span className="tom" style={cor(c)}><Ic n={n} /></span>;

type Familia = { id?: string; icone?: NomeIcone; de: string; c: string; uso: string; ex?: [string, string] };
export const FAMILIAS: Record<string, Familia> = {
  GPT: { id: "gpt", de: "OpenAI", c: "#34d399", uso: "Escreve, resume, traduz e resolve tarefas do dia a dia.", ex: ["Escreva um aviso de feriado para a loja", "Amanhã a gente descansa e na quinta voltamos às 9h com tudo pronto para você."] },
  Claude: { id: "claude", de: "Anthropic", c: "#fb923c", uso: "Textos longos, análise e programação.", ex: ["Quais riscos tem este contrato?", "Três pontos pedem atenção: multa na saída, reajuste anual e prazo de vistoria."] },
  Gemini: { id: "gemini", de: "Google", c: "#60a5fa", uso: "Pesquisa, explicações e textos grandes.", ex: ["Explique juros compostos", "É juro sobre juro: cada mês rende também sobre o que já rendeu antes."] },
  Grok: { id: "grok", de: "xAI", c: "#cbd5e1", uso: "Respostas diretas e descontraídas.", ex: ["Me dá um nome para cafeteria", "Café com Pressa. Para quem quer sentar e para quem já está atrasado."] },
  DeepSeek: { id: "deepseek", de: "DeepSeek", c: "#818cf8", uso: "Raciocínio, matemática e código." },
  Imagens: { icone: "imagem", de: "Google, OpenAI, xAI e outras", c: "#f472b6", uso: "Cria imagens a partir de um pedido." },
  Vídeos: { icone: "video", de: "Kling, MiniMax, xAI e outras", c: "#f87171", uso: "Cria vídeos curtos a partir de texto." },
  Voz: { icone: "voz", de: "ElevenLabs e MiniMax", c: "#e879f9", uso: "Transforma texto em narração." },
  Música: { icone: "raio", de: "ElevenLabs", c: "#fbbf24", uso: "Cria músicas a partir de uma descrição." },
};
export function Fam({ f }: { f: string }) {
  const x = FAMILIAS[f];
  return <span className="fam" style={cor(x?.c ?? "#94a3b8")} aria-hidden="true">{x?.id ? <svg viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" dangerouslySetInnerHTML={{ __html: SIMBOLOS[x.id] }} /> : <Ic n={x?.icone ?? "camadas"} />}</span>;
}

function Arte({ t }: { t: string }) {
  let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const a = h % 360, b = (a + 50) % 360;
  return <svg className="arte" viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="250" fill={`hsl(${a} 60% 28%)`} /><circle cx={90 + (h % 220)} cy="82" r="46" fill={`hsl(${b} 90% 72%)`} /><path d="M0 178Q90 110 190 165T400 140V250H0z" fill={`hsl(${a} 55% 42%)`} /><path d="M0 214Q120 160 230 205T400 190V250H0z" fill={`hsl(${a} 60% 18%)`} /></svg>;
}
function Cena({ f }: { f: string }) {
  const x = FAMILIAS[f];
  if (f === "Imagens") return <div className="tres"><Arte t="praia" /><Arte t="café da tarde" /><Arte t="noite" /></div>;
  if (f === "Vídeos") return <div className="filme"><Arte t="viagem" /><i /></div>;
  if (f === "Voz" || f === "Música") return <div className="onda">{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ height: `${Math.round(18 + 70 * Math.abs(Math.sin(i * (f === "Voz" ? 0.9 : 0.5)) * Math.cos(i * 0.31)))}%` }} />)}</div>;
  if (f === "DeepSeek") return <pre className="cod"><b>def</b>{" media(notas):\n    "}<b>return</b>{" sum(notas) / len(notas)\n\nmedia([8, 9, 10])  "}<i># 9.0</i></pre>;
  return x?.ex ? <><p className="q">{x.ex[0]}</p><p className="a">{x.ex[1]}</p></> : null;
}

/** Um cartão por família, com uma janelinha que mostra a IA trabalhando. */
export function Catalogo({ ias, fim }: { ias: IaPublica[]; fim?: React.ReactNode }) {
  return <div className="cat">{[...new Set(ias.map((i) => i.familia))].map((f) => {
    const l = ias.filter((i) => i.familia === f), x = FAMILIAS[f];
    return <article className="nc" style={cor(x?.c ?? "#94a3b8")} key={f}><div className="tela" aria-hidden="true"><Cena f={f} /></div><div className="corpo">
      <div className="row" style={{ flexWrap: "nowrap" }}><Fam f={f} /><div><h3>{f}</h3><small>{x?.de}</small></div></div><p>{x?.uso}</p>
      <div className="chips">{l.slice(0, 4).map((i) => <span key={i.id}>{i.nome}</span>)}{l.length > 4 && <span className="m">+{l.length - 4}</span>}</div>
      <div className="pe"><b>{l.length} {l.length === 1 ? "versão" : "versões"}</b>{l.some((i) => i.ilimitada) ? <span className="tag ok">Tem ilimitada</span> : <small>{l[0].preco === undefined ? "Usa créditos" : "Paga pelo uso"}</small>}</div></div></article>;
  })}{fim}</div>;
}

/** Conversa de exemplo, com a marca de quem está vendendo. */
export function Amostra({ nome, logo }: { nome: string; logo: string }) {
  return <div className="janela" role="img" aria-label="Exemplo do chat: uma IA escreve a oferta e outra faz a imagem, na mesma conversa"><div className="jt"><div className="row"><Logo nome={nome} logo={logo} /><b>{nome}</b></div><span className="tag"><Ic n="troca" />Trocou de IA na conversa</span></div>
    <div className="jc"><div className="eu"><p>Crie uma oferta de volta às aulas para a minha papelaria</p></div>
      <div className="ia"><Fam f="GPT" /><div><small>GPT-6 Luna</small><p>Mochila cheia, bolso tranquilo: monte o kit completo e leve o estojo de presente até sexta.</p></div></div>
      <div className="eu"><p>Agora faça a imagem do post</p></div>
      <div className="ia"><Fam f="Imagens" /><div><small>Nano Banana 2.1</small><div dangerouslySetInnerHTML={{ __html: POSTE }} /></div></div></div>
    <div className="jp"><span>Pergunte qualquer coisa</span><i><Ic n="envia" /></i></div></div>;
}
