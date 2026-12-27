import { exigeRevendedor } from "@/lib/sessao";

export default async function Conta() {
  const eu = await exigeRevendedor();
  return <><h1>Minha conta</h1><div className="duas">
    <section className="papel"><h2>Seus dados</h2><dl className="conta"><div><dt>Nome</dt><dd>{eu.nome}</dd></div><div><dt>E-mail</dt><dd style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>{eu.email}</dd></div><div><dt>Taxa da plataforma nos seus sistemas</dt><dd>{String(eu.taxa).replace(".", ",")}%</dd></div></dl></section>
    <section className="papel pilha"><h2>Onde você recebe</h2><p>A sua parte cai direto na sua conta Asaas, com a carteira que termina em <b>{eu.carteira.slice(-4)}</b>. Para sacar, entre na sua conta.</p>
      <div><a className="btn sec" href="https://www.asaas.com/login" target="_blank" rel="noreferrer">Abrir minha conta Asaas</a></div><p className="mut">Para trocar a carteira ou o e-mail, fale com quem convidou você.</p></section>
  </div></>;
}
