import Diary from "@/components/nutricao/Diary";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/diario">) {
  return <Diary slug={(await params).slug} sp={await searchParams} />;
}
