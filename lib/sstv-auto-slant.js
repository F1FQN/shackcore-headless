'use strict';

/**
 * Estimation et correction du slant SSTV.
 * Le décalage est le même que le réglage manuel de l'interface :
 *   shift(y) = slant * ((2*y/(h-1)) - 1)
 * L'estimation recherche la pente qui maximise la continuité entre les
 * lignes voisines (les traits verticaux de l'image deviennent verticaux).
 */

const MAX_SLANT = 80;

function clampSlant(value) {
  return Math.max(-MAX_SLANT, Math.min(MAX_SLANT, Math.trunc(Number(value) || 0)));
}

function applySlant(rgb, width, height, slant) {
  const out = new Uint8Array(width * height * 3);
  const s = clampSlant(slant);
  for (let y = 0; y < height; y++) {
    const shift = Math.round(s * ((y / Math.max(1, height - 1)) * 2 - 1));
    for (let x = 0; x < width; x++) {
      const sx = x - shift;
      const di = (y * width + x) * 3;
      if (sx < 0 || sx >= width) {
        out[di] = 0; out[di + 1] = 0; out[di + 2] = 0;
      } else {
        const si = (y * width + sx) * 3;
        out[di] = rgb[si]; out[di + 1] = rgb[si + 1]; out[di + 2] = rgb[si + 2];
      }
    }
  }
  return out;
}

function estimateSlant(rgb, width, height, options = {}) {
  const w = Math.max(1, Math.trunc(Number(width) || 0));
  const h = Math.max(1, Math.trunc(Number(height) || 0));
  if (!rgb || !rgb.length || w < 8 || h < 8) return 0;
  const range = Math.max(0, Math.min(
    options.range !== undefined ? Math.trunc(Number(options.range) || 0) : MAX_SLANT,
    Math.floor(w / 4),
  ));
  if (!range) return 0;
  const step = 2;
  const gap = Math.max(4, Math.min(16, Math.round(h / 24)));
  const margin = Math.min(range, Math.floor(w / 4));
  const gray = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < w * h; i++, p += 3) {
    gray[i] = (rgb[p] * 77 + rgb[p + 1] * 150 + rgb[p + 2] * 29) >> 8;
  }
  const rowShift = (y, s) => Math.round(s * ((y / Math.max(1, h - 1)) * 2 - 1));
  const score = (s) => {
    let diff = 0;
    let count = 0;
    for (let y = 0; y < h - gap; y += step) {
      const y2 = y + gap;
      const sx1 = rowShift(y, s);
      const sx2 = rowShift(y2, s);
      for (let x = margin; x < w - margin; x += step) {
        const x1 = x - sx1;
        const x2 = x - sx2;
        if (x1 < 0 || x1 >= w || x2 < 0 || x2 >= w) continue;
        diff += Math.abs(gray[y * w + x1] - gray[y2 * w + x2]);
        count++;
      }
    }
    return count ? diff / count : Infinity;
  };

  const zero = score(0);
  let best = 0;
  let bestScore = zero;
  for (let s = -range; s <= range; s++) {
    if (s === 0) continue;
    const value = score(s);
    if (value < bestScore) {
      bestScore = value;
      best = s;
    }
  }
  // Un gain inférieur à 1,5 % est généralement du bruit de ligne ; on
  // laisse alors l'image droite pour ne pas dégrader le cliché.
  if (!Number.isFinite(bestScore) || !Number.isFinite(zero) || bestScore >= zero * 0.985) return 0;
  return best;
}

module.exports = { estimateSlant, applySlant, clampSlant, MAX_SLANT };
