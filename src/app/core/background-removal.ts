import { AutoCutoutOptions, RgbColor } from './models';

/**
 * Perceptual color distance (weighted redmean approximation, 0..~765 normalized to 0..100 scale).
 * Superior to raw RGB Euclidean distance for white/gray shadows and studio backdrops.
 */
export function perceptualColorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  const weighted =
    (2 + rMean / 256) * dr * dr +
    4 * dg * dg +
    (2 + (255 - rMean) / 256) * db * db;
  // Max weighted sqrt ~ 764.8; normalize to 0..100
  return (Math.sqrt(weighted) / 764.8) * 100;
}

/**
 * Samples perimeter pixels of the image and clusters them into up to 4 dominant
 * background colors so subtle studio gradients or two-tone backdrops are captured cleanly.
 */
export function sampleBorderPalette(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): RgbColor[] {
  const samples: RgbColor[] = [];
  const stepX = Math.max(1, Math.floor(width / 40));
  const stepY = Math.max(1, Math.floor(height / 40));

  const pushSample = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] > 20) {
      samples.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
    }
  };

  for (let x = 0; x < width; x += stepX) {
    pushSample(x, 0);
    pushSample(x, height - 1);
  }
  for (let y = 0; y < height; y += stepY) {
    pushSample(0, y);
    pushSample(width - 1, y);
  }

  if (samples.length === 0) {
    return [{ r: 255, g: 255, b: 255 }];
  }

  // Greedy clustering with 8-unit perceptual radius
  const clusters: { r: number; g: number; b: number; count: number }[] = [];
  for (const s of samples) {
    let matched = false;
    for (const c of clusters) {
      const avgR = c.r / c.count;
      const avgG = c.g / c.count;
      const avgB = c.b / c.count;
      if (perceptualColorDistance(s.r, s.g, s.b, avgR, avgG, avgB) < 8) {
        c.r += s.r;
        c.g += s.g;
        c.b += s.b;
        c.count += 1;
        matched = true;
        break;
      }
    }
    if (!matched) {
      clusters.push({ r: s.r, g: s.g, b: s.b, count: 1 });
    }
  }

  clusters.sort((a, b) => b.count - a.count);
  return clusters.slice(0, 4).map((c) => ({
    r: Math.round(c.r / c.count),
    g: Math.round(c.g / c.count),
    b: Math.round(c.b / c.count),
  }));
}

function minPaletteDistance(
  r: number,
  g: number,
  b: number,
  palette: RgbColor[],
): number {
  let best = Infinity;
  for (const p of palette) {
    const d = perceptualColorDistance(r, g, b, p.r, p.g, p.b);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Automatic background removal from image edges + optional interior hole cutout,
 * edge feathering, and boundary color defringing. Returns a new Uint8ClampedArray.
 */
export function autoRemoveBackground(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  options: AutoCutoutOptions,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(srcData);
  const totalPixels = width * height;
  if (totalPixels === 0) return out;

  const palette = sampleBorderPalette(srcData, width, height);
  const tolerance = Math.max(1, options.tolerance);
  const visited = new Uint8Array(totalPixels);
  const isBackground = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (idx: number, neighborR?: number, neighborG?: number, neighborB?: number) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    const pIdx = idx * 4;
    if (srcData[pIdx + 3] <= 10) {
      isBackground[idx] = 1;
      queue[tail++] = idx;
      return;
    }

    const r = srcData[pIdx];
    const g = srcData[pIdx + 1];
    const b = srcData[pIdx + 2];
    const distToPalette = minPaletteDistance(r, g, b, palette);

    // Local gradient check prevents soft white subject highlights from leaking if bordered by crisp outline
    let passesLocal = true;
    if (neighborR !== undefined && neighborG !== undefined && neighborB !== undefined) {
      const stepDist = perceptualColorDistance(r, g, b, neighborR, neighborG, neighborB);
      passesLocal = stepDist <= Math.max(tolerance * 0.55, 7);
    }

    if (distToPalette <= tolerance && passesLocal) {
      isBackground[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed along all 4 perimeter edges
  for (let x = 0; x < width; x++) {
    tryEnqueue(x);
    tryEnqueue((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    tryEnqueue(y * width);
    tryEnqueue(y * width + (width - 1));
  }

  // BFS Flood fill
  while (head < tail) {
    const curr = queue[head++];
    const x = curr % width;
    const y = (curr - x) / width;
    const pIdx = curr * 4;
    const cr = srcData[pIdx];
    const cg = srcData[pIdx + 1];
    const cb = srcData[pIdx + 2];

    if (x > 0) tryEnqueue(curr - 1, cr, cg, cb);
    if (x < width - 1) tryEnqueue(curr + 1, cr, cg, cb);
    if (y > 0) tryEnqueue(curr - width, cr, cg, cb);
    if (y < height - 1) tryEnqueue(curr + width, cr, cg, cb);
  }

  // Optional interior holes (e.g. monstera leaf openings or handle loops matching dominant bg color)
  if (options.removeInteriorHoles) {
    const holeTol = Math.max(3, Math.min(tolerance * 0.42, 10));
    for (let i = 0; i < totalPixels; i++) {
      if (isBackground[i]) continue;
      const pIdx = i * 4;
      if (srcData[pIdx + 3] <= 10) continue;
      const dist = minPaletteDistance(
        srcData[pIdx],
        srcData[pIdx + 1],
        srcData[pIdx + 2],
        palette,
      );
      if (dist <= holeTol) {
        isBackground[i] = 1;
      }
    }
  }

  // Apply alpha cutout
  for (let i = 0; i < totalPixels; i++) {
    if (isBackground[i]) {
      out[i * 4 + 3] = 0;
    }
  }

  // Soft edge feathering + defringe halo cleanup
  if (options.feather > 0 || options.defringe) {
    applyEdgeRefinement(out, srcData, isBackground, width, height, palette, options);
  }

  return out;
}

function applyEdgeRefinement(
  out: Uint8ClampedArray,
  srcData: Uint8ClampedArray,
  isBackground: Uint8Array,
  width: number,
  height: number,
  palette: RgbColor[],
  options: AutoCutoutOptions,
): void {
  const featherRadius = Math.min(6, Math.max(0, Math.round(options.feather)));
  const totalPixels = width * height;
  const distToBg = new Uint8Array(totalPixels);
  distToBg.fill(255);

  const bfsQueue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  for (let i = 0; i < totalPixels; i++) {
    if (isBackground[i]) {
      distToBg[i] = 0;
      bfsQueue[tail++] = i;
    }
  }

  const maxDepth = Math.max(featherRadius, 2);
  while (head < tail) {
    const curr = bfsQueue[head++];
    const d = distToBg[curr];
    if (d >= maxDepth) continue;
    const x = curr % width;
    const y = (curr - x) / width;

    const neighbors = [
      x > 0 ? curr - 1 : -1,
      x < width - 1 ? curr + 1 : -1,
      y > 0 ? curr - width : -1,
      y < height - 1 ? curr + width : -1,
    ];

    for (let k = 0; k < 4; k++) {
      const n = neighbors[k];
      if (n !== -1 && distToBg[n] > d + 1) {
        distToBg[n] = d + 1;
        bfsQueue[tail++] = n;
      }
    }
  }

  for (let i = 0; i < totalPixels; i++) {
    const d = distToBg[i];
    if (d === 0 || d > maxDepth) continue;
    const pIdx = i * 4;
    const origAlpha = srcData[pIdx + 3];
    if (origAlpha === 0) continue;

    if (featherRadius > 0 && d <= featherRadius) {
      const colorDist = minPaletteDistance(
        srcData[pIdx],
        srcData[pIdx + 1],
        srcData[pIdx + 2],
        palette,
      );
      const proximityFactor = d / (featherRadius + 1);
      const colorFactor = Math.min(1, colorDist / Math.max(options.tolerance * 1.35, 1));
      const blendedFactor = Math.min(1, 0.45 * proximityFactor + 0.55 * colorFactor + 0.15);
      out[pIdx + 3] = Math.round(origAlpha * blendedFactor);
    }

    if (options.defringe && d <= 2 && out[pIdx + 3] > 0 && out[pIdx + 3] < 245) {
      // Shift edge pixel slightly away from dominant background tint to kill white/gray halos
      const bg = palette[0];
      const mix = 0.35;
      out[pIdx] = Math.max(0, Math.min(255, Math.round((out[pIdx] - bg.r * mix) / (1 - mix))));
      out[pIdx + 1] = Math.max(0, Math.min(255, Math.round((out[pIdx + 1] - bg.g * mix) / (1 - mix))));
      out[pIdx + 2] = Math.max(0, Math.min(255, Math.round((out[pIdx + 2] - bg.b * mix) / (1 - mix))));
    }
  }
}

export interface MagicWandOptions {
  tolerance: number;
  feather: number;
  contiguous: boolean;
}

/**
 * Removes background starting at clicked pixel (seedX, seedY).
 * Works on already-edited working RGBA data so multiple clicks refine the cutout incrementally.
 */
export function magicWandRemove(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  seedX: number,
  seedY: number,
  options: MagicWandOptions,
): Uint8ClampedArray {
  const sx = Math.max(0, Math.min(width - 1, Math.floor(seedX)));
  const sy = Math.max(0, Math.min(height - 1, Math.floor(seedY)));
  const out = new Uint8ClampedArray(rgba);
  const totalPixels = width * height;
  const seedIdx = sy * width + sx;
  const pSeed = seedIdx * 4;

  if (rgba[pSeed + 3] === 0) return out;

  const target: RgbColor = {
    r: rgba[pSeed],
    g: rgba[pSeed + 1],
    b: rgba[pSeed + 2],
  };

  const tol = Math.max(1, options.tolerance);
  const softLimit = tol + Math.max(0, options.feather) * 1.5;

  if (!options.contiguous) {
    for (let i = 0; i < totalPixels; i++) {
      const p = i * 4;
      if (out[p + 3] === 0) continue;
      const d = perceptualColorDistance(out[p], out[p + 1], out[p + 2], target.r, target.g, target.b);
      if (d <= tol) {
        out[p + 3] = 0;
      } else if (d <= softLimit && options.feather > 0) {
        const factor = (d - tol) / (softLimit - tol);
        out[p + 3] = Math.round(out[p + 3] * factor);
      }
    }
    return out;
  }

  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  visited[seedIdx] = 1;
  queue[tail++] = seedIdx;

  while (head < tail) {
    const curr = queue[head++];
    const p = curr * 4;
    const d = perceptualColorDistance(rgba[p], rgba[p + 1], rgba[p + 2], target.r, target.g, target.b);

    if (d <= tol) {
      out[p + 3] = 0;
    } else if (d <= softLimit && options.feather > 0) {
      const factor = (d - tol) / (softLimit - tol);
      out[p + 3] = Math.min(out[p + 3], Math.round(out[p + 3] * factor));
      continue;
    } else {
      continue;
    }

    const x = curr % width;
    const y = (curr - x) / width;

    if (x > 0 && !visited[curr - 1] && rgba[(curr - 1) * 4 + 3] > 0) {
      visited[curr - 1] = 1;
      queue[tail++] = curr - 1;
    }
    if (x < width - 1 && !visited[curr + 1] && rgba[(curr + 1) * 4 + 3] > 0) {
      visited[curr + 1] = 1;
      queue[tail++] = curr + 1;
    }
    if (y > 0 && !visited[curr - width] && rgba[(curr - width) * 4 + 3] > 0) {
      visited[curr - width] = 1;
      queue[tail++] = curr - width;
    }
    if (y < height - 1 && !visited[curr + width] && rgba[(curr + width) * 4 + 3] > 0) {
      visited[curr + width] = 1;
      queue[tail++] = curr + width;
    }
  }

  return out;
}

/**
 * Global Chroma / Color-Key cutout for a picked color.
 */
export function colorKeyRemove(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  target: RgbColor,
  tolerance: number,
  feather: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const totalPixels = width * height;
  const tol = Math.max(1, tolerance);
  const softLimit = tol + Math.max(0, feather) * 2;

  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    if (out[p + 3] === 0) continue;
    const d = perceptualColorDistance(out[p], out[p + 1], out[p + 2], target.r, target.g, target.b);
    if (d <= tol) {
      out[p + 3] = 0;
    } else if (d <= softLimit && feather > 0) {
      const factor = (d - tol) / (softLimit - tol);
      out[p + 3] = Math.round(out[p + 3] * factor);
    }
  }

  return out;
}

/**
 * Applies a circular brush stroke (erase or restore) along segment (x0,y0) -> (x1,y1).
 * Mutates `workingRgba` in-place for real-time 60fps painting.
 */
export function applyBrushStroke(
  workingRgba: Uint8ClampedArray,
  originalRgba: Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  hardness: number,
  mode: 'erase' | 'restore',
): void {
  const r = Math.max(1, radius);
  const rSq = r * r;
  const hard = Math.max(0, Math.min(1, hardness));

  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / Math.max(1, r * 0.25)));

  for (let s = 0; s <= steps; s++) {
    const t = steps === 0 ? 0 : s / steps;
    const cx = x0 + dx * t;
    const cy = y0 + dy * t;

    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(width - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(height - 1, Math.ceil(cy + r));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const pxDistSq = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (pxDistSq > rSq) continue;

        const normDist = Math.sqrt(pxDistSq) / r;
        let strength = 1;
        if (normDist > hard) {
          strength = 1 - (normDist - hard) / Math.max(0.001, 1 - hard);
        }

        const idx = (y * width + x) * 4;
        if (mode === 'erase') {
          const targetAlpha = Math.round(workingRgba[idx + 3] * (1 - strength));
          workingRgba[idx + 3] = Math.min(workingRgba[idx + 3], targetAlpha);
        } else {
          // Restore original RGB and blend alpha toward original alpha
          workingRgba[idx] = originalRgba[idx];
          workingRgba[idx + 1] = originalRgba[idx + 1];
          workingRgba[idx + 2] = originalRgba[idx + 2];
          const origA = originalRgba[idx + 3];
          const currA = workingRgba[idx + 3];
          workingRgba[idx + 3] = Math.round(currA + (origA - currA) * strength);
        }
      }
    }
  }
}

export function computeTransparentPercent(rgba: Uint8ClampedArray): number {
  const totalPixels = rgba.length / 4;
  if (totalPixels === 0) return 0;
  let transparent = 0;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 245) transparent++;
  }
  return Math.round((transparent / totalPixels) * 100);
}
