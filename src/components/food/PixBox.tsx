/* eslint-disable @next/next/no-img-element -- QR code em SVG gerado aqui, sem nada para otimizar */
import QRCode from "qrcode";
import { brl } from "@/lib/format";
import { svgDataUrl } from "@/lib/logo";
import { pixCode } from "@/lib/pix";
import type { FoodSettings } from "@/lib/restaurante";
import CopyButton from "@/components/CopyButton";

/** QR code e copia e cola do Pix com o valor exato. */
export default async function PixBox({ cfg, store, cents, txid }: { cfg: Pick<FoodSettings, "pix_key" | "pix_name" | "pix_city">; store: string; cents: number; txid: string }) {
  if (!cfg.pix_key || cents <= 0) return null;
  const code = pixCode({ key: cfg.pix_key, name: cfg.pix_name || store, city: cfg.pix_city || "BRASIL", cents, txid });
  const svg = await QRCode.toString(code, { type: "svg", margin: 1 });
  return <div className="card space-y-3 text-center"><h2 className="font-bold">Pague {brl(cents)} com Pix</h2><img src={svgDataUrl(svg)} alt="QR code do Pix" className="mx-auto w-48 rounded-xl bg-white p-2" /><CopyButton text={code} label="Copiar código Pix" className="btn w-full" /><p className="text-xs text-slate-500">Abra o app do banco, escolha Pix copia e cola e confira o nome {cfg.pix_name || store}. Depois de pagar, mostre o comprovante se a loja pedir.</p></div>;
}
