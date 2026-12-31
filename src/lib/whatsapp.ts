/** Telefone só com números e com o 55 do Brasil. Nulo quando não dá para ligar. */
export function waDigits(phone: string | null | undefined) {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length < 10) return null;
  return digits.length <= 11 ? `55${digits}` : digits;
}

/** Link "clique para conversar" do WhatsApp com mensagem pronta (sem API paga). */
export function waLink(phone: string | null | undefined, text: string) {
  const full = waDigits(phone);
  return full && `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export const PAY_METHODS: [string, string][] = [
  ["pix", "Pix"], ["dinheiro", "Dinheiro"], ["debito", "Débito"], ["credito", "Crédito"], ["plano", "Plano/assinatura"], ["outro", "Outro"],
];
export const payLabel = (m: string | null | undefined) => (m === "online" ? "Online (Asaas)" : PAY_METHODS.find(([k]) => k === m)?.[1] ?? "—");
