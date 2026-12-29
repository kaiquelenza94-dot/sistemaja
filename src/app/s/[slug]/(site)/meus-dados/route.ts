import { myData } from "@/lib/nutricao-arquivos";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  return myData((await params).slug);
}
