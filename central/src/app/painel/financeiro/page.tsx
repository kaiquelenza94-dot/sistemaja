import { Financeiro } from "@/components/Financeiro";
import { sacarDoDono } from "@/lib/acoes";
import { contaDoDono } from "@/lib/saque";
import { exigeDono } from "@/lib/sessao";

/** O dinheiro do dono: as vendas dele e a parte dele nas vendas dos revendedores. */
export default async function MeuFinanceiro() {
  await exigeDono();
  return <Financeiro de={contaDoDono()} acao={sacarDoDono} desligado="aparece quando o Asaas for ligado" />;
}
