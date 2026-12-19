import { loadOwner } from "@/lib/dono";
import { MonthReport, parseMonth } from "@/components/Analytics";

export default async function AdminRelatorios({ searchParams }: PageProps<"/admin/relatorios">) {
  const { mes } = await searchParams;
  const { recs, rows } = await loadOwner();
  const { year, month } = parseMonth(mes);
  return <MonthReport list={recs} names={rows.map((r) => r.profiles?.full_name || r.email)} year={year} month={month} basePath="/admin/relatorios" groupLabel="Plano" />;
}
