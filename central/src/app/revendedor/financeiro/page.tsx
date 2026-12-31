import { Ativacao } from "@/components/Ativacao";
import { Financeiro } from "@/components/Financeiro";
import { pedirSaque } from "@/lib/acoes-revenda";
import { contaDoRevendedor } from "@/lib/saque";
import { exigeRevendedor } from "@/lib/sessao";

export default async function MeuFinanceiro() {
  const eu = await exigeRevendedor();
  return <Financeiro aviso={<Ativacao de={eu} />} de={contaDoRevendedor(eu)} acao={pedirSaque} desligado="o saque ainda não foi ligado para você" />;
}
