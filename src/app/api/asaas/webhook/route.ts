import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

type Event = {
  event: string;
  payment?: { id?: string; subscription?: string | null; externalReference?: string | null };
  subscription?: { id: string; externalReference?: string | null };
};

const STATUS: Record<string, string> = {
  PAYMENT_CONFIRMED: "active",
  PAYMENT_RECEIVED: "active",
  PAYMENT_OVERDUE: "overdue",
  SUBSCRIPTION_DELETED: "canceled",
  SUBSCRIPTION_INACTIVATED: "canceled",
};

/** Recebe avisos do Asaas e atualiza o status das assinaturas (plataforma e clientes finais). */
export async function POST(req: NextRequest) {
  const token = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!token || req.headers.get("asaas-access-token") !== token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const ev = (await req.json()) as Event;
  const status = STATUS[ev.event];
  const subId = ev.payment?.subscription || ev.subscription?.id || ev.payment?.id;
  if (!status || !subId) return NextResponse.json({ ok: true });

  const db = createAdminClient();
  const now = new Date().toISOString();
  await db.from("platform_subscriptions").update({ status, updated_at: now }).eq("asaas_subscription_id", subId);
  await db.from("client_subscriptions").update({ status, updated_at: now }).eq("asaas_subscription_id", subId);
  return NextResponse.json({ ok: true });
}
