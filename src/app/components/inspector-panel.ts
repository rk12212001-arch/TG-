import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AlignmentType, BlendMode, LayerItem } from '../core/models';
import { StudioState } from '../services/studio-state';

@Component({
  selector: 'app-inspector-panel',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside
      aria-label="Cutout controls and layer stack"
      class="bg-white border-t lg:border-t-0 lg:border-l border-slate-200 w-full lg:w-80 shrink-0 flex flex-col min-h-0 overflow-y-auto studio-scroll"
    >
      <!-- 1. Background Removal Controls -->
      <section class="p-4 border-b border-slate-200">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-xs font-semibold text-slate-900 tracking-wide">
            Background Removal
          </h2>
          <span class="text-[11px] font-mono text-slate-400 tabular-nums">
            {{ studio.selectedLayers().length }} selected
          </span>
        </div>

        <button
          type="button"
          (click)="studio.removeBackgroundOnSelected()"
          [disabled]="studio.selectedLayers().length === 0 || studio.isProcessing()"
          class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors mb-3"
        >
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none">auto_fix_high</mat-icon>
          <span>
            @if (studio.selectedLayers().length > 1) {
              Remove BG ({{ studio.selectedLayers().length }} Layers)
            } @else {
              Remove Background
            }
          </span>
        </button>

        <div class="space-y-2.5">
          <div>
            <div class="flex items-center justify-between text-xs mb-1">
              <label for="cutout-tolerance" class="text-slate-600 font-medium">
                Color Tolerance
              </label>
              <span class="font-mono text-slate-500 tabular-nums">
                {{ studio.cutoutOptions().tolerance }}
              </span>
            </div>
            <input
              id="cutout-tolerance"
              type="range"
              min="5"
              max="75"
              step="1"
              [value]="studio.cutoutOptions().tolerance"
              (input)="updateCutoutOption('tolerance', $event)"
              class="w-full accent-emerald-600"
            />
          </div>

          <div>
            <div class="flex items-center justify-between text-xs mb-1">
              <label for="cutout-feather" class="text-slate-600 font-medium">
                Edge Smoothness
              </label>
              <span class="font-mono text-slate-500 tabular-nums">
                {{ studio.cutoutOptions().feather }}px
              </span>
            </div>
            <input
              id="cutout-feather"
              type="range"
              min="0"
              max="6"
              step="1"
              [value]="studio.cutoutOptions().feather"
              (input)="updateCutoutOption('feather', $event)"
              class="w-full accent-emerald-600"
            />
          </div>

          <div class="flex items-center justify-between gap-2 pt-0.5">
            <label class="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                [checked]="studio.cutoutOptions().removeInteriorHoles"
                (change)="toggleCutoutFlag('removeInteriorHoles', $event)"
                class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <span>Inner holes</span>
            </label>

            <label class="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                [checked]="studio.cutoutOptions().defringe"
                (change)="toggleCutoutFlag('defringe', $event)"
                class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <span>Edge defringe</span>
            </label>
          </div>
        </div>

        <!-- Contextual Tool Options (Wand / Brush) -->
        @if (studio.activeTool() === 'wand') {
          <div class="mt-3 pt-3 border-t border-slate-100">
            <label class="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                [checked]="studio.wandContiguous()"
                (change)="studio.wandContiguous.set($any($event.target).checked)"
                class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <span>Contiguous wand region</span>
            </label>
          </div>
        }

        @if (studio.activeTool() === 'erase' || studio.activeTool() === 'restore') {
          <div class="mt-3 pt-3 border-t border-slate-100 space-y-2">
            <div>
              <div class="flex items-center justify-between text-xs mb-1">
                <label for="brush-size" class="text-slate-600 font-medium">Brush Size</label>
                <span class="font-mono text-slate-500 tabular-nums">{{ studio.brushSize() }}px</span>
              </div>
              <input
                id="brush-size"
                type="range"
                min="6"
                max="120"
                step="2"
                [value]="studio.brushSize()"
                (input)="studio.brushSize.set(+($any($event.target).value))"
                class="w-full accent-emerald-600"
              />
            </div>
            <div>
              <div class="flex items-center justify-between text-xs mb-1">
                <label for="brush-hardness" class="text-slate-600 font-medium">Hardness</label>
                <span class="font-mono text-slate-500 tabular-nums">
                  {{ Math.round(studio.brushHardness() * 100) }}%
                </span>
              </div>
              <input
                id="brush-hardness"
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                [value]="studio.brushHardness()"
                (input)="studio.brushHardness.set(+($any($event.target).value))"
                class="w-full accent-emerald-600"
              />
            </div>
          </div>
        }

        <!-- Chroma Key & Restore -->
        <div class="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2">
          <div
            class="w-7 h-7 rounded-md border border-slate-300 shrink-0"
            [style.background-color]="pickedCssColor()"
            [attr.title]="'Picked color ' + pickedCssColor()"
          ></div>
          <button
            type="button"
            (click)="studio.applyColorKeyOnSelected(studio.pickedColor())"
            [disabled]="studio.selectedLayers().length === 0"
            class="flex-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 whitespace-nowrap transition-colors"
          >
            Cut Color
          </button>
          <button
            type="button"
            (click)="studio.restoreOriginalOnSelected()"
            [disabled]="studio.selectedLayers().length === 0"
            class="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 whitespace-nowrap transition-colors"
          >
            Restore
          </button>
        </div>
      </section>

      <!-- 2. Multi-Layer Stack -->
      <section class="p-4 border-b border-slate-200 flex-1 min-h-[220px] flex flex-col">
        <div class="flex items-center justify-between gap-2 mb-2.5">
          <h2 class="text-xs font-semibold text-slate-900 tracking-wide">
            Layers ({{ studio.layers().length }})
          </h2>

          <div class="flex items-center gap-1">
            <button
              type="button"
              (click)="studio.selectAllLayers()"
              [disabled]="studio.layers().length === 0"
              class="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-40 transition-colors"
            >
              All
            </button>
            <button
              type="button"
              (click)="studio.clearSelection()"
              [disabled]="studio.selectedLayerIds().length === 0"
              class="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-40 transition-colors"
            >
              None
            </button>
            <button
              type="button"
              (click)="studio.duplicateSelectedLayers()"
              [disabled]="studio.selectedLayers().length === 0"
              aria-label="Duplicate selected layers"
              title="Duplicate selected"
              class="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-35 transition-colors"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] leading-none">content_copy</mat-icon>
            </button>
            <button
              type="button"
              (click)="studio.deleteSelectedLayers()"
              [disabled]="studio.selectedLayers().length === 0"
              aria-label="Delete selected layers"
              title="Delete selected"
              class="p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded disabled:opacity-35 transition-colors"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] leading-none">delete_outline</mat-icon>
            </button>
          </div>
        </div>

        @if (studio.layers().length === 0) {
          <div class="flex-1 flex flex-col items-center justify-center text-center py-6 px-3 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <p class="text-xs font-medium text-slate-600">No layers yet</p>
            <p class="text-[11px] text-slate-400 mt-1">
              Drag images onto the canvas or pick a starter asset
            </p>
          </div>
        } @else {
          <div class="space-y-1.5 overflow-y-auto studio-scroll max-h-64 pr-0.5" data-testid="layer-list">
            @for (layer of studio.layersTopToBottom(); track layer.id; let idx = $index) {
              <div
                draggable="true"
                (dragstart)="onLayerDragStart($event, idx)"
                (dragover)="onLayerDragOver($event, idx)"
                (dragleave)="onLayerDragLeave(idx)"
                (drop)="onLayerDrop($event, idx)"
                class="group flex items-center gap-2 p-1.5 rounded-lg border transition-colors"
                [class.bg-emerald-50/70]="isSelected(layer.id)"
                [class.border-emerald-400]="isSelected(layer.id)"
                [class.bg-white]="!isSelected(layer.id)"
                [class.border-slate-200]="!isSelected(layer.id)"
                [class.ring-2]="dragOverIdx() === idx"
                [class.ring-emerald-500]="dragOverIdx() === idx"
              >
                <!-- Multi-select Checkbox -->
                <input
                  type="checkbox"
                  [checked]="isSelected(layer.id)"
                  (change)="studio.selectLayer(layer.id, true, false)"
                  [attr.aria-label]="'Select layer ' + layer.name"
                  class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 shrink-0 cursor-pointer"
                />

                <!-- Thumbnail -->
                <button
                  type="button"
                  (click)="onRowClick($event, layer)"
                  class="flex items-center gap-2 flex-1 min-w-0 text-left focus-visible:outline-none"
                >
                  <div class="w-9 h-9 rounded-md border border-slate-200 checker-thumb overflow-hidden shrink-0 flex items-center justify-center">
                    <img
                      [src]="layer.thumbnailUrl"
                      [alt]="layer.name + ' preview'"
                      class="w-full h-full object-contain"
                    />
                  </div>

                  <div class="min-w-0 flex-1">
                    <div class="text-xs font-medium text-slate-900 truncate">
                      {{ layer.name }}
                    </div>
                    <div class="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                      {{ Math.round(layer.naturalWidth * layer.scale) }}×{{ Math.round(layer.naturalHeight * layer.scale) }}
                      @if (layer.backgroundRemoved) {
                        <span aria-hidden="true"> · </span>
                        <span class="text-emerald-700 font-sans font-medium">
                          {{ layer.transparentPercent }}% transparent
                        </span>
                      }
                    </div>
                  </div>
                </button>

                <!-- Reorder & Visibility / Lock Controls -->
                <div class="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    (click)="studio.toggleVisibility(layer.id)"
                    [attr.aria-label]="(layer.visible ? 'Hide ' : 'Show ') + layer.name"
                    class="p-1 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-none">
                      {{ layer.visible ? 'visibility' : 'visibility_off' }}
                    </mat-icon>
                  </button>
                  <button
                    type="button"
                    (click)="studio.toggleLock(layer.id)"
                    [attr.aria-label]="(layer.locked ? 'Unlock ' : 'Lock ') + layer.name"
                    class="p-1 rounded transition-colors"
                    [class.text-amber-600]="layer.locked"
                    [class.text-slate-400]="!layer.locked"
                    [class.hover:text-slate-800]="!layer.locked"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-none">
                      {{ layer.locked ? 'lock' : 'lock_open' }}
                    </mat-icon>
                  </button>
                </div>
              </div>
            }
          </div>
        }
      </section>

      <!-- 3. Transform, Align & Blend -->
      @if (studio.primarySelectedLayer(); as active) {
        <section class="p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-xs font-semibold text-slate-900 tracking-wide">
              Transform &amp; Align
            </h2>
            <button
              type="button"
              (click)="studio.resetSelectedTransforms()"
              class="text-[11px] font-medium text-slate-500 hover:text-slate-900 transition-colors"
            >
              Reset
            </button>
          </div>

          <!-- Alignment Buttons -->
          <div class="grid grid-cols-6 gap-1">
            @for (al of alignments; track al.id) {
              <button
                type="button"
                (click)="studio.alignSelected(al.id)"
                [attr.aria-label]="al.label"
                [title]="al.label"
                class="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px] leading-none">{{ al.icon }}</mat-icon>
              </button>
            }
          </div>

          <!-- Z-Order & Flip -->
          <div class="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              (click)="studio.moveSelectedZOrder('front')"
              title="Bring to front"
              class="px-2 py-1.5 text-[11px] font-medium rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 whitespace-nowrap"
            >
              To Front
            </button>
            <button
              type="button"
              (click)="studio.moveSelectedZOrder('back')"
              title="Send to back"
              class="px-2 py-1.5 text-[11px] font-medium rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 whitespace-nowrap"
            >
              To Back
            </button>
            <button
              type="button"
              (click)="studio.flipSelected('x')"
              aria-label="Flip horizontal"
              title="Flip horizontal"
              class="px-2 py-1.5 text-[11px] font-medium rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center gap-1"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-none">flip</mat-icon>
              <span>H</span>
            </button>
            <button
              type="button"
              (click)="studio.flipSelected('y')"
              aria-label="Flip vertical"
              title="Flip vertical"
              class="px-2 py-1.5 text-[11px] font-medium rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center gap-1"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-none rotate-90">flip</mat-icon>
              <span>V</span>
            </button>
          </div>

          <!-- Opacity, Scale, Rotation -->
          <div class="space-y-2.5">
            <div>
              <div class="flex items-center justify-between text-xs mb-1">
                <label for="layer-opacity" class="text-slate-600 font-medium">Opacity</label>
                <span class="font-mono text-slate-500 tabular-nums">
                  {{ Math.round(active.opacity * 100) }}%
                </span>
              </div>
              <input
                id="layer-opacity"
                type="range"
                min="0.05"
                max="1"
                step="0.05"
                [value]="active.opacity"
                (input)="studio.patchSelectedLayers({ opacity: +($any($event.target).value) })"
                class="w-full accent-emerald-600"
              />
            </div>

            <div>
              <div class="flex items-center justify-between text-xs mb-1">
                <label for="layer-scale" class="text-slate-600 font-medium">Scale</label>
                <span class="font-mono text-slate-500 tabular-nums">
                  {{ Math.round(active.scale * 100) }}%
                </span>
              </div>
              <input
                id="layer-scale"
                type="range"
                min="0.1"
                max="2"
                step="0.02"
                [value]="active.scale"
                (input)="studio.patchSelectedLayers({ scale: +($any($event.target).value) })"
                class="w-full accent-emerald-600"
              />
            </div>

            <div>
              <div class="flex items-center justify-between text-xs mb-1">
                <label for="layer-rotation" class="text-slate-600 font-medium">Rotation</label>
                <span class="font-mono text-slate-500 tabular-nums">
                  {{ active.rotation }}°
                </span>
              </div>
              <input
                id="layer-rotation"
                type="range"
                min="-180"
                max="180"
                step="1"
                [value]="active.rotation"
                (input)="studio.patchSelectedLayers({ rotation: +($any($event.target).value) })"
                class="w-full accent-emerald-600"
              />
            </div>

            <div class="flex items-center justify-between gap-2">
              <label for="layer-blend" class="text-xs text-slate-600 font-medium">
                Blend Mode
              </label>
              <select
                id="layer-blend"
                [value]="active.blendMode"
                (change)="onBlendChange($event)"
                class="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="source-over">Normal</option>
                <option value="multiply">Multiply</option>
                <option value="screen">Screen</option>
                <option value="overlay">Overlay</option>
              </select>
            </div>
          </div>
        </section>
      }
    </aside>
  `,
})
export class InspectorPanel {
  readonly studio = inject(StudioState);
  readonly Math = Math;
  readonly dragOverIdx = signal<number | null>(null);
  private draggedTopIdx: number | null = null;

  readonly alignments: { id: AlignmentType; label: string; icon: string }[] = [
    { id: 'left', label: 'Align left', icon: 'align_horizontal_left' },
    { id: 'center-h', label: 'Align horizontal center', icon: 'align_horizontal_center' },
    { id: 'right', label: 'Align right', icon: 'align_horizontal_right' },
    { id: 'top', label: 'Align top', icon: 'align_vertical_top' },
    { id: 'center-v', label: 'Align vertical middle', icon: 'align_vertical_center' },
    { id: 'bottom', label: 'Align bottom', icon: 'align_vertical_bottom' },
  ];

  isSelected(id: string): boolean {
    return this.studio.selectedLayerIds().includes(id);
  }

  pickedCssColor(): string {
    const c = this.studio.pickedColor();
    return `rgb(${c.r}, ${c.g}, ${c.b})`;
  }

  onRowClick(event: MouseEvent, layer: LayerItem): void {
    const additive = event.ctrlKey || event.metaKey;
    const shiftRange = event.shiftKey;
    this.studio.selectLayer(layer.id, additive, shiftRange);
  }

  onLayerDragStart(event: DragEvent, topIdx: number): void {
    this.draggedTopIdx = topIdx;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(topIdx));
    }
  }

  onLayerDragOver(event: DragEvent, topIdx: number): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    this.dragOverIdx.set(topIdx);
  }

  onLayerDragLeave(topIdx: number): void {
    if (this.dragOverIdx() === topIdx) {
      this.dragOverIdx.set(null);
    }
  }

  onLayerDrop(event: DragEvent, targetTopIdx: number): void {
    event.preventDefault();
    this.dragOverIdx.set(null);
    if (this.draggedTopIdx !== null && this.draggedTopIdx !== targetTopIdx) {
      this.studio.reorderLayerTopToBottom(this.draggedTopIdx, targetTopIdx);
    }
    this.draggedTopIdx = null;
  }

  updateCutoutOption(key: 'tolerance' | 'feather', event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.studio.cutoutOptions.update((curr) => ({ ...curr, [key]: val }));
  }

  toggleCutoutFlag(key: 'removeInteriorHoles' | 'defringe', event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.studio.cutoutOptions.update((curr) => ({ ...curr, [key]: checked }));
  }

  onBlendChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as BlendMode;
    this.studio.setBlendModeOnSelected(val);
  }
}
