import { myPdf } from "@/lib/nutricao-arquivos";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return myPdf((await params).slug, req);
}
