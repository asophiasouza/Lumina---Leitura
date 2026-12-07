// Reads a cover's dominant tones (top and bottom thirds) for the Stories gradient.
// Works only on same-origin/data URLs — covers come through /api/covers for that reason.

export interface CoverPalette {
  from: string;
  to: string;
  text: string;
}

export const DEFAULT_PALETTE: CoverPalette = { from: "#3b2a78", to: "#211d3a", text: "#ffffff" };

type Rgb = [number, number, number];

const toHex = ([r, g, b]: Rgb) => `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
const luminance = ([r, g, b]: Rgb) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

function average(data: Uint8ClampedArray, width: number, rowStart: number, rowEnd: number): Rgb {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = rowStart; y < rowEnd; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 128) continue;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
  }
  return n ? [r / n, g / n, b / n] : [33, 29, 58];
}

// Pull muddy averages toward richer colour so the gradient reads as "the cover", not grey.
function enrich([r, g, b]: Rgb, factor: number): Rgb {
  const mean = (r + g + b) / 3;
  return [(mean + (r - mean) * 1.35) * factor, (mean + (g - mean) * 1.35) * factor, (mean + (b - mean) * 1.35) * factor];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("cover load failed"));
    img.src = src;
  });
}

export async function extractPalette(dataUrl: string): Promise<CoverPalette> {
  const img = await loadImage(dataUrl);
  const width = 24, height = 36;
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return DEFAULT_PALETTE;
  ctx.drawImage(img, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  const top = enrich(average(data, width, 0, Math.floor(height / 3)), 0.92);
  const bottom = enrich(average(data, width, Math.ceil((height * 2) / 3), height), 0.7);
  const mid: Rgb = [(top[0] + bottom[0]) / 2, (top[1] + bottom[1]) / 2, (top[2] + bottom[2]) / 2];
  return { from: toHex(top), to: toHex(bottom), text: luminance(mid) > 0.62 ? "#1a1726" : "#ffffff" };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
