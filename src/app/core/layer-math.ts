import {
  AlignmentType,
  LayerItem,
  SelectionRect,
  SerializedProject,
  SvgLayerPayload,
} from './models';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export function getLayerBounds(layer: LayerItem): Bounds {
  const w = layer.naturalWidth * layer.scale;
  const h = layer.naturalHeight * layer.scale;
  const cx = layer.x + w / 2;
  const cy = layer.y + h / 2;

  if (!layer.rotation) {
    return { x: layer.x, y: layer.y, width: w, height: h, cx, cy };
  }

  const rad = (layer.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const rotW = w * cos + h * sin;
  const rotH = w * sin + h * cos;

  return {
    x: cx - rotW / 2,
    y: cy - rotH / 2,
    width: rotW,
    height: rotH,
    cx,
    cy,
  };
}

export function getCombinedBounds(layers: LayerItem[]): Bounds | null {
  if (layers.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const layer of layers) {
    const b = getLayerBounds(layer);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }

  const width = maxX - minX;
  const height = maxY - minY;
  return {
    x: minX,
    y: minY,
    width,
    height,
    cx: minX + width / 2,
    cy: minY + height / 2,
  };
}

export function rectsIntersect(a: SelectionRect, b: SelectionRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function getLayersInMarquee(
  layers: LayerItem[],
  marquee: SelectionRect,
): string[] {
  const normalized: SelectionRect = {
    x: marquee.width < 0 ? marquee.x + marquee.width : marquee.x,
    y: marquee.height < 0 ? marquee.y + marquee.height : marquee.y,
    width: Math.abs(marquee.width),
    height: Math.abs(marquee.height),
  };

  return layers
    .filter((layer) => layer.visible && !layer.locked)
    .filter((layer) => rectsIntersect(getLayerBounds(layer), normalized))
    .map((layer) => layer.id);
}

export function toggleLayerSelection(
  currentIds: string[],
  targetId: string,
  additive: boolean,
): string[] {
  if (!additive) {
    return [targetId];
  }
  if (currentIds.includes(targetId)) {
    return currentIds.filter((id) => id !== targetId);
  }
  return [...currentIds, targetId];
}

export function selectLayerRange(
  layersTopToBottom: LayerItem[],
  anchorId: string,
  targetId: string,
): string[] {
  const anchorIdx = layersTopToBottom.findIndex((l) => l.id === anchorId);
  const targetIdx = layersTopToBottom.findIndex((l) => l.id === targetId);
  if (anchorIdx === -1 || targetIdx === -1) return [targetId];
  const start = Math.min(anchorIdx, targetIdx);
  const end = Math.max(anchorIdx, targetIdx);
  return layersTopToBottom.slice(start, end + 1).map((l) => l.id);
}

export function alignLayers(
  layers: LayerItem[],
  selectedIds: string[],
  alignment: AlignmentType,
  canvasWidth: number,
  canvasHeight: number,
): LayerItem[] {
  const selected = layers.filter((l) => selectedIds.includes(l.id) && !l.locked);
  if (selected.length === 0) return layers;

  // Single layer aligns to canvas; multiple layers align to combined selection bounds
  const referenceBounds: Bounds =
    selected.length === 1
      ? {
          x: 0,
          y: 0,
          width: canvasWidth,
          height: canvasHeight,
          cx: canvasWidth / 2,
          cy: canvasHeight / 2,
        }
      : (getCombinedBounds(selected) as Bounds);

  const updates = new Map<string, { x: number; y: number }>();

  if (alignment === 'distribute-h' && selected.length >= 3) {
    const sorted = [...selected].sort(
      (a, b) => getLayerBounds(a).cx - getLayerBounds(b).cx,
    );
    const first = getLayerBounds(sorted[0]);
    const last = getLayerBounds(sorted[sorted.length - 1]);
    const totalW = sorted.reduce((sum, l) => sum + getLayerBounds(l).width, 0);
    const span = last.x + last.width - first.x;
    const gap = (span - totalW) / (sorted.length - 1);
    let cursor = first.x;
    for (const layer of sorted) {
      const b = getLayerBounds(layer);
      const dx = cursor - b.x;
      updates.set(layer.id, { x: layer.x + dx, y: layer.y });
      cursor += b.width + gap;
    }
  } else if (alignment === 'distribute-v' && selected.length >= 3) {
    const sorted = [...selected].sort(
      (a, b) => getLayerBounds(a).cy - getLayerBounds(b).cy,
    );
    const first = getLayerBounds(sorted[0]);
    const last = getLayerBounds(sorted[sorted.length - 1]);
    const totalH = sorted.reduce((sum, l) => sum + getLayerBounds(l).height, 0);
    const span = last.y + last.height - first.y;
    const gap = (span - totalH) / (sorted.length - 1);
    let cursor = first.y;
    for (const layer of sorted) {
      const b = getLayerBounds(layer);
      const dy = cursor - b.y;
      updates.set(layer.id, { x: layer.x, y: layer.y + dy });
      cursor += b.height + gap;
    }
  } else {
    for (const layer of selected) {
      const b = getLayerBounds(layer);
      let dx = 0;
      let dy = 0;

      switch (alignment) {
        case 'left':
          dx = referenceBounds.x - b.x;
          break;
        case 'center-h':
          dx = referenceBounds.cx - b.cx;
          break;
        case 'right':
          dx = referenceBounds.x + referenceBounds.width - (b.x + b.width);
          break;
        case 'top':
          dy = referenceBounds.y - b.y;
          break;
        case 'center-v':
          dy = referenceBounds.cy - b.cy;
          break;
        case 'bottom':
          dy = referenceBounds.y + referenceBounds.height - (b.y + b.height);
          break;
      }

      updates.set(layer.id, {
        x: Math.round(layer.x + dx),
        y: Math.round(layer.y + dy),
      });
    }
  }

  return layers.map((layer) => {
    const patch = updates.get(layer.id);
    return patch ? { ...layer, x: patch.x, y: patch.y } : layer;
  });
}

export function reorderLayer(
  layers: LayerItem[],
  fromIndex: number,
  toIndex: number,
): LayerItem[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= layers.length ||
    toIndex >= layers.length ||
    fromIndex === toIndex
  ) {
    return layers;
  }
  const copy = [...layers];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function moveLayersZOrder(
  layers: LayerItem[],
  selectedIds: string[],
  direction: 'front' | 'forward' | 'backward' | 'back',
): LayerItem[] {
  if (selectedIds.length === 0) return layers;
  const selectedSet = new Set(selectedIds);

  if (direction === 'front') {
    const rest = layers.filter((l) => !selectedSet.has(l.id));
    const sel = layers.filter((l) => selectedSet.has(l.id));
    return [...rest, ...sel];
  }

  if (direction === 'back') {
    const sel = layers.filter((l) => selectedSet.has(l.id));
    const rest = layers.filter((l) => !selectedSet.has(l.id));
    return [...sel, ...rest];
  }

  const copy = [...layers];
  if (direction === 'forward') {
    for (let i = copy.length - 2; i >= 0; i--) {
      if (selectedSet.has(copy[i].id) && !selectedSet.has(copy[i + 1].id)) {
        [copy[i], copy[i + 1]] = [copy[i + 1], copy[i]];
      }
    }
  } else {
    for (let i = 1; i < copy.length; i++) {
      if (selectedSet.has(copy[i].id) && !selectedSet.has(copy[i - 1].id)) {
        [copy[i], copy[i - 1]] = [copy[i - 1], copy[i]];
      }
    }
  }
  return copy;
}

export function fitDimensionsToCanvas(
  naturalWidth: number,
  naturalHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  fillRatio = 0.56,
): { scale: number; x: number; y: number } {
  const maxW = canvasWidth * fillRatio;
  const maxH = canvasHeight * fillRatio;
  const scale = Math.min(maxW / naturalWidth, maxH / naturalHeight, 1);
  const w = naturalWidth * scale;
  const h = naturalHeight * scale;
  return {
    scale: Number(scale.toFixed(4)),
    x: Math.round((canvasWidth - w) / 2),
    y: Math.round((canvasHeight - h) / 2),
  };
}

export function snapPosition(
  value: number,
  size: number,
  targets: number[],
  threshold = 8,
): { snapped: number; guide: number | null } {
  const center = value + size / 2;
  for (const target of targets) {
    if (Math.abs(center - target) <= threshold) {
      return { snapped: Math.round(target - size / 2), guide: target };
    }
    if (Math.abs(value - target) <= threshold) {
      return { snapped: Math.round(target), guide: target };
    }
    if (Math.abs(value + size - target) <= threshold) {
      return { snapped: Math.round(target - size), guide: target };
    }
  }
  return { snapped: Math.round(value), guide: null };
}

function escapeXml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function buildCompositeSvg(
  width: number,
  height: number,
  layers: SvgLayerPayload[],
  backgroundColor: string | null = null,
): string {
  const bgRect = backgroundColor
    ? `  <rect width="${width}" height="${height}" fill="${escapeXml(backgroundColor)}" />\n`
    : '';

  const nodes = layers
    .map((layer) => {
      const cx = layer.x + layer.width / 2;
      const cy = layer.y + layer.height / 2;
      const transforms: string[] = [];
      if (layer.rotation) {
        transforms.push(`rotate(${layer.rotation} ${cx.toFixed(2)} ${cy.toFixed(2)})`);
      }
      if (layer.flipX || layer.flipY) {
        const sx = layer.flipX ? -1 : 1;
        const sy = layer.flipY ? -1 : 1;
        transforms.push(
          `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) scale(${sx} ${sy}) translate(${(-cx).toFixed(2)} ${(-cy).toFixed(2)})`,
        );
      }
      const transformAttr =
        transforms.length > 0 ? ` transform="${transforms.join(' ')}"` : '';
      const opacityAttr =
        layer.opacity < 1 ? ` opacity="${layer.opacity.toFixed(3)}"` : '';

      return `  <g id="${escapeXml(layer.id)}" data-name="${escapeXml(layer.name)}"${opacityAttr}${transformAttr}>
    <image x="${layer.x.toFixed(2)}" y="${layer.y.toFixed(2)}" width="${layer.width.toFixed(2)}" height="${layer.height.toFixed(2)}" href="${escapeXml(layer.dataUrl)}" preserveAspectRatio="none" />
  </g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
${bgRect}${nodes}
</svg>`;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function isValidProjectPayload(raw: unknown): raw is SerializedProject {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<SerializedProject>;
  return (
    candidate.version === 1 &&
    candidate.app === 'ChromaCut Studio' &&
    typeof candidate.canvasWidth === 'number' &&
    typeof candidate.canvasHeight === 'number' &&
    Array.isArray(candidate.layers)
  );
}
