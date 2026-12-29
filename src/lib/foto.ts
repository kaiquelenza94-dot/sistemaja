"use client";
/** Diminui a foto do celular antes de enviar (e tira os dados de local). Se o navegador não conseguir, manda a original. */
export async function shrink(file: File, max = 1600): Promise<Blob> {
  try {
    const img = await createImageBitmap(file), k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return (await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85))) ?? file;
  } catch { return file; }
}
