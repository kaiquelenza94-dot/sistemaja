/** Mensagem de sucesso ou erro depois de salvar (?ok= ou ?erro= na URL). */
export default function Flash({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  if (typeof sp.erro === "string") return <p role="alert" className="card border-red-300 py-3 text-sm font-medium text-red-600">{sp.erro}</p>;
  if (typeof sp.ok === "string") return <p role="status" className="card border-green-200 bg-green-50 py-3 text-sm font-medium text-green-800">✅ {sp.ok}</p>;
  return null;
}
