import { Formulario } from "@/components/Formulario";
import { enviarDocumento } from "@/lib/acoes-revenda";
import { ativacao } from "@/lib/ativar";
import type { Revendedor } from "@/lib/banco";

const ESTADOS = { falta: ["Falta enviar", "alerta"], analise: ["Em análise", ""], recusado: ["Envie de novo", "ruim"] } as const;
/** Documentos que faltam para liberar o saque de quem vende. Some quando a conta é aprovada. */
export async function Ativacao({ de }: { de: Revendedor }) {
  const a = await ativacao(de);
  if (!a) return null;
  const falta = a.docs.some((d) => d.estado !== "analise");
  return <section className="papel pilha"><h2>Ative a sua conta</h2>
    <p className="mut">{a.preparando ? "Estamos preparando a sua conta. Atualize a página em alguns segundos." : falta ? "Envie o que falta para liberar o saque. Você já pode vender enquanto isso." : "Recebemos tudo. A análise pode levar até 2 dias úteis, e o saque libera quando ela terminar."}</p>
    {a.docs.length > 0 && <ul className="ofertas">{a.docs.map((d) => <li key={d.id}><span><b>{d.nome}</b><small><span className={`selo ${ESTADOS[d.estado][1]}`}>{ESTADOS[d.estado][0]}</span></small></span>
      {d.estado !== "analise" && (d.link ? <a className="btn" href={d.link} target="_blank" rel="noopener">Enviar pelo celular</a> : <Formulario acao={enviarDocumento} botao="Enviar" sec><input type="hidden" name="documento" value={d.id} /><input type="file" name="arquivo" accept="image/jpeg,image/png,application/pdf" aria-label={d.nome} required /></Formulario>)}</li>)}</ul>}</section>;
}
