// Turns a photo, uploaded file or pasted screenshot into a JPEG of a sensible size.
import { canvasToJpegBase64 } from '../src/lib/cloudReader.js';

const MAX_SIDE = 2400; // small print stays readable, uploads stay quick

/** Draws an <img> or <video> on a white canvas (screenshots can be transparent), scaled down if large. */
export function toCanvas(source, width, height) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Throws if the browser can't open the file as an image. */
export async function fileToBase64(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return canvasToJpegBase64(toCanvas(img, img.naturalWidth, img.naturalHeight), 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}
