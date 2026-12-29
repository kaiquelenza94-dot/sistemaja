"use client";
/** Lê código de barras de um quadro da câmera ou de uma foto. Usa o leitor do navegador; onde não existe (iPhone), um em JavaScript. */
export type Read = (src: HTMLVideoElement | ImageBitmap) => Promise<string | null>;
type Native = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> };
const FORMATS = ["ean_13", "ean_8", "upc_a", "itf"];
export async function reader(): Promise<Read> {
  const B = (globalThis as { BarcodeDetector?: { new (o: { formats: string[] }): Native; getSupportedFormats: () => Promise<string[]> } }).BarcodeDetector;
  if (B && (await B.getSupportedFormats().catch((): string[] => [])).includes("ean_13")) { const d = new B({ formats: FORMATS }); return async (s) => { const r = await d.detect(s).catch(() => []); return r[0]?.rawValue.replace(/\D/g, "") || null; }; }
  const Z = await import("@zxing/library"), r = new Z.MultiFormatReader(), c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  r.setHints(new Map<number, unknown>([[Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A]], [Z.DecodeHintType.TRY_HARDER, true]]) as never);
  return async (s) => {
    const [w, h] = s instanceof HTMLVideoElement ? [s.videoWidth, s.videoHeight] : [s.width, s.height];
    if (!w || !h) return null;
    const k = Math.min(1, 1000 / w); c.width = Math.round(w * k); c.height = Math.round(h * k); g.drawImage(s, 0, 0, c.width, c.height);
    const px = g.getImageData(0, 0, c.width, c.height).data, gray = new Uint8ClampedArray(c.width * c.height);
    for (let i = 0; i < gray.length; i++) gray[i] = (px[i * 4] * 306 + px[i * 4 + 1] * 601 + px[i * 4 + 2] * 117) >> 10;
    try { return r.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(gray, c.width, c.height)))).getText(); } catch { return null; } finally { r.reset(); }
  };
}
