import { createCanvas, loadImage } from 'canvas';

const SAMPLE_EDGE = 180;

function rounded(value) {
  return Math.round(Number(value) || 0);
}

/**
 * Reads image pixels without altering the source. Findings are deliberately
 * conservative: they are review signals, never automatic catalogue edits.
 */
export async function inspectImageBuffer(buffer) {
  const image = await loadImage(buffer);
  const width = rounded(image.width);
  const height = rounded(image.height);
  const scale = Math.min(1, SAMPLE_EDGE / Math.max(width, height));
  const sampleWidth = Math.max(1, rounded(width * scale));
  const sampleHeight = Math.max(1, rounded(height * scale));
  const canvas = createCanvas(sampleWidth, sampleHeight);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, sampleWidth, sampleHeight);
  const pixels = context.getImageData(0, 0, sampleWidth, sampleHeight).data;
  let left = sampleWidth;
  let right = -1;
  let top = sampleHeight;
  let bottom = -1;

  for (let y = 0; y < sampleHeight; y += 1) {
    for (let x = 0; x < sampleWidth; x += 1) {
      const index = (y * sampleWidth + x) * 4;
      const alpha = pixels[index + 3];
      const isForeground = alpha > 20 && (pixels[index] < 242 || pixels[index + 1] < 242 || pixels[index + 2] < 242);
      if (!isForeground) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }

  const hasForeground = right >= left && bottom >= top;
  const foregroundWidth = hasForeground ? right - left + 1 : 0;
  const foregroundHeight = hasForeground ? bottom - top + 1 : 0;
  const foregroundArea = foregroundWidth * foregroundHeight;
  const sampleArea = sampleWidth * sampleHeight;
  const touchesEdge = hasForeground && (left <= 1 || top <= 1 || right >= sampleWidth - 2 || bottom >= sampleHeight - 2);
  return {
    width,
    height,
    shortSide: Math.min(width, height),
    foregroundRatio: sampleArea ? foregroundArea / sampleArea : 0,
    touchesEdge,
    hasForeground,
  };
}

export function imageQualityFindings(metrics) {
  if (!metrics?.width || !metrics?.height) return [{ code: 'unreadable_image', recommendation: 'Replace with a valid verified source image before publication.' }];
  const findings = [];
  if (metrics.shortSide < 360) findings.push({ code: 'low_resolution', recommendation: 'Review against a verified higher-resolution manufacturer image; do not upscale as a replacement.' });
  if (metrics.hasForeground && metrics.foregroundRatio < 0.18) findings.push({ code: 'excessive_white_space', recommendation: 'Review the source crop; preserve the full product with balanced white margins.' });
  if (metrics.touchesEdge) findings.push({ code: 'possible_source_crop', recommendation: 'Check the original catalogue/source image for an incomplete extraction boundary.' });
  return findings;
}
