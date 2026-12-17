import {
  computed,
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  applyBrushStroke,
  autoRemoveBackground,
  colorKeyRemove,
  computeTransparentPercent,
  magicWandRemove,
} from '../core/background-removal';
import {
  alignLayers,
  buildCompositeSvg,
  fitDimensionsToCanvas,
  getCombinedBounds,
  getLayerBounds,
  isValidProjectPayload,
  moveLayersZOrder,
  reorderLayer,
  selectLayerRange,
  toggleLayerSelection,
} from '../core/layer-math';
import { computeViewportFitZoom } from '../core/pwa-utils';
import {
  AlignmentType,
  AutoCutoutOptions,
  BackdropMode,
  BlendMode,
  CANVAS_PRESETS,
  ExportFormat,
  ExportScope,
  LayerItem,
  RgbColor,
  SAMPLE_ASSETS,
  SampleAsset,
  SerializedProject,
  SerializedProjectLayer,
  SvgLayerPayload,
  ToolMode,
} from '../core/models';

interface LayerBuffers {
  originalCanvas: HTMLCanvasElement;
  workingCanvas: HTMLCanvasElement;
  originalRgba: Uint8ClampedArray;
  workingImageData: ImageData;
}

interface HistorySnapshot {
  layers: LayerItem[];
  selectedIds: string[];
  canvasWidth: number;
  canvasHeight: number;
  pixelSnapshots: Map<string, Uint8ClampedArray>;
}

@Injectable({ providedIn: 'root' })
export class StudioState {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly buffers = new Map<string, LayerBuffers>();
  private readonly undoStack: HistorySnapshot[] = [];
  private readonly redoStack: HistorySnapshot[] = [];
  private lastAnchorLayerId: string | null = null;
  private notificationTimer: ReturnType<typeof setTimeout> | null = null;

  readonly layers = signal<LayerItem[]>([]);
  readonly selectedLayerIds = signal<string[]>([]);
  readonly activeTool = signal<ToolMode>('select');
  readonly canvasWidth = signal<number>(1080);
  readonly canvasHeight = signal<number>(1080);
  readonly canvasPresetId = signal<string>('square');
  readonly backdropMode = signal<BackdropMode>('checker-light');
  readonly backdropColor = signal<string>('#0f172a');
  readonly zoom = signal<number>(0.56);

  readonly cutoutOptions = signal<AutoCutoutOptions>({
    tolerance: 20,
    feather: 2,
    removeInteriorHoles: false,
    defringe: true,
  });

  readonly wandContiguous = signal<boolean>(true);
  readonly brushSize = signal<number>(32);
  readonly brushHardness = signal<number>(0.75);
  readonly pickedColor = signal<RgbColor>({ r: 255, g: 255, b: 255 });

  readonly isExportModalOpen = signal<boolean>(false);
  readonly isProcessing = signal<boolean>(false);
  readonly renderTick = signal<number>(0);
  readonly statusMessage = signal<string | null>(null);
  readonly canUndo = signal<boolean>(false);
  readonly canRedo = signal<boolean>(false);

  readonly layersTopToBottom = computed(() => [...this.layers()].reverse());

  readonly selectedLayers = computed(() => {
    const ids = new Set(this.selectedLayerIds());
    return this.layers().filter((l) => ids.has(l.id));
  });

  readonly primarySelectedLayer = computed(() => {
    const sel = this.selectedLayers();
    return sel.length > 0 ? sel[sel.length - 1] : null;
  });

  readonly selectionBounds = computed(() =>
    getCombinedBounds(this.selectedLayers().filter((l) => l.visible)),
  );

  readonly presets = CANVAS_PRESETS;
  readonly sampleAssets = SAMPLE_ASSETS;

  constructor() {
    if (this.isBrowser) {
      this.fitZoomToViewport();
    }
  }

  getLayerWorkingCanvas(layerId: string): HTMLCanvasElement | null {
    return this.buffers.get(layerId)?.workingCanvas ?? null;
  }

  notify(message: string): void {
    this.statusMessage.set(message);
    if (this.notificationTimer) {
      clearTimeout(this.notificationTimer);
    }
    this.notificationTimer = setTimeout(() => {
      this.statusMessage.set(null);
    }, 3200);
  }

  setCanvasPreset(presetId: string): void {
    const preset = this.presets.find((p) => p.id === presetId);
    if (!preset) return;
    this.pushHistory();
    this.canvasPresetId.set(preset.id);
    this.canvasWidth.set(preset.width);
    this.canvasHeight.set(preset.height);
    this.fitZoomToViewport();
    this.notify(`Canvas set to ${preset.width} × ${preset.height} px`);
  }

  setCustomCanvasSize(width: number, height: number): void {
    const w = Math.max(100, Math.min(4096, Math.round(width)));
    const h = Math.max(100, Math.min(4096, Math.round(height)));
    this.pushHistory();
    this.canvasPresetId.set('custom');
    this.canvasWidth.set(w);
    this.canvasHeight.set(h);
    this.fitZoomToViewport();
  }

  fitCanvasToLayers(): void {
    const allBounds = getCombinedBounds(this.layers().filter((l) => l.visible));
    if (!allBounds) return;
    this.pushHistory();
    const pad = 40;
    const newW = Math.max(120, Math.round(allBounds.width + pad * 2));
    const newH = Math.max(120, Math.round(allBounds.height + pad * 2));
    const dx = Math.round(pad - allBounds.x);
    const dy = Math.round(pad - allBounds.y);

    this.layers.update((list) =>
      list.map((l) => ({ ...l, x: l.x + dx, y: l.y + dy })),
    );
    this.canvasPresetId.set('custom');
    this.canvasWidth.set(newW);
    this.canvasHeight.set(newH);
    this.fitZoomToViewport();
    this.notify(`Canvas fitted to ${newW} × ${newH} px`);
  }

  fitZoomToViewport(): void {
    const vw = this.isBrowser ? window.innerWidth : 1440;
    const vh = this.isBrowser ? window.innerHeight : 900;
    this.zoom.set(
      computeViewportFitZoom(this.canvasWidth(), this.canvasHeight(), vw, vh),
    );
  }

  setZoom(val: number): void {
    this.zoom.set(Number(Math.max(0.15, Math.min(2.5, val)).toFixed(2)));
  }

  setTool(tool: ToolMode): void {
    this.activeTool.set(tool);
  }

  setBackdrop(mode: BackdropMode, customColor?: string): void {
    this.backdropMode.set(mode);
    if (customColor) {
      this.backdropColor.set(customColor);
    }
  }

  selectLayer(id: string, additive = false, shiftRange = false): void {
    if (shiftRange && this.lastAnchorLayerId) {
      const ids = selectLayerRange(
        this.layersTopToBottom(),
        this.lastAnchorLayerId,
        id,
      );
      this.selectedLayerIds.set(ids);
      return;
    }
    this.lastAnchorLayerId = id;
    this.selectedLayerIds.set(
      toggleLayerSelection(this.selectedLayerIds(), id, additive),
    );
  }

  setSelectedIds(ids: string[]): void {
    this.selectedLayerIds.set(ids);
    if (ids.length > 0) {
      this.lastAnchorLayerId = ids[ids.length - 1];
    }
  }

  selectAllLayers(): void {
    this.selectedLayerIds.set(
      this.layers()
        .filter((l) => !l.locked)
        .map((l) => l.id),
    );
  }

  clearSelection(): void {
    this.selectedLayerIds.set([]);
  }

  async addSampleAsset(
    asset: SampleAsset,
    dropPos?: { x: number; y: number },
    autoCutout = false,
  ): Promise<void> {
    if (!this.isBrowser) return;
    this.isProcessing.set(true);
    try {
      const img = await this.loadHtmlImage(asset.src);
      this.createLayerFromImage(img, asset.name, dropPos, autoCutout);
    } catch {
      this.notify(`Could not load ${asset.name}`);
    } finally {
      this.isProcessing.set(false);
    }
  }

  async loadStarterComposition(): Promise<void> {
    if (!this.isBrowser) return;
    this.isProcessing.set(true);
    try {
      const [monstera, sneaker, camera] = await Promise.all([
        this.loadHtmlImage(this.sampleAssets[2].src),
        this.loadHtmlImage(this.sampleAssets[0].src),
        this.loadHtmlImage(this.sampleAssets[1].src),
      ]);

      this.pushHistory();
      this.createLayerFromImage(
        monstera,
        'Monstera Plant',
        { x: 300, y: 310 },
        true,
        false,
        { tolerance: 20, feather: 2, removeInteriorHoles: true, defringe: true },
      );
      this.createLayerFromImage(
        camera,
        'Rangefinder Camera',
        { x: 760, y: 690 },
        true,
        false,
        { tolerance: 18, feather: 2, removeInteriorHoles: false, defringe: true },
      );
      this.createLayerFromImage(
        sneaker,
        'Coral Sneaker',
        { x: 540, y: 630 },
        true,
        false,
        { tolerance: 16, feather: 2, removeInteriorHoles: false, defringe: true },
      );

      // Select top two layers to showcase multi-layer select immediately
      const current = this.layers();
      if (current.length >= 2) {
        this.selectedLayerIds.set([
          current[current.length - 2].id,
          current[current.length - 1].id,
        ]);
      }
      this.notify('Loaded 3 transparent layers — drag, select, or refine cutouts');
    } catch {
      this.notify('Failed to load starter composition');
    } finally {
      this.isProcessing.set(false);
    }
  }

  async handleFiles(
    files: FileList | File[],
    dropPos?: { x: number; y: number },
  ): Promise<void> {
    if (!this.isBrowser) return;
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    this.isProcessing.set(true);
    let addedCount = 0;

    try {
      for (let i = 0; i < fileArray.length; i++) {
        const file = fileArray[i];
        if (file.name.endsWith('.json') || file.type === 'application/json') {
          const text = await file.text();
          await this.importProjectJson(text);
          continue;
        }
        if (!file.type.startsWith('image/')) continue;

        const dataUrl = await this.readFileAsDataUrl(file);
        const img = await this.loadHtmlImage(dataUrl);
        const cleanName = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Layer';
        const offsetPos = dropPos
          ? { x: dropPos.x + i * 28, y: dropPos.y + i * 28 }
          : undefined;
        this.createLayerFromImage(img, cleanName, offsetPos, false);
        addedCount++;
      }
      if (addedCount > 0) {
        this.notify(
          addedCount === 1
            ? 'Added 1 image layer'
            : `Added ${addedCount} image layers`,
        );
      }
    } catch {
      this.notify('Failed to read one or more dropped files');
    } finally {
      this.isProcessing.set(false);
    }
  }

  private createLayerFromImage(
    img: HTMLImageElement,
    name: string,
    centerPos?: { x: number; y: number },
    runAutoCutout = false,
    recordHistory = true,
    overrideCutoutOpts?: AutoCutoutOptions,
  ): LayerItem {
    if (recordHistory) {
      this.pushHistory();
    }

    // Cap working pixel buffer to 1800px max dimension for snappy client-side editing
    const maxDim = 1800;
    const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * ratio));
    const h = Math.max(1, Math.round(img.naturalHeight * ratio));

    const originalCanvas = document.createElement('canvas');
    originalCanvas.width = w;
    originalCanvas.height = h;
    const origCtx = originalCanvas.getContext('2d', { willReadFrequently: true })!;
    origCtx.drawImage(img, 0, 0, w, h);
    const origImageData = origCtx.getImageData(0, 0, w, h);
    const originalRgba = new Uint8ClampedArray(origImageData.data);

    const workingCanvas = document.createElement('canvas');
    workingCanvas.width = w;
    workingCanvas.height = h;
    const workCtx = workingCanvas.getContext('2d', { willReadFrequently: true })!;
    workCtx.drawImage(originalCanvas, 0, 0);
    const workingImageData = workCtx.getImageData(0, 0, w, h);

    let backgroundRemoved = false;
    const effectiveOpts = overrideCutoutOpts ?? this.cutoutOptions();
    if (runAutoCutout) {
      const processed = autoRemoveBackground(originalRgba, w, h, effectiveOpts);
      workingImageData.data.set(processed);
      workCtx.putImageData(workingImageData, 0, 0);
      backgroundRemoved = true;
    }

    const id = `layer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.buffers.set(id, {
      originalCanvas,
      workingCanvas,
      originalRgba,
      workingImageData,
    });

    const fit = fitDimensionsToCanvas(
      w,
      h,
      this.canvasWidth(),
      this.canvasHeight(),
      0.52,
    );

    const x = centerPos
      ? Math.round(centerPos.x - (w * fit.scale) / 2)
      : fit.x;
    const y = centerPos
      ? Math.round(centerPos.y - (h * fit.scale) / 2)
      : fit.y;

    const item: LayerItem = {
      id,
      name,
      x,
      y,
      naturalWidth: w,
      naturalHeight: h,
      scale: fit.scale,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      flipX: false,
      flipY: false,
      blendMode: 'source-over',
      backgroundRemoved,
      transparentPercent: computeTransparentPercent(workingImageData.data),
      thumbnailUrl: this.makeThumbnail(workingCanvas),
      lastCutoutOptions: runAutoCutout ? { ...this.cutoutOptions() } : undefined,
    };

    this.layers.update((list) => [...list, item]);
    this.selectedLayerIds.set([id]);
    this.lastAnchorLayerId = id;
    this.bumpRenderTick();
    return item;
  }

  removeBackgroundOnSelected(customOpts?: AutoCutoutOptions): void {
    if (!this.isBrowser) return;
    const targetIds = this.selectedLayers()
      .filter((l) => !l.locked)
      .map((l) => l.id);
    if (targetIds.length === 0) {
      this.notify('Select at least one unlocked layer first');
      return;
    }

    const opts = customOpts ?? this.cutoutOptions();
    this.pushHistory();
    this.isProcessing.set(true);

    try {
      const updatedStats = new Map<string, { pct: number; thumb: string }>();

      for (const id of targetIds) {
        const buf = this.buffers.get(id);
        if (!buf) continue;
        const w = buf.workingCanvas.width;
        const h = buf.workingCanvas.height;
        const nextPixels = autoRemoveBackground(buf.originalRgba, w, h, opts);
        buf.workingImageData.data.set(nextPixels);
        const ctx = buf.workingCanvas.getContext('2d', { willReadFrequently: true })!;
        ctx.putImageData(buf.workingImageData, 0, 0);

        updatedStats.set(id, {
          pct: computeTransparentPercent(nextPixels),
          thumb: this.makeThumbnail(buf.workingCanvas),
        });
      }

      this.layers.update((list) =>
        list.map((l) => {
          const stat = updatedStats.get(l.id);
          if (!stat) return l;
          return {
            ...l,
            backgroundRemoved: true,
            transparentPercent: stat.pct,
            thumbnailUrl: stat.thumb,
            lastCutoutOptions: { ...opts },
          };
        }),
      );

      this.bumpRenderTick();
      this.notify(
        targetIds.length === 1
          ? 'Background removed cleanly'
          : `Background removed on ${targetIds.length} layers`,
      );
    } finally {
      this.isProcessing.set(false);
    }
  }

  applyColorKeyOnSelected(color: RgbColor): void {
    if (!this.isBrowser) return;
    const targetIds = this.selectedLayers()
      .filter((l) => !l.locked)
      .map((l) => l.id);
    if (targetIds.length === 0) return;

    const opts = this.cutoutOptions();
    this.pushHistory();

    const updatedStats = new Map<string, { pct: number; thumb: string }>();
    for (const id of targetIds) {
      const buf = this.buffers.get(id);
      if (!buf) continue;
      const w = buf.workingCanvas.width;
      const h = buf.workingCanvas.height;
      const next = colorKeyRemove(
        buf.workingImageData.data,
        w,
        h,
        color,
        opts.tolerance,
        opts.feather,
      );
      buf.workingImageData.data.set(next);
      const ctx = buf.workingCanvas.getContext('2d', { willReadFrequently: true })!;
      ctx.putImageData(buf.workingImageData, 0, 0);
      updatedStats.set(id, {
        pct: computeTransparentPercent(next),
        thumb: this.makeThumbnail(buf.workingCanvas),
      });
    }

    this.layers.update((list) =>
      list.map((l) => {
        const stat = updatedStats.get(l.id);
        return stat
          ? {
              ...l,
              backgroundRemoved: true,
              transparentPercent: stat.pct,
              thumbnailUrl: stat.thumb,
            }
          : l;
      }),
    );
    this.bumpRenderTick();
    this.notify('Removed picked color from selection');
  }

  restoreOriginalOnSelected(): void {
    if (!this.isBrowser) return;
    const targetIds = this.selectedLayers()
      .filter((l) => !l.locked)
      .map((l) => l.id);
    if (targetIds.length === 0) return;

    this.pushHistory();
    const updatedStats = new Map<string, { pct: number; thumb: string }>();

    for (const id of targetIds) {
      const buf = this.buffers.get(id);
      if (!buf) continue;
      buf.workingImageData.data.set(buf.originalRgba);
      const ctx = buf.workingCanvas.getContext('2d', { willReadFrequently: true })!;
      ctx.putImageData(buf.workingImageData, 0, 0);
      updatedStats.set(id, {
        pct: computeTransparentPercent(buf.originalRgba),
        thumb: this.makeThumbnail(buf.workingCanvas),
      });
    }

    this.layers.update((list) =>
      list.map((l) => {
        const stat = updatedStats.get(l.id);
        return stat
          ? {
              ...l,
              backgroundRemoved: false,
              transparentPercent: stat.pct,
              thumbnailUrl: stat.thumb,
            }
          : l;
      }),
    );
    this.bumpRenderTick();
    this.notify('Restored original image pixels');
  }

  applyMagicWandAtLayerPoint(layerId: string, localX: number, localY: number): void {
    const buf = this.buffers.get(layerId);
    const layer = this.layers().find((l) => l.id === layerId);
    if (!buf || !layer || layer.locked) return;

    this.pushHistory();
    const w = buf.workingCanvas.width;
    const h = buf.workingCanvas.height;
    const opts = this.cutoutOptions();
    const next = magicWandRemove(buf.workingImageData.data, w, h, localX, localY, {
      tolerance: opts.tolerance,
      feather: opts.feather,
      contiguous: this.wandContiguous(),
    });
    buf.workingImageData.data.set(next);
    const ctx = buf.workingCanvas.getContext('2d', { willReadFrequently: true })!;
    ctx.putImageData(buf.workingImageData, 0, 0);

    const pct = computeTransparentPercent(next);
    const thumb = this.makeThumbnail(buf.workingCanvas);
    this.layers.update((list) =>
      list.map((l) =>
        l.id === layerId
          ? {
              ...l,
              backgroundRemoved: pct > 0,
              transparentPercent: pct,
              thumbnailUrl: thumb,
            }
          : l,
      ),
    );
    this.bumpRenderTick();
  }

  pickColorAtLayerPoint(layerId: string, localX: number, localY: number): void {
    const buf = this.buffers.get(layerId);
    if (!buf) return;
    const w = buf.workingCanvas.width;
    const h = buf.workingCanvas.height;
    const x = Math.max(0, Math.min(w - 1, Math.floor(localX)));
    const y = Math.max(0, Math.min(h - 1, Math.floor(localY)));
    const idx = (y * w + x) * 4;
    const d = buf.workingImageData.data;
    const picked: RgbColor = { r: d[idx], g: d[idx + 1], b: d[idx + 2] };
    this.pickedColor.set(picked);
    this.notify(`Picked RGB(${picked.r}, ${picked.g}, ${picked.b})`);
  }

  beginBrushStroke(layerId: string): boolean {
    const layer = this.layers().find((l) => l.id === layerId);
    if (!layer || layer.locked) return false;
    this.pushHistory();
    return true;
  }

  paintBrushSegment(
    layerId: string,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    mode: 'erase' | 'restore',
  ): void {
    const buf = this.buffers.get(layerId);
    const layer = this.layers().find((l) => l.id === layerId);
    if (!buf || !layer || layer.locked) return;

    const w = buf.workingCanvas.width;
    const h = buf.workingCanvas.height;
    // Scale brush radius from canvas coordinates into image pixel coordinates
    const pixelRadius = Math.max(1, this.brushSize() / Math.max(0.1, layer.scale) / 2);

    applyBrushStroke(
      buf.workingImageData.data,
      buf.originalRgba,
      w,
      h,
      x0,
      y0,
      x1,
      y1,
      pixelRadius,
      this.brushHardness(),
      mode,
    );

    const ctx = buf.workingCanvas.getContext('2d', { willReadFrequently: true })!;
    ctx.putImageData(buf.workingImageData, 0, 0);
    this.bumpRenderTick();
  }

  endBrushStroke(layerId: string): void {
    const buf = this.buffers.get(layerId);
    if (!buf) return;
    const pct = computeTransparentPercent(buf.workingImageData.data);
    const thumb = this.makeThumbnail(buf.workingCanvas);
    this.layers.update((list) =>
      list.map((l) =>
        l.id === layerId
          ? {
              ...l,
              backgroundRemoved: pct > 0,
              transparentPercent: pct,
              thumbnailUrl: thumb,
            }
          : l,
      ),
    );
  }

  commitTransformSnapshot(): void {
    this.pushHistory();
  }

  updateLayerTransforms(
    updates: Map<string, Partial<LayerItem>>,
  ): void {
    this.layers.update((list) =>
      list.map((l) => {
        const patch = updates.get(l.id);
        return patch ? { ...l, ...patch } : l;
      }),
    );
    this.bumpRenderTick();
  }

  patchSelectedLayers(patch: Partial<LayerItem>, recordHistory = false): void {
    const ids = new Set(this.selectedLayerIds());
    if (ids.size === 0) return;
    if (recordHistory) this.pushHistory();
    this.layers.update((list) =>
      list.map((l) => (ids.has(l.id) ? { ...l, ...patch } : l)),
    );
    this.bumpRenderTick();
  }

  alignSelected(alignment: AlignmentType): void {
    if (this.selectedLayerIds().length === 0) return;
    this.pushHistory();
    this.layers.update((list) =>
      alignLayers(
        list,
        this.selectedLayerIds(),
        alignment,
        this.canvasWidth(),
        this.canvasHeight(),
      ),
    );
    this.bumpRenderTick();
  }

  reorderLayerTopToBottom(fromTopIdx: number, toTopIdx: number): void {
    const total = this.layers().length;
    const fromBottom = total - 1 - fromTopIdx;
    const toBottom = total - 1 - toTopIdx;
    if (fromBottom === toBottom) return;
    this.pushHistory();
    this.layers.update((list) => reorderLayer(list, fromBottom, toBottom));
    this.bumpRenderTick();
  }

  moveSelectedZOrder(direction: 'front' | 'forward' | 'backward' | 'back'): void {
    if (this.selectedLayerIds().length === 0) return;
    this.pushHistory();
    this.layers.update((list) =>
      moveLayersZOrder(list, this.selectedLayerIds(), direction),
    );
    this.bumpRenderTick();
  }

  toggleVisibility(id: string): void {
    this.pushHistory();
    this.layers.update((list) =>
      list.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)),
    );
    this.bumpRenderTick();
  }

  toggleSelectedVisibility(): void {
    const sel = this.selectedLayers();
    if (sel.length === 0) return;
    const allVisible = sel.every((l) => l.visible);
    this.patchSelectedLayers({ visible: !allVisible }, true);
  }

  toggleLock(id: string): void {
    this.pushHistory();
    this.layers.update((list) =>
      list.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l)),
    );
  }

  renameLayer(id: string, name: string): void {
    const trimmed = name.trim();
    if (!trimmed) return;
    this.layers.update((list) =>
      list.map((l) => (l.id === id ? { ...l, name: trimmed } : l)),
    );
  }

  duplicateSelectedLayers(): void {
    if (!this.isBrowser) return;
    const sel = this.selectedLayers();
    if (sel.length === 0) return;
    this.pushHistory();

    const newIds: string[] = [];
    const additions: LayerItem[] = [];

    for (const layer of sel) {
      const srcBuf = this.buffers.get(layer.id);
      if (!srcBuf) continue;
      const w = srcBuf.workingCanvas.width;
      const h = srcBuf.workingCanvas.height;

      const origCanvas = document.createElement('canvas');
      origCanvas.width = w;
      origCanvas.height = h;
      origCanvas.getContext('2d')!.drawImage(srcBuf.originalCanvas, 0, 0);

      const workCanvas = document.createElement('canvas');
      workCanvas.width = w;
      workCanvas.height = h;
      const workCtx = workCanvas.getContext('2d', { willReadFrequently: true })!;
      workCtx.drawImage(srcBuf.workingCanvas, 0, 0);

      const newId = `layer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      this.buffers.set(newId, {
        originalCanvas: origCanvas,
        workingCanvas: workCanvas,
        originalRgba: new Uint8ClampedArray(srcBuf.originalRgba),
        workingImageData: workCtx.getImageData(0, 0, w, h),
      });

      newIds.push(newId);
      additions.push({
        ...layer,
        id: newId,
        name: `${layer.name} Copy`,
        x: layer.x + 28,
        y: layer.y + 28,
      });
    }

    this.layers.update((list) => [...list, ...additions]);
    this.selectedLayerIds.set(newIds);
    this.bumpRenderTick();
    this.notify(
      additions.length === 1
        ? 'Duplicated 1 layer'
        : `Duplicated ${additions.length} layers`,
    );
  }

  deleteSelectedLayers(): void {
    const ids = new Set(this.selectedLayerIds());
    if (ids.size === 0) return;
    this.pushHistory();
    this.layers.update((list) => list.filter((l) => !ids.has(l.id)));
    this.selectedLayerIds.set([]);
    this.bumpRenderTick();
    this.notify(`Deleted ${ids.size} layer${ids.size > 1 ? 's' : ''}`);
  }

  clearAllLayers(): void {
    if (this.layers().length === 0) return;
    this.pushHistory();
    this.layers.set([]);
    this.selectedLayerIds.set([]);
    this.bumpRenderTick();
  }

  setBlendModeOnSelected(blendMode: BlendMode): void {
    this.patchSelectedLayers({ blendMode }, true);
  }

  flipSelected(axis: 'x' | 'y'): void {
    const sel = this.selectedLayers();
    if (sel.length === 0) return;
    this.pushHistory();
    const ids = new Set(sel.map((s) => s.id));
    this.layers.update((list) =>
      list.map((l) => {
        if (!ids.has(l.id)) return l;
        return axis === 'x' ? { ...l, flipX: !l.flipX } : { ...l, flipY: !l.flipY };
      }),
    );
    this.bumpRenderTick();
  }

  resetSelectedTransforms(): void {
    const sel = this.selectedLayers();
    if (sel.length === 0) return;
    this.pushHistory();
    const ids = new Set(sel.map((s) => s.id));
    this.layers.update((list) =>
      list.map((l) => {
        if (!ids.has(l.id)) return l;
        const fit = fitDimensionsToCanvas(
          l.naturalWidth,
          l.naturalHeight,
          this.canvasWidth(),
          this.canvasHeight(),
          0.52,
        );
        return {
          ...l,
          scale: fit.scale,
          x: fit.x,
          y: fit.y,
          rotation: 0,
          flipX: false,
          flipY: false,
          opacity: 1,
          blendMode: 'source-over',
        };
      }),
    );
    this.bumpRenderTick();
  }

  undo(): void {
    const snap = this.undoStack.pop();
    if (!snap) return;
    this.redoStack.push(this.captureSnapshot());
    this.restoreSnapshot(snap);
    this.updateHistoryFlags();
  }

  redo(): void {
    const snap = this.redoStack.pop();
    if (!snap) return;
    this.undoStack.push(this.captureSnapshot());
    this.restoreSnapshot(snap);
    this.updateHistoryFlags();
  }

  private pushHistory(): void {
    this.undoStack.push(this.captureSnapshot());
    if (this.undoStack.length > 25) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
    this.updateHistoryFlags();
  }

  private captureSnapshot(): HistorySnapshot {
    const pixelSnapshots = new Map<string, Uint8ClampedArray>();
    for (const l of this.layers()) {
      const buf = this.buffers.get(l.id);
      if (buf) {
        pixelSnapshots.set(l.id, new Uint8ClampedArray(buf.workingImageData.data));
      }
    }
    return {
      layers: this.layers().map((l) => ({ ...l })),
      selectedIds: [...this.selectedLayerIds()],
      canvasWidth: this.canvasWidth(),
      canvasHeight: this.canvasHeight(),
      pixelSnapshots,
    };
  }

  private restoreSnapshot(snap: HistorySnapshot): void {
    for (const l of snap.layers) {
      const buf = this.buffers.get(l.id);
      const px = snap.pixelSnapshots.get(l.id);
      if (buf && px) {
        buf.workingImageData.data.set(px);
        const ctx = buf.workingCanvas.getContext('2d', { willReadFrequently: true })!;
        ctx.putImageData(buf.workingImageData, 0, 0);
      }
    }
    this.layers.set(snap.layers);
    this.selectedLayerIds.set(snap.selectedIds);
    this.canvasWidth.set(snap.canvasWidth);
    this.canvasHeight.set(snap.canvasHeight);
    this.bumpRenderTick();
  }

  private updateHistoryFlags(): void {
    this.canUndo.set(this.undoStack.length > 0);
    this.canRedo.set(this.redoStack.length > 0);
  }

  /**
   * Renders composite (full canvas or selected layers bounds) into an offscreen canvas.
   */
  renderCompositeCanvas(options: {
    scope: ExportScope;
    scale: number;
    matteColor: string | null;
  }): { canvas: HTMLCanvasElement; width: number; height: number } {
    const targetLayers =
      options.scope === 'selected' && this.selectedLayers().length > 0
        ? this.selectedLayers().filter((l) => l.visible)
        : this.layers().filter((l) => l.visible);

    let outW = this.canvasWidth();
    let outH = this.canvasHeight();
    let offsetX = 0;
    let offsetY = 0;

    if (options.scope === 'selected' && targetLayers.length > 0) {
      const bounds = getCombinedBounds(targetLayers);
      if (bounds) {
        outW = Math.max(1, Math.round(bounds.width));
        outH = Math.max(1, Math.round(bounds.height));
        offsetX = -bounds.x;
        offsetY = -bounds.y;
      }
    }

    const scaledW = Math.max(1, Math.round(outW * options.scale));
    const scaledH = Math.max(1, Math.round(outH * options.scale));

    const canvas = document.createElement('canvas');
    canvas.width = scaledW;
    canvas.height = scaledH;
    const ctx = canvas.getContext('2d')!;

    if (options.matteColor) {
      ctx.fillStyle = options.matteColor;
      ctx.fillRect(0, 0, scaledW, scaledH);
    }

    ctx.save();
    ctx.scale(options.scale, options.scale);
    ctx.translate(offsetX, offsetY);

    for (const layer of targetLayers) {
      const workCanvas = this.getLayerWorkingCanvas(layer.id);
      if (!workCanvas) continue;
      const drawW = layer.naturalWidth * layer.scale;
      const drawH = layer.naturalHeight * layer.scale;
      const cx = layer.x + drawW / 2;
      const cy = layer.y + drawH / 2;

      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blendMode;
      ctx.translate(cx, cy);
      if (layer.rotation) {
        ctx.rotate((layer.rotation * Math.PI) / 180);
      }
      ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
      ctx.drawImage(workCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }

    ctx.restore();
    return { canvas, width: scaledW, height: scaledH };
  }

  async generateExportBlob(options: {
    format: ExportFormat;
    scope: ExportScope;
    scale: number;
    quality: number;
    matteColor: string;
  }): Promise<{ blob: Blob; previewUrl: string; width: number; height: number }> {
    if (options.format === 'json') {
      const project = this.serializeProject();
      const jsonStr = JSON.stringify(project, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const { canvas, width, height } = this.renderCompositeCanvas({
        scope: 'canvas',
        scale: 0.4,
        matteColor: null,
      });
      return {
        blob,
        previewUrl: canvas.toDataURL('image/png'),
        width,
        height,
      };
    }

    if (options.format === 'svg') {
      const targetLayers =
        options.scope === 'selected' && this.selectedLayers().length > 0
          ? this.selectedLayers().filter((l) => l.visible)
          : this.layers().filter((l) => l.visible);

      let outW = this.canvasWidth();
      let outH = this.canvasHeight();
      let offsetX = 0;
      let offsetY = 0;

      if (options.scope === 'selected' && targetLayers.length > 0) {
        const bounds = getCombinedBounds(targetLayers);
        if (bounds) {
          outW = Math.max(1, Math.round(bounds.width));
          outH = Math.max(1, Math.round(bounds.height));
          offsetX = -bounds.x;
          offsetY = -bounds.y;
        }
      }

      const payloads: SvgLayerPayload[] = [];
      for (const layer of targetLayers) {
        const wc = this.getLayerWorkingCanvas(layer.id);
        if (!wc) continue;
        payloads.push({
          id: layer.id,
          name: layer.name,
          x: (layer.x + offsetX) * options.scale,
          y: (layer.y + offsetY) * options.scale,
          width: layer.naturalWidth * layer.scale * options.scale,
          height: layer.naturalHeight * layer.scale * options.scale,
          rotation: layer.rotation,
          opacity: layer.opacity,
          flipX: layer.flipX,
          flipY: layer.flipY,
          dataUrl: wc.toDataURL('image/png'),
        });
      }

      const scaledW = Math.round(outW * options.scale);
      const scaledH = Math.round(outH * options.scale);
      const svgText = buildCompositeSvg(scaledW, scaledH, payloads, null);
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const { canvas } = this.renderCompositeCanvas({
        scope: options.scope,
        scale: Math.min(1, 500 / Math.max(outW, outH)),
        matteColor: null,
      });
      return {
        blob,
        previewUrl: canvas.toDataURL('image/png'),
        width: scaledW,
        height: scaledH,
      };
    }

    const useMatte = options.format === 'jpeg' ? options.matteColor : null;
    const { canvas, width, height } = this.renderCompositeCanvas({
      scope: options.scope,
      scale: options.scale,
      matteColor: useMatte,
    });

    const mime =
      options.format === 'webp'
        ? 'image/webp'
        : options.format === 'jpeg'
          ? 'image/jpeg'
          : 'image/png';

    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob(
        (b) => resolve(b ?? new Blob()),
        mime,
        options.format === 'png' ? undefined : options.quality,
      );
    });

    return {
      blob,
      previewUrl: canvas.toDataURL(mime, options.quality),
      width,
      height,
    };
  }

  async downloadExport(options: {
    format: ExportFormat;
    scope: ExportScope;
    scale: number;
    quality: number;
    matteColor: string;
    filename: string;
  }): Promise<void> {
    if (!this.isBrowser) return;
    const { blob } = await this.generateExportBlob(options);
    const ext = options.format === 'json' ? 'chromacut.json' : options.format;
    const safeName = (options.filename || 'chromacut-export').replace(/[^a-zA-Z0-9_-]/g, '-');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.notify(`Exported ${safeName}.${ext}`);
  }

  async copyPngToClipboard(): Promise<void> {
    if (!this.isBrowser || !navigator.clipboard) return;
    try {
      const { blob } = await this.generateExportBlob({
        format: 'png',
        scope: 'canvas',
        scale: 1,
        quality: 1,
        matteColor: '#ffffff',
      });
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob }),
      ]);
      this.notify('Copied transparent PNG to clipboard');
    } catch {
      this.notify('Clipboard image copy unavailable in this browser');
    }
  }

  private serializeProject(): SerializedProject {
    const serializedLayers: SerializedProjectLayer[] = [];
    for (const l of this.layers()) {
      const buf = this.buffers.get(l.id);
      if (!buf) continue;
      serializedLayers.push({
        id: l.id,
        name: l.name,
        x: l.x,
        y: l.y,
        naturalWidth: l.naturalWidth,
        naturalHeight: l.naturalHeight,
        scale: l.scale,
        rotation: l.rotation,
        opacity: l.opacity,
        visible: l.visible,
        locked: l.locked,
        flipX: l.flipX,
        flipY: l.flipY,
        blendMode: l.blendMode,
        backgroundRemoved: l.backgroundRemoved,
        transparentPercent: l.transparentPercent,
        originalDataUrl: buf.originalCanvas.toDataURL('image/png'),
        workingDataUrl: buf.workingCanvas.toDataURL('image/png'),
      });
    }
    return {
      version: 1,
      app: 'ChromaCut Studio',
      canvasWidth: this.canvasWidth(),
      canvasHeight: this.canvasHeight(),
      backdropMode: this.backdropMode(),
      backdropColor: this.backdropColor(),
      layers: serializedLayers,
    };
  }

  async importProjectJson(jsonText: string): Promise<void> {
    if (!this.isBrowser) return;
    try {
      const parsed: unknown = JSON.parse(jsonText);
      if (!isValidProjectPayload(parsed)) {
        this.notify('Invalid ChromaCut project file');
        return;
      }

      this.pushHistory();
      this.canvasWidth.set(parsed.canvasWidth);
      this.canvasHeight.set(parsed.canvasHeight);
      this.backdropMode.set(parsed.backdropMode);
      this.backdropColor.set(parsed.backdropColor);

      const loaded: LayerItem[] = [];
      for (const sl of parsed.layers) {
        const [origImg, workImg] = await Promise.all([
          this.loadHtmlImage(sl.originalDataUrl),
          this.loadHtmlImage(sl.workingDataUrl),
        ]);

        const origCanvas = document.createElement('canvas');
        origCanvas.width = sl.naturalWidth;
        origCanvas.height = sl.naturalHeight;
        const origCtx = origCanvas.getContext('2d', { willReadFrequently: true })!;
        origCtx.drawImage(origImg, 0, 0);

        const workCanvas = document.createElement('canvas');
        workCanvas.width = sl.naturalWidth;
        workCanvas.height = sl.naturalHeight;
        const workCtx = workCanvas.getContext('2d', { willReadFrequently: true })!;
        workCtx.drawImage(workImg, 0, 0);

        this.buffers.set(sl.id, {
          originalCanvas: origCanvas,
          workingCanvas: workCanvas,
          originalRgba: new Uint8ClampedArray(
            origCtx.getImageData(0, 0, sl.naturalWidth, sl.naturalHeight).data,
          ),
          workingImageData: workCtx.getImageData(
            0,
            0,
            sl.naturalWidth,
            sl.naturalHeight,
          ),
        });

        loaded.push({
          id: sl.id,
          name: sl.name,
          x: sl.x,
          y: sl.y,
          naturalWidth: sl.naturalWidth,
          naturalHeight: sl.naturalHeight,
          scale: sl.scale,
          rotation: sl.rotation,
          opacity: sl.opacity,
          visible: sl.visible,
          locked: sl.locked,
          flipX: sl.flipX,
          flipY: sl.flipY,
          blendMode: sl.blendMode,
          backgroundRemoved: sl.backgroundRemoved,
          transparentPercent: sl.transparentPercent,
          thumbnailUrl: this.makeThumbnail(workCanvas),
        });
      }

      this.layers.set(loaded);
      this.selectedLayerIds.set(loaded.length > 0 ? [loaded[loaded.length - 1].id] : []);
      this.bumpRenderTick();
      this.notify(`Imported project (${loaded.length} layers)`);
    } catch {
      this.notify('Could not parse project JSON');
    }
  }

  private bumpRenderTick(): void {
    this.renderTick.update((n) => n + 1);
  }

  private makeThumbnail(canvas: HTMLCanvasElement): string {
    const thumb = document.createElement('canvas');
    const size = 72;
    thumb.width = size;
    thumb.height = size;
    const ctx = thumb.getContext('2d')!;
    const scale = Math.min(size / canvas.width, size / canvas.height);
    const dw = canvas.width * scale;
    const dh = canvas.height * scale;
    ctx.drawImage(canvas, (size - dw) / 2, (size - dh) / 2, dw, dh);
    return thumb.toDataURL('image/png');
  }

  private loadHtmlImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = src;
    });
  }

  private readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  getLayerBoundsList(): { id: string; bounds: ReturnType<typeof getLayerBounds> }[] {
    return this.layers().map((l) => ({ id: l.id, bounds: getLayerBounds(l) }));
  }
}
