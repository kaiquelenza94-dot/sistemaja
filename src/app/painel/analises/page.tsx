import { loadSubscriber, clientRecs } from "@/lib/assinante";
import { AnalyticsView } from "@/components/Analytics";

export default async function AnalisesPage() {
  const { products, clients } = await loadSubscriber();
  return <AnalyticsView list={clientRecs(products, clients)} groupLabel="sistema" who="Clientes" year={new Date().getFullYear()} />;
}
