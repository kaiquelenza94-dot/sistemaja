import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

/** O Caddy pergunta aqui antes de emitir HTTPS para um subdomínio: só libera se o sistema existir. */
export async function GET(req: NextRequest) {
  const domain = (req.nextUrl.searchParams.get("domain") || "").toLowerCase();
  const root = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "").toLowerCase();
  if (!root || !domain) return new NextResponse("no", { status: 403 });
  if (domain === root || domain === `www.${root}`) return new NextResponse("ok");
  if (!domain.endsWith(`.${root}`)) return new NextResponse("no", { status: 403 });
  const slug = domain.slice(0, -(root.length + 1));
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return new NextResponse("no", { status: 403 });
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
  const { data } = await supabase.from("systems").select("id").eq("slug", slug).eq("active", true).maybeSingle();
  return new NextResponse(data ? "ok" : "no", { status: data ? 200 : 403 });
}
