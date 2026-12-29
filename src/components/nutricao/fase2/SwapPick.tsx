"use client";
import { useRouter } from "next/navigation";
import type { Food } from "@/lib/nutricao";
import AddFood from "../AddFood";

export default function SwapPick({ systemId, here, recent }: { systemId: string; here: string; recent: Food[] }) {
  const router = useRouter();
  return <AddFood systemId={systemId} title="Qual alimento trocar" label="Escolher alimento" recent={recent} closeOnPick pick={(f, i) => router.push(`${here}?f=${f.id}&g=${i.g}`)} />;
}
