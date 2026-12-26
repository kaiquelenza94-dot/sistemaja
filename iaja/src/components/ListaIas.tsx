import type { IaPublica } from "@/lib/ia/catalogo";

export function ListaIas({ ias }: { ias: IaPublica[] }) {
  const familias = [...new Set(ias.map((i) => i.familia))];
  return (
    <div className="grid" style={{ "--w": "300px" } as React.CSSProperties}>
      {familias.map((f) => <div className="card" key={f}><h3>{f}</h3><div className="chips">{ias.filter((i) => i.familia === f).map((i) => <span key={i.id}>{i.nome}</span>)}</div></div>)}
    </div>
  );
}
