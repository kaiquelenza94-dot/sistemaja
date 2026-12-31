const LARGO = ["00110", "10001", "01001", "11000", "00101", "10100", "01100", "00011", "10010", "01010"];

/** Código de barras de boleto (Intercalado 2 de 5): posição e largura de cada barra. Vazio se não tiver 44 números. */
export function barras(codigo: string) {
  if (!/^\d{44}$/.test(codigo)) return null;
  const lista: [number, number][] = [];
  let x = 0;
  const poe = (preta: boolean, w: number) => { if (preta) lista.push([x, w]); x += w; };
  for (const p of [true, false, true, false]) poe(p, 1);
  for (let i = 0; i < 44; i += 2) for (let k = 0; k < 5; k++) { poe(true, LARGO[+codigo[i]][k] === "1" ? 3 : 1); poe(false, LARGO[+codigo[i + 1]][k] === "1" ? 3 : 1); }
  poe(true, 3); poe(false, 1); poe(true, 1);
  return { barras: lista, largura: x };
}
