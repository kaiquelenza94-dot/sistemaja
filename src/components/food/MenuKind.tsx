import { MENU_KINDS } from "@/lib/restaurante";

/** Escolha do cardápio de exemplo ao criar a loja. */
export default function MenuKind() {
  return (
    <div><label className="label" htmlFor="menu_kind">O que você vende?</label>
      <select id="menu_kind" name="menu_kind" className="input">{MENU_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <p className="mt-1 text-xs text-slate-500">O cardápio já começa com exemplos. Depois é só trocar pelos seus produtos.</p></div>
  );
}
