/** Menu "Estender": +7, +15, +30 dias ou escolher a data. Funciona sem JavaScript. */
export default function ExtendMenu({ id, action }: { id: string; action: (form: FormData) => Promise<void> }) {
  return (
    <details className="relative inline-block">
      <summary className="btn cursor-pointer list-none px-3 py-1.5 text-xs">Estender</summary>
      <div className="card absolute right-0 z-20 mt-2 w-64 space-y-3 text-left">
        <div className="flex gap-2">
          {[7, 15, 30].map((d) => (
            <form key={d} action={action}>
              <input type="hidden" name="id" value={id} /><input type="hidden" name="days" value={d} />
              <button className="btn-outline px-3 py-1.5 text-xs">+{d} dias</button>
            </form>
          ))}
        </div>
        <form action={action} className="flex gap-2">
          <input type="hidden" name="id" value={id} />
          <input type="date" name="date" required className="input py-1.5 text-xs" aria-label="Escolher data" />
          <button className="btn px-3 py-1.5 text-xs">Salvar</button>
        </form>
      </div>
    </details>
  );
}
