import Link from "next/link";
import { notFound } from "next/navigation";
import { CampoMarca } from "@/components/CampoMarca";
import { Certeza, Formulario } from "@/components/Formulario";
import { ligarSistema, salvarLigacao, salvarSistema, trocarChave } from "@/lib/acoes";
import { banco, pega, type Plano, type Sistema } from "@/lib/banco";
import { brl, ehUuid } from "@/lib/formato";
import { exigeDono } from "@/lib/sessao";

export default async function UmSistema({ params }: PageProps<"/painel/sistemas/[id]">) {
  await exigeDono();
  const { id } = await params, s = ehUuid(id) ? await pega<(Sistema & { planos: Plano[] }) | null>(banco().from("sistemas").select("*, planos(*)").eq("id", id).maybeSingle()) : null;
  if (!s) notFound();
  const planos = s.planos.filter((p) => !p.revendedor_id).sort((a, b) => a.centavos - b.centavos), eu = <input type="hidden" name="id" value={s.id} />;
  return <><h1>{s.nome}</h1><div className="duas">
    <div className="pilha">
      <section className="papel pilha"><h2>Produtos deste sistema</h2>{planos.length ? <div>{planos.map((p) => <p key={p.id}><b>{p.nome}</b>, {brl(p.centavos)} por mês{!p.ativo && " (fora de venda)"}</p>)}</div> : <p className="mut">Nenhum produto ainda.</p>}<div><Link className="btn sec" href="/painel/produtos">{planos.length ? "Abrir Produtos" : "Cadastrar produto"}</Link></div></section>
      <section className="papel pilha"><h2>Marca na tela de pagamento</h2><Formulario acao={salvarSistema} botao="Salvar marca">{eu}<CampoMarca nome={s.nome} cor={s.cor} logo={s.logo} /><label className="fila"><input type="checkbox" name="propria" defaultChecked={!!(s.cor || s.logo)} /> Usar esta marca, e não a da central</label></Formulario></section>
    </div>
    <div className="pilha">
      <section className="papel pilha"><h2>Liberar e bloquear o acesso</h2><p className="mut">Quando alguém paga, atrasa ou cancela, a central avisa este endereço do seu sistema.</p>
        <Formulario acao={salvarLigacao} botao="Salvar endereços">{eu}<label className="campo">Endereço que recebe os avisos<input type="url" name="avisos_url" defaultValue={s.avisos_url} placeholder="https://seusistema.com.br/api/central" /></label><label className="campo">Para onde o cliente volta depois de pagar<input type="url" name="volta_url" defaultValue={s.volta_url} placeholder="https://seusistema.com.br/painel" /></label></Formulario>
        <details><summary>Ver a senha dos avisos</summary><div className="segredo"><small>Guarde na hospedagem do sistema como CENTRAL_SEGREDO</small><span className="cod">{s.avisos_segredo}</span></div></details>
        <Certeza acao={trocarChave} id={s.id} botao="Trocar a chave do sistema" aviso="A chave atual para de funcionar na hora. O sistema não consegue criar cobranças até receber a nova." />
      </section>
      <section className="papel pilha"><h2>{s.ativo ? "Vendas abertas" : "Vendas pausadas"}</h2><p className="mut">Pausar impede novas assinaturas. Quem já assina continua pagando e usando.</p><Formulario acao={ligarSistema} botao={s.ativo ? "Pausar vendas" : "Abrir vendas"} sec>{eu}<input type="hidden" name="ativo" value={s.ativo ? "0" : "1"} /></Formulario></section>
    </div>
  </div></>;
}
