import { loadMember } from "@/lib/portal";
import { LoyaltyCard } from "@/components/MemberBits";

export default async function Fidelidade({ params }: PageProps<"/s/[slug]/fidelidade">) {
  const m = await loadMember((await params).slug, "/fidelidade");
  return (
    <div className="space-y-6">
      <LoyaltyCard {...m.loyalty} />
      <div className="card">
        <h2 className="font-bold text-slate-900">Como funciona</h2>
        <ul className="mt-2 space-y-1 text-sm text-slate-600">
          <li>✓ Cada atendimento realizado vale 1 selo.</li>
          <li>✓ Com {m.loyalty.every} selos você ganha: {m.loyalty.reward}.</li>
          <li>✓ Total de atendimentos realizados: <b className="text-slate-900">{m.done}</b>.</li>
        </ul>
      </div>
    </div>
  );
}
