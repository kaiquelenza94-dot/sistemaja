import { panelIcon } from "@/lib/atalho";

export function GET(req: Request) {
  return panelIcon("painel", req);
}
