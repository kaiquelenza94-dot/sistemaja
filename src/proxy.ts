import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const ROOT = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000").toLowerCase();

/** Descobre o sistema pelo endereço: barbearia.sistemaja.com.br -> "barbearia". */
function tenantFromHost(host: string): string | null {
  const h = host.toLowerCase();
  if (h === ROOT || h === `www.${ROOT}`) return null;
  if (h.endsWith(`.${ROOT}`)) {
    const sub = h.slice(0, -(ROOT.length + 1));
    return sub && !sub.includes(".") && sub !== "www" ? sub : null;
  }
  // Vercel preview ou domínio desconhecido: trata como raiz
  return null;
}

export async function proxy(request: NextRequest) {
  const host = request.headers.get("host") || "";
  const tenant = tenantFromHost(host);
  const url = request.nextUrl.clone();

  const requestHeaders = new Headers(request.headers);
  // Rotas compartilhadas que valem em qualquer endereço (login por link, nova senha)
  const shared = url.pathname.startsWith("/auth/") || url.pathname === "/redefinir-senha";
  if (tenant && !shared && !url.pathname.startsWith("/s/") && !url.pathname.startsWith("/api/")) {
    requestHeaders.set("x-tenant-host", tenant);
    url.pathname = `/s/${tenant}${url.pathname === "/" ? "" : url.pathname}`;
  } else {
    requestHeaders.delete("x-tenant-host");
  }
  const rewrite = requestHeaders.has("x-tenant-host");
  const build = () => (rewrite
    ? NextResponse.rewrite(url, { request: { headers: requestHeaders } })
    : NextResponse.next({ request: { headers: requestHeaders } }));
  let response = build();

  // Renova a sessão do Supabase
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(toSet) {
          // A página deste mesmo pedido já precisa enxergar a sessão nova
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          requestHeaders.set("cookie", request.cookies.toString());
          response = build();
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4|webm|vtt)$).*)"],
};
