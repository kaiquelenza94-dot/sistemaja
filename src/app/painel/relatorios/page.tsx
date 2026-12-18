import { loadSubscriber, clientRecs } from "@/lib/assinante";
import { MonthReport, parseMonth } from "@/components/Analytics";

export default async function RelatoriosPage({ searchParams }: PageProps<"/painel/relatorios">) {
  const { mes } = await searchParams;
  const { products, clients } = await loadSubscriber();
  const { year, month } = parseMonth(mes);
  return <MonthReport list={clientRecs(products, clients)} names={clients.map((c) => c.name)} year={year} month={month} basePath="/painel/relatorios" groupLabel="Sistema" />;
}
