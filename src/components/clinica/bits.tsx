/** Peças pequenas repetidas nas telas da clínica. */
export const Hidden = ({ v }: { v: Record<string, string | number | null | undefined> }) => <>{Object.entries(v).map(([k, x]) => <input key={k} type="hidden" name={k} value={x ?? ""} />)}</>;
export const Kpis = ({ items }: { items: [string, string, string?][] }) => (
  <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${items.length === 3 ? "lg:grid-cols-3" : "xl:grid-cols-4"}`}>{items.map(([l, v, h]) => <div key={l} className="card p-4 sm:p-5"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900">{v}</p>{h && <p className="text-xs text-slate-400">{h}</p>}</div>)}</div>
);
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="p-6 text-center text-sm text-slate-500">{children}</p>;
export const Field = ({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) => <label className={`block ${className}`}><span className="label">{label}</span>{children}</label>;
export const small = "rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50";
