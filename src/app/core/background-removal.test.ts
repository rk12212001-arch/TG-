import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBrushStroke,
  autoRemoveBackground,
  colorKeyRemove,
  computeTransparentPercent,
  magicWandRemove,
  perceptualColorDistance,
  sampleBorderPalette,
} from './background-removal';

function createSolidImage(width: number, height: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = a;
  }
  return buf;
}

function paintBox(
  buf: Uint8ClampedArray,
  imgW: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  r: number,
  g: number,
  b: number,
): void {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const i = (y * imgW + x) * 4;
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = 255;
    }
  }
}

test('perceptualColorDistance returns 0 for identical colors and ~100 for black vs white', () => {
  assert.equal(perceptualColorDistance(120, 45, 200, 120, 45, 200), 0);
  const bw = perceptualColorDistance(0, 0, 0, 255, 255, 255);
  assert.ok(bw > 95 && bw <= 100.1);
});

test('autoRemoveBackground removes white backdrop while preserving colored centered subject and enclosed holes optionally', () => {
  // 20x20 white canvas with a crimson ring (outer 12x12, inner 4x4 white hole)
  const img = createSolidImage(20, 20, 255, 255, 255);
  paintBox(img, 20, 4, 4, 12, 12, 200, 30, 40);
  paintBox(img, 20, 8, 8, 4, 4, 255, 255, 255);

  const palette = sampleBorderPalette(img, 20, 20);
  assert.deepEqual(palette[0], { r: 255, g: 255, b: 255 });

  // With removeInteriorHoles: false -> perimeter white removed, center hole kept
  const keepHole = autoRemoveBackground(img, 20, 20, {
    tolerance: 25,
    feather: 0,
    removeInteriorHoles: false,
    defringe: false,
  });
  assert.equal(keepHole[3], 0); // (0,0) corner removed
  assert.equal(keepHole[(5 * 20 + 5) * 4 + 3], 255); // subject preserved
  assert.equal(keepHole[(9 * 20 + 9) * 4 + 3], 255); // enclosed hole kept

  // With removeInteriorHoles: true -> center hole also removed
  const removeHole = autoRemoveBackground(img, 20, 20, {
    tolerance: 25,
    feather: 0,
    removeInteriorHoles: true,
    defringe: false,
  });
  assert.equal(removeHole[3], 0);
  assert.equal(removeHole[(5 * 20 + 5) * 4 + 3], 255);
  assert.equal(removeHole[(9 * 20 + 9) * 4 + 3], 0);
  assert.ok(computeTransparentPercent(removeHole) > 60);
});

test('magicWandRemove supports contiguous and non-contiguous modes', () => {
  const img = createSolidImage(10, 10, 240, 240, 240);
  paintBox(img, 10, 2, 2, 6, 6, 20, 100, 200);
  paintBox(img, 10, 4, 4, 2, 2, 240, 240, 240); // isolated interior island

  const contiguous = magicWandRemove(img, 10, 10, 0, 0, {
    tolerance: 15,
    feather: 0,
    contiguous: true,
  });
  assert.equal(contiguous[3], 0); // outer removed
  assert.equal(contiguous[(4 * 10 + 4) * 4 + 3], 255); // isolated island kept

  const global = magicWandRemove(img, 10, 10, 0, 0, {
    tolerance: 15,
    feather: 0,
    contiguous: false,
  });
  assert.equal(global[(4 * 10 + 4) * 4 + 3], 0); // isolated island also removed
});

test('colorKeyRemove cuts green screen and applyBrushStroke erases and restores cleanly', () => {
  const img = createSolidImage(12, 12, 0, 215, 40);
  paintBox(img, 12, 3, 3, 6, 6, 40, 40, 40);

  const keyed = colorKeyRemove(img, 12, 12, { r: 0, g: 215, b: 40 }, 22, 0);
  assert.equal(keyed[3], 0);
  assert.equal(keyed[(5 * 12 + 5) * 4 + 3], 255);

  // Erase center pixel with brush
  applyBrushStroke(keyed, img, 12, 12, 5, 5, 5, 5, 2, 1, 'erase');
  assert.equal(keyed[(5 * 12 + 5) * 4 + 3], 0);

  // Restore center pixel with brush
  applyBrushStroke(keyed, img, 12, 12, 5, 5, 5, 5, 2, 1, 'restore');
  assert.equal(keyed[(5 * 12 + 5) * 4 + 3], 255);
  assert.equal(keyed[(5 * 12 + 5) * 4], 40);
});
