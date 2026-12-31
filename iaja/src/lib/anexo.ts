import "server-only";
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Foto } from "@/lib/ia/texto";

/** O que fica guardado na mensagem. Foto vai para o armazenamento; de PDF e texto fica só o que está escrito. */
export type Anexo = { tipo: "anexo"; nome: string; formato: "imagem" | "texto"; arquivo?: string; texto?: string };
export type Lido = { nome: string; foto?: Foto; texto?: string };

/** Letras de arquivo que cada pedido leva para a IA, somando a conversa. É a base da reserva. */
export const LETRAS = 30000;
export const FOTOS = 2;
const PASTA = "startia-anexos";
const MB = 1024 * 1024;

const mimeDaFoto = (d: Buffer) =>
  d.subarray(0, 3).toString("hex") === "ffd8ff" ? "image/jpeg" : d.subarray(0, 4).toString("hex") === "89504e47" ? "image/png"
    : d.subarray(0, 4).toString() === "RIFF" && d.subarray(8, 12).toString() === "WEBP" ? "image/webp" : null;

/** Confere pelo conteúdo, não pelo nome. Devolve um texto quando não dá para usar. */
export async function lerAnexo(a: unknown): Promise<Lido | string> {
  const { nome: n, dados } = (a ?? {}) as { nome?: unknown; dados?: unknown };
  if (typeof n !== "string" || typeof dados !== "string") return "Não consegui ler o anexo. Tente de novo.";
  const nome = n.replace(/[\u0000-\u001f]/g, "").trim().slice(-80) || "arquivo", d = Buffer.from(dados, "base64");
  if (!d.length) return "Esse arquivo está vazio.";
  if (d.length > 6 * MB) return "Arquivo muito grande. O máximo é 6 MB.";
  const mime = mimeDaFoto(d);
  if (mime) return d.length > 4 * MB ? "Foto muito grande. O máximo é 4 MB." : { nome, foto: { mime, dados } };
  let texto: string;
  if (d.subarray(0, 1024).includes("%PDF-")) {
    try {
      const { extractText } = await import("unpdf");
      texto = (await extractText(new Uint8Array(d), { mergePages: true })).text.trim();
    } catch { return "Não consegui abrir esse PDF. Ele pode ter senha ou estar com defeito."; }
    if (!texto) return "Esse PDF não tem texto, só imagem. Tire uma foto da página e anexe a foto.";
  } else {
    try { texto = new TextDecoder("utf-8", { fatal: true }).decode(d).trim(); } catch { texto = ""; }
    if (!texto || texto.includes("\u0000")) return "Esse tipo de arquivo não funciona aqui. Anexe foto, PDF ou texto.";
  }
  // O banco não aceita a letra nula, e alguns PDFs trazem
  texto = texto.replaceAll("\u0000", "");
  return { nome, texto: texto.length > LETRAS - 100 ? `${texto.slice(0, LETRAS - 100)}\n[O arquivo continua, mas só o começo foi lido.]` : texto };
}

export async function guardarAnexo(dono: string, a: Lido): Promise<Anexo> {
  if (!a.foto) return { tipo: "anexo", nome: a.nome, formato: "texto", texto: a.texto };
  const s = createAdminClient().storage, arquivo = `${dono}/${randomUUID()}.${a.foto.mime.slice(6)}`;
  const enviar = () => s.from(PASTA).upload(arquivo, Buffer.from(a.foto!.dados, "base64"), { contentType: a.foto!.mime });
  let { error } = await enviar();
  // A pasta fechada nasce no primeiro anexo
  if (error && /not found/i.test(error.message)) { await s.createBucket(PASTA, { public: false }); ({ error } = await enviar()); }
  if (error) throw new Error(`anexo: ${error.message}`);
  return { tipo: "anexo", nome: a.nome, formato: "imagem", arquivo };
}

export async function baixarFoto(arquivo: string): Promise<Foto | null> {
  const { data } = await createAdminClient().storage.from(PASTA).download(arquivo);
  if (!data) return null;
  const d = Buffer.from(await data.arrayBuffer()), mime = mimeDaFoto(d);
  return mime && { mime, dados: d.toString("base64") };
}

/** Endereços que valem por uma hora, só para quem abriu a conversa. */
export async function verFotos(arquivos: string[]): Promise<Map<string, string>> {
  if (!arquivos.length) return new Map();
  const { data } = await createAdminClient().storage.from(PASTA).createSignedUrls(arquivos, 3600);
  return new Map((data ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl]] : [])));
}

export async function apagarFotos(arquivos: string[]) {
  if (arquivos.length) await createAdminClient().storage.from(PASTA).remove(arquivos);
}
