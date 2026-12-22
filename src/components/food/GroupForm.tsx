import { Hidden } from "./bits";

type G = { name: string; min_pick: number; max_pick: number; food_options: { name: string; price_cents: number; sort: number }[] };
/** Grupo de adicionais: nome, quantos pode escolher e as opções em texto, uma por linha. */
export default function GroupForm({ action, f, g }: { action: (form: FormData) => Promise<void>; f: Record<string, string | undefined>; g?: G }) {
  const text = [...(g?.food_options ?? [])].sort((a, b) => a.sort - b.sort).map((o) => `${o.name} = ${(o.price_cents / 100).toFixed(2).replace(".", ",")}`).join("\n");
  return (
    <form action={action} className="space-y-2 rounded-2xl border border-slate-200 p-4"><Hidden f={f} />
      <div><label className="label">{g ? "Grupo" : "Novo grupo"}</label><input name="name" required maxLength={60} defaultValue={g?.name} placeholder="Ex.: Adicionais, Borda, Ponto da carne" className="input" /></div>
      <div className="grid grid-cols-2 gap-2"><div><label className="label">Mínimo</label><input name="min_pick" type="number" min={0} max={20} defaultValue={g?.min_pick ?? 0} className="input" /></div><div><label className="label">Máximo</label><input name="max_pick" type="number" min={1} max={20} defaultValue={g?.max_pick ?? 1} className="input" /></div></div>
      <div><label className="label">Opções e preço (uma por linha, sem preço = grátis)</label><textarea name="options" required rows={4} defaultValue={text} placeholder={"Bacon = 5,00\nCheddar = 4,00\nOvo = 2,50"} className="input" /></div>
      <button className={g ? "btn-outline" : "btn"}>{g ? "Salvar grupo" : "Criar grupo"}</button>
    </form>
  );
}
