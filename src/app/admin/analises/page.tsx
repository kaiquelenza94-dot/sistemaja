import { loadOwner } from "@/lib/dono";
import { AnalyticsView } from "@/components/Analytics";

export default async function AdminAnalises() {
  const { recs } = await loadOwner();
  return <AnalyticsView list={recs} groupLabel="plano" who="Assinantes" year={new Date().getFullYear()} />;
}
