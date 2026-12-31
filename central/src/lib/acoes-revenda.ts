"use server";

import { banco, pega } from "@/lib/banco";
import { centavos, paraCodigo } from "@/lib/formato";
import { endereco, id, marca, preco, t, tenta, type Estado } from "@/lib/formulario";
import { contaDoRevendedor, sacar } from "@/lib/saque";
import { mandaDocumento } from "@/lib/ativar";
import { exigeRevendedor } from "@/lib/sessao";

/** O revendedor cadastra ou muda um produto dele. De quem é vem do login; o banco confere o limite do plano. */
export async function salvarMeuProduto(_: Estado, f: FormData): Promise<Estado> {
  const eu = await exigeRevendedor();
  return tenta("/revendedor", async () => {
    if (!eu.ativo) return { erro: "Suas vendas novas estão paradas. Fale com quem convidou você." };
    const m = marca(f), novo = !f.get("id");
    await pega(banco().rpc("produto_do_revendedor", { p_rev: eu.id, p_id: novo ? null : id(f), p_sistema: novo ? id(f, "sistema") : null, p_codigo: paraCodigo(`${paraCodigo(m.nome).slice(0, 24)}-${eu.codigo}`), p_nome: m.nome, p_centavos: preco(f),
      p_cor: m.cor, p_logo: m.logo, p_volta: endereco(t(f, "volta_url")), p_ativo: novo || f.get("ativo") === "on" }));
    return { certo: novo ? "Produto cadastrado. O link de venda já está na lista." : "Salvo. O preço novo vale para as próximas vendas." };
  });
}

/** Saque do próprio saldo. De qual conta sai e para onde vai não vêm da tela. */
export async function pedirSaque(_: Estado, f: FormData): Promise<Estado> {
  const eu = await exigeRevendedor();
  return tenta("/revendedor", async () => { await sacar(contaDoRevendedor(eu), id(f, "pedido"), centavos(f.get("valor"))); return { certo: "Saque pedido. Ele aparece na lista abaixo." }; });
}

/** Documento da ativação. A conta de destino vem do login. */
export async function enviarDocumento(_: Estado, f: FormData): Promise<Estado> {
  const eu = await exigeRevendedor();
  return tenta("/revendedor", async () => { await mandaDocumento(eu, t(f, "documento"), f.get("arquivo")); return { certo: "Recebido." }; });
}
