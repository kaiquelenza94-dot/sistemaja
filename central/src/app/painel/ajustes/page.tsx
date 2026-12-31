import { CampoMarca } from "@/components/CampoMarca";
import { Formulario } from "@/components/Formulario";
import { levarMarca, ligarAvisos, salvarAntecipacao, salvarMarca, salvarRegras, salvarSuporte } from "@/lib/acoes";
import { asaasDeTeste, asaasLigado } from "@/lib/asaas";
import { config } from "@/lib/banco";
import { exigeDono } from "@/lib/sessao";

export default async function Ajustes() {
  await exigeDono();
  const c = await config();
  return <><h1>Ajustes</h1><div className="duas">
    <section className="papel pilha"><h2>Sua marca</h2><Formulario acao={salvarMarca} botao="Salvar marca"><CampoMarca nome={c.nome} cor={c.cor} logo={c.logo} />
      <label className="campo">Nome que aparece no banco de quem paga<input type="text" name="recebedor" defaultValue={c.recebedor} maxLength={100} /><small>É o nome cadastrado na sua conta Asaas. A tela de pagamento avisa o cliente, para ele não estranhar.</small></label></Formulario></section>
    <div className="pilha">
      <section className="papel pilha"><h2>Regras de cobrança</h2><Formulario acao={salvarRegras} botao="Salvar regras">
        <label className="campo">Dias de tolerância antes de bloquear<input type="number" name="tolerancia" min={0} max={30} defaultValue={c.tolerancia} required /></label>
        <label className="campo">Lembrar o cliente quantos dias antes de vencer<input type="number" name="lembrete" min={0} max={30} defaultValue={c.lembrete} required /></label>
        <label className="campo">Sua taxa quando um revendedor vende o sistema dele, em %<input type="text" inputMode="decimal" name="taxa" defaultValue={String(c.taxa).replace(".", ",")} required /><small>Vale para revendedores novos. A de cada um muda em Revendedores.</small></label>
        <label className="fila" style={{ flexWrap: "nowrap", alignItems: "start" }}><input type="checkbox" name="emails_asaas" defaultChecked={c.emails_asaas} style={{ marginTop: 6 }} /><span>O Asaas também manda e-mails de cobrança<br /><small>Eles saem com a marca do Asaas. Vale para clientes novos.</small></span></label></Formulario></section>
      <section className="papel pilha"><h2>Suporte aos revendedores</h2><Formulario acao={salvarSuporte} botao="Salvar suporte"><label className="campo">WhatsApp com DDD ou e-mail<input type="text" name="suporte" defaultValue={c.suporte.replace(/^55(\d{10,11})$/, "$1")} placeholder="11 99999-9999" /><small>O botão Suporte do painel deles abre uma conversa neste contato.</small></label></Formulario></section>
      {asaasLigado() && <section className="papel pilha"><h2>Cartão antecipado</h2><Formulario acao={salvarAntecipacao} botao="Salvar antecipação"><label className="fila" style={{ flexWrap: "nowrap", alignItems: "start" }}><input type="checkbox" name="antecipar" defaultChecked={c.antecipar} style={{ marginTop: 6 }} /><span>Antecipar as vendas no cartão de crédito<br /><small>O Asaas paga em até 2 dias úteis, em vez de 32 dias, quando aprova a venda. O desconto já entra no valor líquido, seu e do revendedor.</small></span></label>
        <label className="campo">Taxa de antecipação da sua conta, em % ao mês<input type="text" inputMode="decimal" name="taxa_antecipacao" defaultValue={String(c.taxa_antecipacao).replace(".", ",")} required /><small>Serve para estimar o líquido até o Asaas informar o valor certo.</small></label>
        <label className="campo">Seu ganho na antecipação, em %<input type="text" inputMode="decimal" name="margem_antecipacao" defaultValue={String(Number(c.margem_antecipacao)).replace(".", ",")} required /><small>Sai da parte do revendedor quando o sistema é dele e a venda é antecipada. A comissão dos parceiros não muda. Use 0 para não cobrar. Com ganho, só são antecipadas as vendas feitas pela PagLiber.</small></label></Formulario></section>}
      <section className="papel pilha"><h2>Conta Asaas</h2><p><span className={`selo ${asaasLigado() ? (asaasDeTeste() ? "alerta" : "ok") : "ruim"}`}>{asaasLigado() ? (asaasDeTeste() ? "Ligada no modo de teste" : "Ligada") : "Falta a chave na hospedagem"}</span></p>
        {asaasLigado() && <><Formulario acao={ligarAvisos} botao="Ligar os avisos de pagamento" sec><p className="mut">Faça uma vez, e de novo se o endereço da central mudar.</p></Formulario>
          <Formulario acao={levarMarca} botao="Levar minha logo para o cartão" sec><p className="mut">O cartão é digitado na página protegida do Asaas. Este botão coloca a sua logo e a sua cor lá.</p></Formulario></>}</section>
    </div></div></>;
}
