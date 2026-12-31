import Link from "next/link";
import { Formulario } from "@/components/Formulario";
import { criarSistema } from "@/lib/acoes";
import { banco, pega, type Plano, type Sistema } from "@/lib/banco";
import { exigeDono } from "@/lib/sessao";

export default async function Sistemas() {
  await exigeDono();
  const l = await pega<(Sistema & { planos: Plano[] })[]>(banco().from("sistemas").select("*, planos(*)").order("nome"));
  return <><h1>Sistemas</h1><div className="duas">
    {l.length > 0 && <section className="papel">{l.map((s) => { const n = s.planos.filter((p) => p.ativo && !p.revendedor_id).length; return <Link className="item" key={s.id} href={`/painel/sistemas/${s.id}`}><span><b>{s.nome}</b><br /><small>{n} {n === 1 ? "produto à venda" : "produtos à venda"}</small></span><span className={`selo ${!s.ativo ? "" : s.avisos_url ? "ok" : "alerta"}`}>{!s.ativo ? "Vendas pausadas" : s.avisos_url ? "Ligado" : "Falta ligar os avisos"}</span></Link>; })}</section>}
    <section className="papel pilha"><h2>Novo sistema</h2><Formulario acao={criarSistema} botao="Criar sistema"><label className="campo">Nome<input type="text" name="nome" required maxLength={60} placeholder="Ex.: StartIA" /></label></Formulario></section>
  </div></>;
}
