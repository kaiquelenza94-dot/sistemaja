import { notFound } from "next/navigation";
import { CampoMarca } from "@/components/CampoMarca";
import { Certeza, Formulario } from "@/components/Formulario";
import { criarPlano, ligarSistema, salvarLigacao, salvarPlano, salvarSistema, trocarChave } from "@/lib/acoes";
import { banco, pega, type Plano, type Sistema } from "@/lib/banco";
import { brl, ehUuid } from "@/lib/formato";
import { exigeDono } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

export default async function UmSistema({ params }: PageProps<"/painel/sistemas/[id]">) {
  await exigeDono();
  const { id } = await params, s = ehUuid(id) ? await pega<(Sistema & { planos: Plano[] }) | null>(banco().from("sistemas").select("*, planos(*)").eq("id", id).maybeSingle()) : null;
  if (!s) notFound();
  const planos = s.planos.filter((p) => !p.revendedor_id).sort((a, b) => a.centavos - b.centavos), eu = <input type="hidden" name="id" value={s.id} />;
  return <><h1>{s.nome}</h1><div className="duas">
    <div className="pilha">
      <section className="papel pilha"><h2>Seus planos mensais</h2>
        {planos.map((p) => <details key={p.id}><summary>{p.nome}, {brl(p.centavos)} por mês{!p.ativo && " (fora de venda)"}</summary><div className="pilha">
          <p><small>Link de venda</small><br /><a className="cod" href={`/assinar/${s.slug}/${p.codigo}`}>{enderecoDoSite()}/assinar/{s.slug}/{p.codigo}</a></p><p><small>Código do plano no sistema: <code>{p.codigo}</code></small></p>
          <Formulario acao={salvarPlano} botao="Salvar plano" sec><input type="hidden" name="id" value={p.id} /><label className="campo">Preço por mês<input type="text" inputMode="decimal" name="preco" defaultValue={(p.centavos / 100).toFixed(2).replace(".", ",")} required /></label><label className="fila"><input type="checkbox" name="ativo" defaultChecked={p.ativo} /> À venda</label></Formulario></div></details>)}
        <details open={!planos.length}><summary>Novo plano</summary><Formulario acao={criarPlano} botao="Criar plano">{eu}<div className="dupla"><label className="campo">Nome do plano<input type="text" name="nome" required maxLength={60} /></label><label className="campo">Preço por mês<input type="text" inputMode="decimal" name="preco" placeholder="129,90" required /></label></div></Formulario></details>
      </section>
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
