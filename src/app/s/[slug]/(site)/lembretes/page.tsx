import { RemindersPage } from "@/components/nutricao/fase2/Reminders";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/lembretes">) {
  return <RemindersPage slug={(await params).slug} sp={await searchParams} />;
}
