"use client";

import { useActionState, useState } from "react";
import { criarContaDeRecebimento } from "@/lib/acoes";

/** Quem revende abre aqui a conta onde cai a parte dele das vendas. */
export function ContaRecebimento({ pronta, ligado, email }: { pronta: boolean; ligado: boolean; email: string }) {
  const [r, acao, indo] = useActionState(criarContaDeRecebimento, {});
  // Controlados: se der erro, nada do que a pessoa digitou se perde
  const [v, setV] = useState<Record<string, string>>({ email });
  const campo = (name: string, rotulo: string, x: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label className="f">{rotulo}<input type="text" name={name} required maxLength={120} value={v[name] ?? ""} onChange={(e) => setV((a) => ({ ...a, [name]: e.target.value }))} {...x} /></label>;
  const digitos = (v.cpf ?? "").replace(/\D/g, "").length;
  if (pronta) return <div className="card ajeita"><div className="row sp"><h3>Conta de recebimento</h3><span className="tag ok">Criada</span></div><p>A sua parte de cada venda cai nela, direto. Para sacar, entre com o acesso que chegou no seu e-mail e envie os documentos que ele pedir.</p><small>Conta de pagamento fornecida pelo Asaas.</small></div>;
  return <form action={acao} className="card ajeita"><div className="row sp"><h3>Conta de recebimento</h3><span className="tag warn">Falta criar</span></div>
    <p className="mut">É onde cai a sua parte de cada venda. Sem ela, a sua página não consegue receber assinaturas.</p>
    {!ligado ? <p className="mut">O pagamento pelo site ainda não foi ligado. Fale com a StartIA.</p> : <>
      {campo("cpf", "CPF ou CNPJ", { inputMode: "numeric", maxLength: 18 })}
      {campo("nome", digitos > 11 ? "Razão social" : "Nome completo")}
      {digitos > 11 ? <label className="f">Tipo da empresa<select name="tipo" required value={v.tipo ?? ""} onChange={(e) => setV((a) => ({ ...a, tipo: e.target.value }))}><option value="">Escolha</option><option value="MEI">MEI</option><option value="LIMITED">Limitada (LTDA)</option><option value="INDIVIDUAL">Empresário individual</option><option value="ASSOCIATION">Associação</option></select></label>
        : campo("nascimento", "Data de nascimento", { type: "date" })}
      {campo("email", "E-mail da conta", { type: "email" })}
      {campo("celular", "Celular com DDD", { type: "tel", maxLength: 16 })}
      {campo("renda", digitos > 11 ? "Faturamento por mês (R$)" : "Renda por mês (R$)", { type: "number", min: 1, step: "0.01" })}
      <div className="par">{campo("cep", "CEP", { inputMode: "numeric", maxLength: 9 })}{campo("numero", "Número", { maxLength: 10 })}</div>
      {campo("rua", "Rua")}{campo("bairro", "Bairro")}
      <button className="btn" disabled={indo}>{indo ? "Criando" : "Criar conta de recebimento"}</button><small>Conta de pagamento fornecida pelo Asaas. Você recebe um e-mail para criar a senha e enviar os documentos.</small></>}
    {r.erro && <p className="erro" role="alert">{r.erro}</p>}</form>;
}
