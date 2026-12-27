import { Financeiro } from "@/components/Financeiro";
import { pedirSaque } from "@/lib/acoes-revenda";
import { contaDoRevendedor } from "@/lib/saque";
import { exigeRevendedor } from "@/lib/sessao";

export default async function MeuFinanceiro() {
  return <Financeiro de={contaDoRevendedor(await exigeRevendedor())} acao={pedirSaque} desligado="o saque ainda não foi ligado para você" />;
}
