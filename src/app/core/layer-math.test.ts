import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alignLayers,
  buildCompositeSvg,
  fitDimensionsToCanvas,
  formatBytes,
  getCombinedBounds,
  getLayerBounds,
  getLayersInMarquee,
  moveLayersZOrder,
  reorderLayer,
  selectLayerRange,
  snapPosition,
  toggleLayerSelection,
} from './layer-math';
import { LayerItem } from './models';

function makeLayer(overrides: Partial<LayerItem> = {}): LayerItem {
  return {
    id: 'l1',
    name: 'Layer 1',
    x: 0,
    y: 0,
    naturalWidth: 200,
    naturalHeight: 100,
    scale: 1,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    flipX: false,
    flipY: false,
    blendMode: 'source-over',
    backgroundRemoved: false,
    transparentPercent: 0,
    thumbnailUrl: '',
    ...overrides,
  };
}

test('getLayerBounds computes unrotated and rotated bounding boxes', () => {
  const unrotated = makeLayer({ x: 10, y: 20, naturalWidth: 100, naturalHeight: 50, scale: 2 });
  const b1 = getLayerBounds(unrotated);
  assert.deepEqual(b1, { x: 10, y: 20, width: 200, height: 100, cx: 110, cy: 70 });

  const rotated90 = makeLayer({ x: 0, y: 0, naturalWidth: 100, naturalHeight: 40, scale: 1, rotation: 90 });
  const b2 = getLayerBounds(rotated90);
  assert.ok(Math.abs(b2.width - 40) < 0.01);
  assert.ok(Math.abs(b2.height - 100) < 0.01);
  assert.equal(b2.cx, 50);
  assert.equal(b2.cy, 20);
});

test('getCombinedBounds spans multiple layers accurately', () => {
  const l1 = makeLayer({ id: 'l1', x: 50, y: 50, naturalWidth: 100, naturalHeight: 100 });
  const l2 = makeLayer({ id: 'l2', x: 200, y: 120, naturalWidth: 100, naturalHeight: 80 });
  const combined = getCombinedBounds([l1, l2]);
  assert.deepEqual(combined, { x: 50, y: 50, width: 250, height: 150, cx: 175, cy: 125 });
  assert.equal(getCombinedBounds([]), null);
});

test('multi-layer selection: toggle, range, and marquee intersection', () => {
  let selected = toggleLayerSelection([], 'l1', false);
  assert.deepEqual(selected, ['l1']);

  selected = toggleLayerSelection(selected, 'l2', true);
  assert.deepEqual(selected, ['l1', 'l2']);

  selected = toggleLayerSelection(selected, 'l1', true);
  assert.deepEqual(selected, ['l2']);

  const stack = [makeLayer({ id: 'a' }), makeLayer({ id: 'b' }), makeLayer({ id: 'c' }), makeLayer({ id: 'd' })];
  assert.deepEqual(selectLayerRange(stack, 'c', 'a'), ['a', 'b', 'c']);

  const canvasLayers = [
    makeLayer({ id: 'l1', x: 10, y: 10, naturalWidth: 50, naturalHeight: 50 }),
    makeLayer({ id: 'l2', x: 100, y: 100, naturalWidth: 60, naturalHeight: 60 }),
    makeLayer({ id: 'l3', x: 500, y: 500, naturalWidth: 50, naturalHeight: 50 }),
    makeLayer({ id: 'l4', x: 20, y: 20, naturalWidth: 50, naturalHeight: 50, locked: true }),
  ];
  // Negative width/height marquee (dragged bottom-right to top-left)
  const hits = getLayersInMarquee(canvasLayers, { x: 120, y: 120, width: -115, height: -115 });
  assert.deepEqual(hits, ['l1', 'l2']);
});

test('alignLayers aligns multiple layers to combined selection and single layer to canvas', () => {
  const l1 = makeLayer({ id: 'l1', x: 20, y: 40, naturalWidth: 100, naturalHeight: 100 });
  const l2 = makeLayer({ id: 'l2', x: 300, y: 200, naturalWidth: 200, naturalHeight: 100 });

  const alignedLeft = alignLayers([l1, l2], ['l1', 'l2'], 'left', 1000, 1000);
  assert.equal(alignedLeft[0].x, 20);
  assert.equal(alignedLeft[1].x, 20);

  const singleCenter = alignLayers([l1, l2], ['l1'], 'center-h', 1000, 1000);
  assert.equal(singleCenter[0].x, 450);
  assert.equal(singleCenter[1].x, 300);
});

test('reorderLayer and moveLayersZOrder maintain z-order integrity', () => {
  const layers = [makeLayer({ id: 'a' }), makeLayer({ id: 'b' }), makeLayer({ id: 'c' })];
  assert.deepEqual(
    reorderLayer(layers, 0, 2).map((l) => l.id),
    ['b', 'c', 'a'],
  );
  assert.deepEqual(
    moveLayersZOrder(layers, ['a'], 'front').map((l) => l.id),
    ['b', 'c', 'a'],
  );
  assert.deepEqual(
    moveLayersZOrder(layers, ['c'], 'backward').map((l) => l.id),
    ['a', 'c', 'b'],
  );
});

test('fitDimensionsToCanvas, snapPosition, buildCompositeSvg, and formatBytes', () => {
  const fit = fitDimensionsToCanvas(2000, 1000, 1000, 1000, 0.5);
  assert.equal(fit.scale, 0.25);
  assert.equal(fit.x, 250);
  assert.equal(fit.y, 375);

  const snap = snapPosition(447, 100, [500], 8);
  assert.equal(snap.snapped, 450);
  assert.equal(snap.guide, 500);

  const svg = buildCompositeSvg(800, 600, [
    {
      id: 'layer-1',
      name: 'Sneaker & Shoe',
      x: 100,
      y: 50,
      width: 300,
      height: 300,
      rotation: 15,
      opacity: 0.9,
      flipX: true,
      flipY: false,
      dataUrl: 'data:image/png;base64,AAA',
    },
  ]);
  assert.ok(svg.includes('width="800" height="600"'));
  assert.ok(svg.includes('Sneaker &amp; Shoe'));
  assert.ok(svg.includes('rotate(15'));

  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
});
