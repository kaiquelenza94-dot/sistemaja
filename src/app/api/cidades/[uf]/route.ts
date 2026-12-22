import { CITIES } from "@/lib/lugar";

/** Cidades de um estado, para as sugestões do campo Cidade. */
export async function GET(_: Request, { params }: RouteContext<"/api/cidades/[uf]">) {
  const list = CITIES[(await params).uf.toUpperCase()];
  return Response.json(list ?? [], { status: list ? 200 : 404, headers: { "cache-control": "public, max-age=604800" } });
}
