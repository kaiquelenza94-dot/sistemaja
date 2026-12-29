import { teamPdf } from "@/lib/nutricao-arquivos";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  return teamPdf(slug, "admin", id, req);
}
