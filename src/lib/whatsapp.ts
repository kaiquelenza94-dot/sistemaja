/** Link "clique para conversar" do WhatsApp com mensagem pronta (sem API paga). */
export function waLink(phone: string | null | undefined, text: string) {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const full = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export const PAY_METHODS: [string, string][] = [
  ["pix", "Pix"], ["dinheiro", "Dinheiro"], ["debito", "Débito"], ["credito", "Crédito"], ["plano", "Plano/assinatura"], ["outro", "Outro"],
];
export const payLabel = (m: string | null | undefined) => (m === "online" ? "Online (Asaas)" : PAY_METHODS.find(([k]) => k === m)?.[1] ?? "—");
