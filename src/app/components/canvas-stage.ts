import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import {
  getCombinedBounds,
  getLayerBounds,
  getLayersInMarquee,
  snapPosition,
} from '../core/layer-math';
import { BackdropMode, LayerItem, SelectionRect } from '../core/models';
import { StudioState } from '../services/studio-state';

type DragInteraction =
  | {
      kind: 'move';
      startX: number;
      startY: number;
      initialPositions: Map<string, { x: number; y: number }>;
      combinedStart: { x: number; y: number; width: number; height: number };
    }
  | {
      kind: 'resize';
      handle: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      anchorX: number;
      anchorY: number;
      initialBounds: { x: number; y: number; width: number; height: number };
      initialLayers: Map<string, { x: number; y: number; scale: number }>;
    }
  | {
      kind: 'rotate';
      cx: number;
      cy: number;
      startAngle: number;
      initialRotations: Map<string, number>;
    }
  | {
      kind: 'marquee';
      startX: number;
      startY: number;
    }
  | {
      kind: 'brush';
      layerId: string;
      mode: 'erase' | 'restore';
      lastLocalX: number;
      lastLocalY: number;
    };

@Component({
  selector: 'app-canvas-stage',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main
      class="flex-1 min-w-0 min-h-0 bg-slate-100/90 relative flex flex-col overflow-hidden"
      (dragover)="onDragOver($event)"
      (dragleave)="onDragLeave($event)"
      (drop)="onDrop($event)"
    >
      <!-- Floating Selection Bar when layers are selected -->
      @if (studio.selectedLayers().length > 0) {
        <div
          class="absolute top-2.5 lg:top-3 left-1/2 -translate-x-1/2 z-20 bg-white border border-slate-200 rounded-xl shadow-sm px-2.5 lg:px-3 py-1.5 flex items-center gap-1.5 lg:gap-2 max-w-[96%]"
        >
          <span class="text-xs font-semibold text-slate-800 whitespace-nowrap tabular-nums">
            {{ studio.selectedLayers().length }}
            <span class="hidden sm:inline">{{ studio.selectedLayers().length === 1 ? 'layer' : 'layers' }}</span>
            selected
          </span>

          <span class="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true"></span>

          <button
            type="button"
            (click)="studio.removeBackgroundOnSelected()"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-none">auto_fix_high</mat-icon>
            <span>Remove BG</span>
          </button>

          <button
            type="button"
            (click)="studio.alignSelected('center-h'); studio.alignSelected('center-v')"
            aria-label="Center selected layers on canvas"
            title="Center on canvas"
            class="inline-flex items-center gap-1 p-1.5 sm:px-2 sm:py-1 rounded-lg text-slate-700 hover:bg-slate-100 text-xs font-medium whitespace-nowrap transition-colors"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] leading-none">center_focus_strong</mat-icon>
            <span class="hidden sm:inline">Center</span>
          </button>

          <button
            type="button"
            (click)="studio.duplicateSelectedLayers()"
            aria-label="Duplicate selected layers"
            title="Duplicate selected layers"
            class="inline-flex items-center gap-1 p-1.5 sm:px-2 sm:py-1 rounded-lg text-slate-700 hover:bg-slate-100 text-xs font-medium whitespace-nowrap transition-colors"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] leading-none">content_copy</mat-icon>
            <span class="hidden sm:inline">Duplicate</span>
          </button>

          <button
            type="button"
            (click)="studio.deleteSelectedLayers()"
            aria-label="Delete selected layers from canvas"
            title="Delete selected layers"
            class="inline-flex items-center gap-1 p-1.5 sm:px-2 sm:py-1 rounded-lg text-red-600 hover:bg-red-50 text-xs font-medium whitespace-nowrap transition-colors"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px] leading-none">delete_outline</mat-icon>
            <span class="hidden sm:inline">Delete</span>
          </button>
        </div>
      }

      <!-- Scrollable Viewport -->
      <div
        class="flex-1 overflow-auto studio-scroll flex items-center justify-center p-3 sm:p-6 lg:p-12"
      >
        <div
          class="relative shrink-0 shadow-md border border-slate-300/80 transition-[box-shadow]"
          [class.checker-light]="studio.backdropMode() === 'checker-light'"
          [class.checker-dark]="studio.backdropMode() === 'checker-dark'"
          [class.bg-white]="studio.backdropMode() === 'white'"
          [class.bg-slate-900]="studio.backdropMode() === 'slate'"
          [style.background-color]="studio.backdropMode() === 'custom' ? studio.backdropColor() : null"
          [style.width.px]="displayWidth()"
          [style.height.px]="displayHeight()"
        >
          <!-- Main Compositor Canvas -->
          <canvas
            #stageCanvas
            data-testid="studio-canvas"
            [width]="studio.canvasWidth()"
            [height]="studio.canvasHeight()"
            (pointerdown)="onPointerDown($event)"
            (pointermove)="onPointerMove($event)"
            (pointerup)="onPointerUp($event)"
            (pointerleave)="onPointerLeave()"
            class="block w-full h-full touch-none"
            [class.cursor-crosshair]="studio.activeTool() === 'wand' || studio.activeTool() === 'eyedropper'"
            [class.cursor-none]="studio.activeTool() === 'erase' || studio.activeTool() === 'restore'"
            [class.cursor-default]="studio.activeTool() === 'select'"
          ></canvas>

          <!-- Snap Alignment Guides -->
          @if (snapGuideX() !== null) {
            <div
              class="absolute top-0 bottom-0 w-px bg-emerald-500 pointer-events-none"
              [style.left.px]="snapGuideX()! * studio.zoom()"
            ></div>
          }
          @if (snapGuideY() !== null) {
            <div
              class="absolute left-0 right-0 h-px bg-emerald-500 pointer-events-none"
              [style.top.px]="snapGuideY()! * studio.zoom()"
            ></div>
          }

          <!-- Individual layer outlines when multiple layers are selected -->
          @if (studio.selectedLayers().length > 1) {
            @for (sel of studio.selectedLayers(); track sel.id) {
              @if (sel.visible) {
                @let b = getLayerBox(sel);
                <div
                  class="absolute border border-dashed border-emerald-500/70 pointer-events-none"
                  [style.left.px]="b.x * studio.zoom()"
                  [style.top.px]="b.y * studio.zoom()"
                  [style.width.px]="b.width * studio.zoom()"
                  [style.height.px]="b.height * studio.zoom()"
                ></div>
              }
            }
          }

          <!-- Combined Selection Bounding Box + Transform Handles -->
          @if (studio.activeTool() === 'select' && studio.selectionBounds(); as box) {
            <div
              data-testid="selection-box"
              class="absolute border-2 border-emerald-600 pointer-events-none"
              [style.left.px]="box.x * studio.zoom()"
              [style.top.px]="box.y * studio.zoom()"
              [style.width.px]="box.width * studio.zoom()"
              [style.height.px]="box.height * studio.zoom()"
            >
              <!-- Rotation stem & handle -->
              <div
                class="absolute left-1/2 -translate-x-1/2 -top-7 w-px h-7 bg-emerald-600 pointer-events-none"
              ></div>
              <button
                type="button"
                aria-label="Rotate selection"
                (pointerdown)="startRotate($event, box)"
                class="pointer-events-auto absolute left-1/2 -translate-x-1/2 -top-9 w-5 h-5 lg:w-4 lg:h-4 rounded-full bg-white border-2 border-emerald-600 shadow-xs cursor-grab hover:scale-110 transition-transform touch-none"
              ></button>

              <!-- 4 Corner Resize Handles -->
              <button
                type="button"
                aria-label="Resize top left"
                (pointerdown)="startResize($event, 'nw', box)"
                class="pointer-events-auto absolute -left-2 -top-2 lg:-left-1.5 lg:-top-1.5 w-4 h-4 lg:w-3 lg:h-3 rounded-xs bg-white border-2 border-emerald-600 cursor-nwse-resize touch-none"
              ></button>
              <button
                type="button"
                aria-label="Resize top right"
                (pointerdown)="startResize($event, 'ne', box)"
                class="pointer-events-auto absolute -right-2 -top-2 lg:-right-1.5 lg:-top-1.5 w-4 h-4 lg:w-3 lg:h-3 rounded-xs bg-white border-2 border-emerald-600 cursor-nesw-resize touch-none"
              ></button>
              <button
                type="button"
                aria-label="Resize bottom left"
                (pointerdown)="startResize($event, 'sw', box)"
                class="pointer-events-auto absolute -left-2 -bottom-2 lg:-left-1.5 lg:-bottom-1.5 w-4 h-4 lg:w-3 lg:h-3 rounded-xs bg-white border-2 border-emerald-600 cursor-nesw-resize touch-none"
              ></button>
              <button
                type="button"
                aria-label="Resize bottom right"
                (pointerdown)="startResize($event, 'se', box)"
                class="pointer-events-auto absolute -right-2 -bottom-2 lg:-right-1.5 lg:-bottom-1.5 w-4 h-4 lg:w-3 lg:h-3 rounded-xs bg-white border-2 border-emerald-600 cursor-nwse-resize touch-none"
              ></button>
            </div>
          }

          <!-- Marquee Selection Box -->
          @if (marqueeBox(); as m) {
            <div
              class="absolute border border-emerald-600 bg-emerald-500/15 pointer-events-none"
              [style.left.px]="(m.width < 0 ? m.x + m.width : m.x) * studio.zoom()"
              [style.top.px]="(m.height < 0 ? m.y + m.height : m.y) * studio.zoom()"
              [style.width.px]="Math.abs(m.width) * studio.zoom()"
              [style.height.px]="Math.abs(m.height) * studio.zoom()"
            ></div>
          }

          <!-- Brush Ring Cursor -->
          @if (brushCursor() && (studio.activeTool() === 'erase' || studio.activeTool() === 'restore')) {
            @let bc = brushCursor()!;
            <div
              class="absolute rounded-full border-2 pointer-events-none -translate-x-1/2 -translate-y-1/2"
              [class.border-rose-500]="studio.activeTool() === 'erase'"
              [class.border-emerald-500]="studio.activeTool() === 'restore'"
              [style.left.px]="bc.x * studio.zoom()"
              [style.top.px]="bc.y * studio.zoom()"
              [style.width.px]="studio.brushSize() * studio.zoom()"
              [style.height.px]="studio.brushSize() * studio.zoom()"
            ></div>
          }

          <!-- Empty State Dropzone Overlay -->
          @if (studio.layers().length === 0) {
            <div
              class="absolute inset-0 flex items-center justify-center p-4 sm:p-6 bg-white/85 backdrop-blur-[1px]"
            >
              <div class="max-w-xs sm:max-w-sm text-center">
                <div class="w-11 h-11 sm:w-12 sm:h-12 mx-auto mb-2.5 sm:mb-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                  <mat-icon class="!text-[24px] sm:!text-[26px] !w-[24px] sm:!w-[26px] !h-[24px] sm:!h-[26px] leading-none">cloud_upload</mat-icon>
                </div>
                <h1 class="text-sm sm:text-base font-bold text-slate-900">
                  Remove backgrounds &amp; layer photos
                </h1>
                <p class="text-[11px] sm:text-xs text-slate-500 mt-1 leading-relaxed">
                  Add multiple images from your phone or desktop, cut backgrounds transparent free, and export PNG, WebP, or SVG.
                </p>

                <div class="mt-3.5 sm:mt-4 flex flex-wrap items-center justify-center gap-2">
                  <label
                    class="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px] leading-none">upload_file</mat-icon>
                    <span>Browse Images</span>
                    <input
                      type="file"
                      accept="image/*,.json"
                      multiple
                      class="sr-only"
                      (change)="onEmptyFileBrowse($event)"
                    />
                  </label>

                  <button
                    type="button"
                    (click)="studio.loadStarterComposition()"
                    class="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px] leading-none text-emerald-600">layers</mat-icon>
                    <span>Try 3-Layer Demo</span>
                  </button>
                </div>
              </div>
            </div>
          }
        </div>
      </div>

      <!-- Drag-Over Global Overlay -->
      @if (isDragOver()) {
        <div
          class="absolute inset-3 z-30 rounded-2xl border-2 border-dashed border-emerald-600 bg-emerald-50/85 backdrop-blur-[2px] flex flex-col items-center justify-center pointer-events-none"
        >
          <mat-icon class="!text-[40px] !w-[40px] !h-[40px] leading-none text-emerald-600 mb-2">
            file_download
          </mat-icon>
          <p class="text-sm font-bold text-emerald-950">
            Drop to add as a new layer
          </p>
        </div>
      }

      <!-- Toast Feedback Banner -->
      @if (studio.statusMessage()) {
        <div
          role="status"
          class="absolute bottom-12 left-1/2 -translate-x-1/2 z-20 bg-slate-900 text-white text-xs font-medium px-3.5 py-2 rounded-lg shadow-md whitespace-nowrap max-w-[92%] truncate"
        >
          {{ studio.statusMessage() }}
        </div>
      }

      <!-- Bottom Viewport Controls (Backdrop + Zoom) -->
      <div
        class="h-10 lg:min-h-11 shrink-0 bg-white border-t border-slate-200 px-2.5 sm:px-4 flex items-center justify-between gap-2 overflow-x-auto studio-scroll"
      >
        <!-- Backdrop Mode Switcher -->
        <div class="flex items-center gap-1 shrink-0">
          <span class="text-[11px] font-medium text-slate-500 mr-1 hidden sm:inline">
            Backdrop:
          </span>
          @for (b of backdrops; track b.id) {
            <button
              type="button"
              (click)="studio.setBackdrop(b.id)"
              [attr.aria-pressed]="studio.backdropMode() === b.id"
              [attr.aria-label]="'Backdrop ' + b.label"
              class="px-2 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap"
              [class.bg-slate-900]="studio.backdropMode() === b.id"
              [class.text-white]="studio.backdropMode() === b.id"
              [class.border-slate-900]="studio.backdropMode() === b.id"
              [class.bg-white]="studio.backdropMode() !== b.id"
              [class.text-slate-600]="studio.backdropMode() !== b.id"
              [class.border-slate-200]="studio.backdropMode() !== b.id"
            >
              {{ b.label }}
            </button>
          }
        </div>

        <!-- Zoom Controls -->
        <div class="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            (click)="studio.setZoom(studio.zoom() - 0.08)"
            aria-label="Zoom out"
            class="p-1 rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px] leading-none">remove</mat-icon>
          </button>
          <span class="w-10 text-center text-[11px] font-mono text-slate-700 tabular-nums">
            {{ Math.round(studio.zoom() * 100) }}%
          </span>
          <button
            type="button"
            (click)="studio.setZoom(studio.zoom() + 0.08)"
            aria-label="Zoom in"
            class="p-1 rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px] leading-none">add</mat-icon>
          </button>
          <button
            type="button"
            (click)="studio.fitZoomToViewport()"
            class="ml-0.5 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
          >
            Fit
          </button>
        </div>
      </div>
    </main>
  `,
})
export class CanvasStage {
  readonly studio = inject(StudioState);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  readonly Math = Math;

  readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('stageCanvas');

  readonly displayWidth = computed(() =>
    Math.round(this.studio.canvasWidth() * this.studio.zoom()),
  );
  readonly displayHeight = computed(() =>
    Math.round(this.studio.canvasHeight() * this.studio.zoom()),
  );

  readonly isDragOver = signal<boolean>(false);
  readonly marqueeBox = signal<SelectionRect | null>(null);
  readonly snapGuideX = signal<number | null>(null);
  readonly snapGuideY = signal<number | null>(null);
  readonly brushCursor = signal<{ x: number; y: number } | null>(null);

  private activeDrag: DragInteraction | null = null;

  readonly backdrops: { id: BackdropMode; label: string }[] = [
    { id: 'checker-light', label: 'Light Grid' },
    { id: 'checker-dark', label: 'Dark Grid' },
    { id: 'white', label: 'White' },
    { id: 'slate', label: 'Dark' },
  ];

  constructor() {
    effect(() => {
      if (!this.isBrowser) return;
      const canvasEl = this.canvasRef()?.nativeElement;
      if (!canvasEl) return;

      // Subscribe to reactive signals triggering re-render
      this.studio.renderTick();
      const layers = this.studio.layers();
      const w = this.studio.canvasWidth();
      const h = this.studio.canvasHeight();

      this.drawStage(canvasEl, layers, w, h);
    });
  }

  getLayerBox(layer: LayerItem) {
    return getLayerBounds(layer);
  }

  private drawStage(
    canvas: HTMLCanvasElement,
    layers: LayerItem[],
    w: number,
    h: number,
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    for (const layer of layers) {
      if (!layer.visible) continue;
      const workCanvas = this.studio.getLayerWorkingCanvas(layer.id);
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
  }

  private toCanvasPoint(event: PointerEvent | DragEvent): { x: number; y: number } {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const zoom = this.studio.zoom();
    return {
      x: (event.clientX - rect.left) / zoom,
      y: (event.clientY - rect.top) / zoom,
    };
  }

  private toLayerLocalPoint(
    layer: LayerItem,
    canvasX: number,
    canvasY: number,
  ): { lx: number; ly: number; inside: boolean } {
    const drawW = layer.naturalWidth * layer.scale;
    const drawH = layer.naturalHeight * layer.scale;
    const cx = layer.x + drawW / 2;
    const cy = layer.y + drawH / 2;

    let dx = canvasX - cx;
    let dy = canvasY - cy;

    if (layer.rotation) {
      const rad = (-layer.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      dx = rx;
      dy = ry;
    }

    if (layer.flipX) dx = -dx;
    if (layer.flipY) dy = -dy;

    const lx = (dx + drawW / 2) / layer.scale;
    const ly = (dy + drawH / 2) / layer.scale;
    const inside =
      lx >= 0 && lx <= layer.naturalWidth && ly >= 0 && ly <= layer.naturalHeight;
    return { lx, ly, inside };
  }

  private hitTestLayer(canvasX: number, canvasY: number): LayerItem | null {
    const topToBottom = this.studio.layersTopToBottom();
    for (const layer of topToBottom) {
      if (!layer.visible || layer.locked) continue;
      const { inside } = this.toLayerLocalPoint(layer, canvasX, canvasY);
      if (inside) return layer;
    }
    return null;
  }

  onPointerDown(event: PointerEvent): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;
    canvas.setPointerCapture(event.pointerId);

    const pt = this.toCanvasPoint(event);
    const tool = this.studio.activeTool();

    if (tool === 'wand' || tool === 'eyedropper') {
      const selected = this.studio.primarySelectedLayer();
      let target = selected;
      if (!target || !this.toLayerLocalPoint(target, pt.x, pt.y).inside) {
        target = this.hitTestLayer(pt.x, pt.y);
      }
      if (!target) return;
      this.studio.selectLayer(target.id, false, false);
      const { lx, ly, inside } = this.toLayerLocalPoint(target, pt.x, pt.y);
      if (!inside) return;
      if (tool === 'wand') {
        this.studio.applyMagicWandAtLayerPoint(target.id, lx, ly);
      } else {
        this.studio.pickColorAtLayerPoint(target.id, lx, ly);
      }
      return;
    }

    if (tool === 'erase' || tool === 'restore') {
      let target = this.studio.primarySelectedLayer();
      if (!target) {
        target = this.hitTestLayer(pt.x, pt.y);
        if (target) this.studio.selectLayer(target.id, false, false);
      }
      if (!target || target.locked) return;
      if (!this.studio.beginBrushStroke(target.id)) return;
      const { lx, ly } = this.toLayerLocalPoint(target, pt.x, pt.y);
      this.studio.paintBrushSegment(target.id, lx, ly, lx, ly, tool);
      this.activeDrag = {
        kind: 'brush',
        layerId: target.id,
        mode: tool,
        lastLocalX: lx,
        lastLocalY: ly,
      };
      return;
    }

    // Select & Move mode
    const hit = this.hitTestLayer(pt.x, pt.y);
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;

    if (hit) {
      const alreadySelected = this.studio.selectedLayerIds().includes(hit.id);
      if (additive) {
        this.studio.selectLayer(hit.id, true, false);
      } else if (!alreadySelected) {
        this.studio.selectLayer(hit.id, false, false);
      }

      const activeSelected = this.studio
        .selectedLayers()
        .filter((l) => !l.locked);
      if (activeSelected.length === 0) return;

      const combined = getCombinedBounds(activeSelected);
      if (!combined) return;

      const initialPositions = new Map<string, { x: number; y: number }>();
      for (const l of activeSelected) {
        initialPositions.set(l.id, { x: l.x, y: l.y });
      }

      this.studio.commitTransformSnapshot();
      this.activeDrag = {
        kind: 'move',
        startX: pt.x,
        startY: pt.y,
        initialPositions,
        combinedStart: {
          x: combined.x,
          y: combined.y,
          width: combined.width,
          height: combined.height,
        },
      };
    } else {
      if (!additive) {
        this.studio.clearSelection();
      }
      this.activeDrag = {
        kind: 'marquee',
        startX: pt.x,
        startY: pt.y,
      };
      this.marqueeBox.set({ x: pt.x, y: pt.y, width: 0, height: 0 });
    }
  }

  startResize(
    event: PointerEvent,
    handle: 'nw' | 'ne' | 'sw' | 'se',
    box: { x: number; y: number; width: number; height: number },
  ): void {
    event.stopPropagation();
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas) canvas.setPointerCapture(event.pointerId);

    const pt = this.toCanvasPoint(event);
    const anchorX = handle.includes('w') ? box.x + box.width : box.x;
    const anchorY = handle.includes('n') ? box.y + box.height : box.y;

    const initialLayers = new Map<string, { x: number; y: number; scale: number }>();
    for (const l of this.studio.selectedLayers()) {
      if (!l.locked) {
        initialLayers.set(l.id, { x: l.x, y: l.y, scale: l.scale });
      }
    }

    this.studio.commitTransformSnapshot();
    this.activeDrag = {
      kind: 'resize',
      handle,
      startX: pt.x,
      startY: pt.y,
      anchorX,
      anchorY,
      initialBounds: { ...box },
      initialLayers,
    };
  }

  startRotate(
    event: PointerEvent,
    box: { cx: number; cy: number },
  ): void {
    event.stopPropagation();
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas) canvas.setPointerCapture(event.pointerId);

    const pt = this.toCanvasPoint(event);
    const startAngle = Math.atan2(pt.y - box.cy, pt.x - box.cx);
    const initialRotations = new Map<string, number>();
    for (const l of this.studio.selectedLayers()) {
      if (!l.locked) initialRotations.set(l.id, l.rotation);
    }

    this.studio.commitTransformSnapshot();
    this.activeDrag = {
      kind: 'rotate',
      cx: box.cx,
      cy: box.cy,
      startAngle,
      initialRotations,
    };
  }

  onPointerMove(event: PointerEvent): void {
    const pt = this.toCanvasPoint(event);
    const tool = this.studio.activeTool();

    if (tool === 'erase' || tool === 'restore') {
      this.brushCursor.set(pt);
    } else if (this.brushCursor() !== null) {
      this.brushCursor.set(null);
    }

    if (!this.activeDrag) return;

    if (this.activeDrag.kind === 'brush') {
      const targetLayer = this.studio
        .layers()
        .find((l) => l.id === (this.activeDrag as { layerId: string }).layerId);
      if (!targetLayer) return;
      const { lx, ly } = this.toLayerLocalPoint(targetLayer, pt.x, pt.y);
      this.studio.paintBrushSegment(
        targetLayer.id,
        this.activeDrag.lastLocalX,
        this.activeDrag.lastLocalY,
        lx,
        ly,
        this.activeDrag.mode,
      );
      this.activeDrag.lastLocalX = lx;
      this.activeDrag.lastLocalY = ly;
      return;
    }

    if (this.activeDrag.kind === 'move') {
      const rawDx = pt.x - this.activeDrag.startX;
      const rawDy = pt.y - this.activeDrag.startY;
      const cb = this.activeDrag.combinedStart;

      const snapX = snapPosition(
        cb.x + rawDx,
        cb.width,
        [0, this.studio.canvasWidth() / 2, this.studio.canvasWidth()],
        9,
      );
      const snapY = snapPosition(
        cb.y + rawDy,
        cb.height,
        [0, this.studio.canvasHeight() / 2, this.studio.canvasHeight()],
        9,
      );

      this.snapGuideX.set(snapX.guide);
      this.snapGuideY.set(snapY.guide);

      const dx = snapX.snapped - cb.x;
      const dy = snapY.snapped - cb.y;

      const updates = new Map<string, Partial<LayerItem>>();
      for (const [id, initPos] of this.activeDrag.initialPositions.entries()) {
        updates.set(id, {
          x: Math.round(initPos.x + dx),
          y: Math.round(initPos.y + dy),
        });
      }
      this.studio.updateLayerTransforms(updates);
      return;
    }

    if (this.activeDrag.kind === 'resize') {
      const { anchorX, anchorY, initialBounds, initialLayers, handle } =
        this.activeDrag;
      const signX = handle.includes('e') ? 1 : -1;
      const signY = handle.includes('s') ? 1 : -1;
      const newW = Math.max(20, (pt.x - anchorX) * signX);
      const newH = Math.max(20, (pt.y - anchorY) * signY);
      const factor = Math.max(
        0.1,
        Math.min(5, Math.max(newW / initialBounds.width, newH / initialBounds.height)),
      );

      const updates = new Map<string, Partial<LayerItem>>();
      for (const [id, init] of initialLayers.entries()) {
        updates.set(id, {
          scale: Number(Math.max(0.05, Math.min(4, init.scale * factor)).toFixed(4)),
          x: Math.round(anchorX + (init.x - anchorX) * factor),
          y: Math.round(anchorY + (init.y - anchorY) * factor),
        });
      }
      this.studio.updateLayerTransforms(updates);
      return;
    }

    if (this.activeDrag.kind === 'rotate') {
      const currAngle = Math.atan2(
        pt.y - this.activeDrag.cy,
        pt.x - this.activeDrag.cx,
      );
      const deltaDeg = Math.round(
        ((currAngle - this.activeDrag.startAngle) * 180) / Math.PI,
      );
      const updates = new Map<string, Partial<LayerItem>>();
      for (const [id, initRot] of this.activeDrag.initialRotations.entries()) {
        let nextRot = initRot + deltaDeg;
        if (nextRot > 180) nextRot -= 360;
        if (nextRot < -180) nextRot += 360;
        updates.set(id, { rotation: nextRot });
      }
      this.studio.updateLayerTransforms(updates);
      return;
    }

    if (this.activeDrag.kind === 'marquee') {
      this.marqueeBox.set({
        x: this.activeDrag.startX,
        y: this.activeDrag.startY,
        width: pt.x - this.activeDrag.startX,
        height: pt.y - this.activeDrag.startY,
      });
    }
  }

  onPointerUp(event: PointerEvent): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }

    if (this.activeDrag?.kind === 'brush') {
      this.studio.endBrushStroke(this.activeDrag.layerId);
    }

    if (this.activeDrag?.kind === 'marquee') {
      const box = this.marqueeBox();
      if (box && (Math.abs(box.width) > 6 || Math.abs(box.height) > 6)) {
        const hits = getLayersInMarquee(this.studio.layers(), box);
        if (hits.length > 0) {
          this.studio.setSelectedIds(hits);
        }
      }
      this.marqueeBox.set(null);
    }

    this.snapGuideX.set(null);
    this.snapGuideY.set(null);
    this.activeDrag = null;
  }

  onPointerLeave(): void {
    this.brushCursor.set(null);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
    this.isDragOver.set(true);
  }

  onDragLeave(event: DragEvent): void {
    if (event.currentTarget === event.target) {
      this.isDragOver.set(false);
    }
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver.set(false);
    if (!event.dataTransfer) return;

    const dropPos = this.toCanvasPoint(event);
    const assetRaw = event.dataTransfer.getData('application/x-chromacut-asset');
    if (assetRaw) {
      try {
        const parsed = JSON.parse(assetRaw) as { id: string; autoCutout: boolean };
        const asset = this.studio.sampleAssets.find((a) => a.id === parsed.id);
        if (asset) {
          void this.studio.addSampleAsset(asset, dropPos, parsed.autoCutout);
          return;
        }
      } catch {
        // fallback to file check
      }
    }

    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      void this.studio.handleFiles(event.dataTransfer.files, dropPos);
    }
  }

  onEmptyFileBrowse(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      void this.studio.handleFiles(input.files);
      input.value = '';
    }
  }
}
