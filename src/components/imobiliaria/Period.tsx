import { Field } from "@/components/clinica/bits";
export default function Period({ de, ate, today }: { de: string; ate: string; today: string }) {
  return <form className="card flex flex-wrap items-end gap-2 py-3"><Field label="De"><input type="date" name="de" defaultValue={de} className="input" /></Field><Field label="Até"><input type="date" name="ate" defaultValue={ate} className="input" /></Field><button className="btn-outline">Filtrar</button><a href={`?de=${today.slice(0, 7)}-01&ate=${today}`} className="btn-outline">Este mês</a><a href={`?de=${today.slice(0, 4)}-01-01&ate=${today}`} className="btn-outline">Este ano</a></form>;
}
