"use client";

import { useState } from "react";
import { Formulario } from "@/components/Formulario";
import { completarRevenda } from "@/lib/acoes-conta";

/** O que muda entre pessoa e empresa aparece conforme o número digitado. Os campos guardam o que foi escrito se der erro. */
export function DadosParaReceber() {
  const [v, setV] = useState<Record<string, string>>({ tipo: "MEI" }), empresa = (v.documento ?? "").replace(/\D/g, "").length > 11;
  const c = (name: string) => ({ name, value: v[name] ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((x) => ({ ...x, [name]: e.target.value })), required: true });
  return <Formulario acao={completarRevenda} botao="Abrir meu painel">
    <label className="campo">Nome completo ou da empresa<input type="text" autoComplete="name" maxLength={80} {...c("nome")} /></label>
    <label className="campo">CPF ou CNPJ<input type="text" inputMode="numeric" maxLength={18} {...c("documento")} /></label>
    {empresa ? <label className="campo">Tipo da empresa<select {...c("tipo")}><option value="MEI">MEI</option><option value="INDIVIDUAL">Empresário individual</option><option value="LIMITED">Limitada (LTDA)</option><option value="ASSOCIATION">Associação</option></select></label>
      : <label className="campo">Data de nascimento<input type="date" autoComplete="bday" {...c("nascimento")} /></label>}
    <label className="campo">Celular com DDD<input type="tel" autoComplete="tel-national" maxLength={20} {...c("celular")} /></label>
    <label className="campo">{empresa ? "Faturamento por mês" : "Renda por mês"}<input type="text" inputMode="decimal" placeholder="3.000,00" {...c("renda")} /></label>
    <label className="campo">CEP<input type="text" inputMode="numeric" autoComplete="postal-code" maxLength={9} {...c("cep")} /></label>
    <label className="campo">Rua<input type="text" autoComplete="address-line1" maxLength={120} {...c("rua")} /></label>
    <div className="dupla"><label className="campo">Número<input type="text" maxLength={10} {...c("numero")} /></label><label className="campo">Bairro<input type="text" maxLength={80} {...c("bairro")} /></label></div>
    <p><small>Usamos estes dados só para abrir a sua conta de recebimento, numa instituição de pagamento parceira. No painel você envia os documentos para liberar o saque.</small></p>
  </Formulario>;
}
