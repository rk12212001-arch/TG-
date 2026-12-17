import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  AlignmentType,
  BlendMode,
  LayerItem,
  SampleAsset,
  ToolMode,
} from '../core/models';
import { StudioState } from '../services/studio-state';
import { AdBanner } from './ad-banner';
import { PwaInstallButton } from './pwa-install-button';

type MobileSheet = 'tools' | 'cutout' | 'layers' | 'assets' | null;

@Component({
  selector: 'app-mobile-studio-dock',
  imports: [MatIconModule, AdBanner, PwaInstallButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Slide-Up Mobile Sheet Backdrop + Drawer -->
    @if (activeSheet(); as sheet) {
      <button
        type="button"
        tabindex="-1"
        aria-label="Close mobile sheet"
        (click)="activeSheet.set(null)"
        class="fixed inset-0 bottom-[60px] z-20 bg-slate-950/40 backdrop-blur-[1px] cursor-default"
      ></button>

      <section
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="sheetTitle(sheet)"
        class="fixed inset-x-0 bottom-[60px] z-30 bg-white border-t border-slate-200 rounded-t-3xl shadow-xl max-h-[68dvh] flex flex-col overflow-hidden"
      >
        <div class="w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2.5 shrink-0"></div>
        <div class="px-4 py-2 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h2 class="text-sm font-bold text-slate-900">
            {{ sheetTitle(sheet) }}
          </h2>
          <button
            type="button"
            (click)="activeSheet.set(null)"
            aria-label="Close panel"
            class="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <mat-icon class="!text-[20px] !w-[20px] !h-[20px] leading-none">keyboard_arrow_down</mat-icon>
          </button>
        </div>

        <div class="flex-1 overflow-y-auto studio-scroll p-4 space-y-4">
          @switch (sheet) {
            @case ('tools') {
              <div>
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs font-semibold text-slate-700">Touch Tool</span>
                  <span class="text-[11px] font-mono text-slate-400 tabular-nums">
                    {{ studio.canvasWidth() }} × {{ studio.canvasHeight() }} px
                  </span>
                </div>
                <div class="grid grid-cols-3 gap-2">
                  @for (tool of tools; track tool.id) {
                    <button
                      type="button"
                      (click)="selectToolAndClose(tool.id)"
                      [attr.aria-pressed]="studio.activeTool() === tool.id"
                      class="min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap"
                      [class.bg-slate-900]="studio.activeTool() === tool.id"
                      [class.text-white]="studio.activeTool() === tool.id"
                      [class.border-slate-900]="studio.activeTool() === tool.id"
                      [class.bg-white]="studio.activeTool() !== tool.id"
                      [class.text-slate-700]="studio.activeTool() !== tool.id"
                      [class.border-slate-200]="studio.activeTool() !== tool.id"
                    >
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none">{{ tool.icon }}</mat-icon>
                      <span>{{ tool.label }}</span>
                    </button>
                  }
                </div>
              </div>

              @if (studio.activeTool() === 'erase' || studio.activeTool() === 'restore') {
                <div class="pt-3 border-t border-slate-100 space-y-3">
                  <div>
                    <div class="flex items-center justify-between text-xs mb-1">
                      <label for="m-brush-size" class="text-slate-600 font-medium">Brush Size</label>
                      <span class="font-mono text-slate-500 tabular-nums">{{ studio.brushSize() }}px</span>
                    </div>
                    <input
                      id="m-brush-size"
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
                      <label for="m-brush-hardness" class="text-slate-600 font-medium">Hardness</label>
                      <span class="font-mono text-slate-500 tabular-nums">{{ Math.round(studio.brushHardness() * 100) }}%</span>
                    </div>
                    <input
                      id="m-brush-hardness"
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

              <div class="pt-3 border-t border-slate-100">
                <span class="block text-xs font-semibold text-slate-700 mb-2">Canvas Size</span>
                <div class="grid grid-cols-2 gap-2">
                  @for (preset of studio.presets; track preset.id) {
                    <button
                      type="button"
                      (click)="studio.setCanvasPreset(preset.id)"
                      [attr.aria-pressed]="studio.canvasPresetId() === preset.id"
                      class="min-h-[42px] px-3 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap"
                      [class.bg-slate-900]="studio.canvasPresetId() === preset.id"
                      [class.text-white]="studio.canvasPresetId() === preset.id"
                      [class.border-slate-900]="studio.canvasPresetId() === preset.id"
                      [class.bg-white]="studio.canvasPresetId() !== preset.id"
                      [class.text-slate-700]="studio.canvasPresetId() !== preset.id"
                      [class.border-slate-200]="studio.canvasPresetId() !== preset.id"
                    >
                      {{ preset.label }}
                    </button>
                  }
                  <button
                    type="button"
                    (click)="studio.fitCanvasToLayers()"
                    [disabled]="studio.layers().length === 0"
                    class="min-h-[42px] px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-800 disabled:opacity-40 whitespace-nowrap"
                  >
                    Fit Canvas to Layers
                  </button>
                </div>
              </div>
            }

            @case ('cutout') {
              <button
                type="button"
                (click)="studio.removeBackgroundOnSelected()"
                [disabled]="studio.selectedLayers().length === 0 || studio.isProcessing()"
                class="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors"
              >
                <mat-icon class="!text-[20px] !w-[20px] !h-[20px] leading-none">auto_fix_high</mat-icon>
                <span>
                  @if (studio.selectedLayers().length > 1) {
                    Remove BG ({{ studio.selectedLayers().length }} Layers)
                  } @else {
                    Remove Background
                  }
                </span>
              </button>

              <div class="space-y-3">
                <div>
                  <div class="flex items-center justify-between text-xs mb-1">
                    <label for="m-cutout-tolerance" class="text-slate-700 font-medium">Color Tolerance</label>
                    <span class="font-mono text-slate-500 tabular-nums">{{ studio.cutoutOptions().tolerance }}</span>
                  </div>
                  <input
                    id="m-cutout-tolerance"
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
                    <label for="m-cutout-feather" class="text-slate-700 font-medium">Edge Smoothness</label>
                    <span class="font-mono text-slate-500 tabular-nums">{{ studio.cutoutOptions().feather }}px</span>
                  </div>
                  <input
                    id="m-cutout-feather"
                    type="range"
                    min="0"
                    max="6"
                    step="1"
                    [value]="studio.cutoutOptions().feather"
                    (input)="updateCutoutOption('feather', $event)"
                    class="w-full accent-emerald-600"
                  />
                </div>

                <div class="grid grid-cols-2 gap-2 pt-1">
                  <label class="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      [checked]="studio.cutoutOptions().removeInteriorHoles"
                      (change)="toggleCutoutFlag('removeInteriorHoles', $event)"
                      class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                    />
                    <span>Inner holes</span>
                  </label>
                  <label class="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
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

              <div class="pt-3 border-t border-slate-100 flex items-center gap-2">
                <div
                  class="w-9 h-9 rounded-lg border border-slate-300 shrink-0"
                  [style.background-color]="pickedCssColor()"
                ></div>
                <button
                  type="button"
                  (click)="studio.applyColorKeyOnSelected(studio.pickedColor())"
                  [disabled]="studio.selectedLayers().length === 0"
                  class="flex-1 min-h-[42px] px-3 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  Cut Picked Color
                </button>
                <button
                  type="button"
                  (click)="studio.restoreOriginalOnSelected()"
                  [disabled]="studio.selectedLayers().length === 0"
                  class="min-h-[42px] px-3 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  Restore
                </button>
              </div>
            }

            @case ('layers') {
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    (click)="studio.selectAllLayers()"
                    [disabled]="studio.layers().length === 0"
                    class="min-h-[38px] px-3 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 disabled:opacity-40"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    (click)="studio.clearSelection()"
                    [disabled]="studio.selectedLayerIds().length === 0"
                    class="min-h-[38px] px-3 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 disabled:opacity-40"
                  >
                    None
                  </button>
                </div>

                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    (click)="studio.duplicateSelectedLayers()"
                    [disabled]="studio.selectedLayers().length === 0"
                    aria-label="Duplicate selected mobile layers"
                    class="min-w-[40px] min-h-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 disabled:opacity-35"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none">content_copy</mat-icon>
                  </button>
                  <button
                    type="button"
                    (click)="studio.deleteSelectedLayers()"
                    [disabled]="studio.selectedLayers().length === 0"
                    aria-label="Delete selected mobile layers"
                    class="min-w-[40px] min-h-[38px] flex items-center justify-center rounded-lg border border-red-200 text-red-600 disabled:opacity-35"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none">delete_outline</mat-icon>
                  </button>
                </div>
              </div>

              @if (studio.layers().length === 0) {
                <div class="py-6 px-4 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70">
                  <p class="text-xs font-semibold text-slate-700">No layers yet</p>
                  <p class="text-[11px] text-slate-500 mt-1">Open Assets to add photos from your phone or try the 3-layer demo.</p>
                </div>
              } @else {
                <div class="space-y-2">
                  @for (layer of studio.layersTopToBottom(); track layer.id; let idx = $index; let total = $count) {
                    <div
                      class="flex items-center gap-2 p-2 rounded-xl border transition-colors"
                      [class.bg-emerald-50/70]="isSelected(layer.id)"
                      [class.border-emerald-400]="isSelected(layer.id)"
                      [class.bg-white]="!isSelected(layer.id)"
                      [class.border-slate-200]="!isSelected(layer.id)"
                    >
                      <input
                        type="checkbox"
                        [checked]="isSelected(layer.id)"
                        (change)="studio.selectLayer(layer.id, true, false)"
                        [attr.aria-label]="'Toggle selection for ' + layer.name"
                        class="w-5 h-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 shrink-0"
                      />

                      <button
                        type="button"
                        (click)="studio.selectLayer(layer.id, false, false)"
                        class="flex items-center gap-2.5 flex-1 min-w-0 text-left min-h-[44px]"
                      >
                        <div class="w-10 h-10 rounded-lg border border-slate-200 checker-thumb overflow-hidden shrink-0 flex items-center justify-center">
                          <img
                            [src]="layer.thumbnailUrl"
                            [alt]="layer.name"
                            class="w-full h-full object-contain"
                          />
                        </div>
                        <div class="min-w-0 flex-1">
                          <div class="text-xs font-semibold text-slate-900 truncate">{{ layer.name }}</div>
                          <div class="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                            {{ Math.round(layer.naturalWidth * layer.scale) }}×{{ Math.round(layer.naturalHeight * layer.scale) }}
                            @if (layer.backgroundRemoved) {
                              <span class="text-emerald-700 font-sans font-medium"> · {{ layer.transparentPercent }}% transparent</span>
                            }
                          </div>
                        </div>
                      </button>

                      <div class="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          (click)="studio.reorderLayerTopToBottom(idx, idx - 1)"
                          [disabled]="idx === 0"
                          [attr.aria-label]="'Move ' + layer.name + ' up'"
                          class="min-w-[34px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-25"
                        >
                          <mat-icon class="!text-[17px] !w-[17px] !h-[17px] leading-none">arrow_upward</mat-icon>
                        </button>
                        <button
                          type="button"
                          (click)="studio.reorderLayerTopToBottom(idx, idx + 1)"
                          [disabled]="idx === total - 1"
                          [attr.aria-label]="'Move ' + layer.name + ' down'"
                          class="min-w-[34px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-25"
                        >
                          <mat-icon class="!text-[17px] !w-[17px] !h-[17px] leading-none">arrow_downward</mat-icon>
                        </button>
                        <button
                          type="button"
                          (click)="studio.toggleVisibility(layer.id)"
                          [attr.aria-label]="(layer.visible ? 'Hide ' : 'Show ') + layer.name"
                          class="min-w-[34px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                        >
                          <mat-icon class="!text-[17px] !w-[17px] !h-[17px] leading-none">
                            {{ layer.visible ? 'visibility' : 'visibility_off' }}
                          </mat-icon>
                        </button>
                      </div>
                    </div>
                  }
                </div>
              }

              @if (studio.primarySelectedLayer(); as active) {
                <div class="pt-3 border-t border-slate-100 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold text-slate-800">Transform &amp; Align</span>
                    <button
                      type="button"
                      (click)="studio.resetSelectedTransforms()"
                      class="text-xs font-medium text-emerald-700"
                    >
                      Reset
                    </button>
                  </div>

                  <div class="grid grid-cols-6 gap-1.5">
                    @for (al of alignments; track al.id) {
                      <button
                        type="button"
                        (click)="studio.alignSelected(al.id)"
                        [attr.aria-label]="al.label"
                        class="min-h-[40px] rounded-lg border border-slate-200 bg-white text-slate-700 flex items-center justify-center"
                      >
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none">{{ al.icon }}</mat-icon>
                      </button>
                    }
                  </div>

                  <div class="grid grid-cols-2 gap-2">
                    <div>
                      <div class="flex items-center justify-between text-xs mb-1">
                        <label for="m-opacity" class="text-slate-600 font-medium">Opacity</label>
                        <span class="font-mono text-slate-500 tabular-nums">{{ Math.round(active.opacity * 100) }}%</span>
                      </div>
                      <input
                        id="m-opacity"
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
                        <label for="m-scale" class="text-slate-600 font-medium">Scale</label>
                        <span class="font-mono text-slate-500 tabular-nums">{{ Math.round(active.scale * 100) }}%</span>
                      </div>
                      <input
                        id="m-scale"
                        type="range"
                        min="0.1"
                        max="2"
                        step="0.02"
                        [value]="active.scale"
                        (input)="studio.patchSelectedLayers({ scale: +($any($event.target).value) })"
                        class="w-full accent-emerald-600"
                      />
                    </div>
                  </div>

                  <div class="flex items-center justify-between gap-2">
                    <label for="m-blend" class="text-xs font-medium text-slate-600">Blend Mode</label>
                    <select
                      id="m-blend"
                      [value]="active.blendMode"
                      (change)="onBlendChange($event)"
                      class="min-h-[40px] px-3 text-xs rounded-xl border border-slate-200 bg-white text-slate-800"
                    >
                      <option value="source-over">Normal</option>
                      <option value="multiply">Multiply</option>
                      <option value="screen">Screen</option>
                      <option value="overlay">Overlay</option>
                    </select>
                  </div>
                </div>
              }
            }

            @case ('assets') {
              <div class="grid grid-cols-2 gap-2.5">
                <label class="min-h-[46px] inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none">add_photo_alternate</mat-icon>
                  <span>Add Photos</span>
                  <input
                    type="file"
                    accept="image/*,.json"
                    multiple
                    class="sr-only"
                    (change)="onFileInput($event)"
                  />
                </label>

                <button
                  type="button"
                  (click)="loadDemoAndClose()"
                  [disabled]="studio.isProcessing()"
                  class="min-h-[46px] inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold whitespace-nowrap"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none text-emerald-600">layers</mat-icon>
                  <span>3-Layer Demo</span>
                </button>
              </div>

              <div>
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs font-semibold text-slate-700">Tap to Add Sample Layers</span>
                  <button
                    type="button"
                    (click)="autoCutout.set(!autoCutout())"
                    [attr.aria-pressed]="autoCutout()"
                    class="text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors"
                    [class.bg-emerald-50]="autoCutout()"
                    [class.text-emerald-700]="autoCutout()"
                    [class.border-emerald-200]="autoCutout()"
                    [class.bg-white]="!autoCutout()"
                    [class.text-slate-600]="!autoCutout()"
                    [class.border-slate-200]="!autoCutout()"
                  >
                    {{ autoCutout() ? 'Auto Cutout: On' : 'Auto Cutout: Off' }}
                  </button>
                </div>

                <div class="grid grid-cols-2 gap-2.5">
                  @for (asset of studio.sampleAssets; track asset.id) {
                    <button
                      type="button"
                      (click)="addAssetAndClose(asset)"
                      class="text-left rounded-xl border border-slate-200 bg-slate-50/70 p-2 transition-colors hover:border-emerald-400"
                    >
                      <div class="aspect-[4/3] rounded-lg overflow-hidden bg-white border border-slate-100 mb-1.5">
                        <img
                          [src]="asset.src"
                          [alt]="asset.name"
                          referrerpolicy="no-referrer"
                          class="w-full h-full object-cover"
                        />
                      </div>
                      <div class="text-xs font-semibold text-slate-800 truncate">{{ asset.name }}</div>
                      <div class="text-[11px] text-slate-400 truncate">{{ asset.category }}</div>
                    </button>
                  }
                </div>
              </div>

              <app-pwa-install-button [compact]="false" />

              <div class="rounded-xl overflow-hidden border border-slate-200">
                <app-ad-banner />
              </div>
            }
          }
        </div>
      </section>
    }

    <!-- Fixed Mobile Bottom Navigation Bar (Thumb Zone, 60px) -->
    <nav
      aria-label="Mobile studio navigation"
      class="h-[60px] shrink-0 bg-white border-t border-slate-200 grid grid-cols-5 items-center px-1 z-40"
    >
      <button
        type="button"
        (click)="toggleSheet('tools')"
        [attr.aria-pressed]="activeSheet() === 'tools'"
        class="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors"
        [class.text-emerald-700]="activeSheet() === 'tools'"
        [class.bg-emerald-50/80]="activeSheet() === 'tools'"
        [class.text-slate-600]="activeSheet() !== 'tools'"
      >
        <mat-icon class="!text-[20px] !w-[20px] !h-[20px] leading-none">tune</mat-icon>
        <span class="text-[11px] font-semibold leading-none">Tools</span>
      </button>

      <button
        type="button"
        (click)="toggleSheet('cutout')"
        [attr.aria-pressed]="activeSheet() === 'cutout'"
        class="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors"
        [class.text-emerald-700]="activeSheet() === 'cutout'"
        [class.bg-emerald-50/80]="activeSheet() === 'cutout'"
        [class.text-slate-600]="activeSheet() !== 'cutout'"
      >
        <mat-icon class="!text-[20px] !w-[20px] !h-[20px] leading-none">auto_fix_high</mat-icon>
        <span class="text-[11px] font-semibold leading-none">Cutout</span>
      </button>

      <button
        type="button"
        (click)="toggleSheet('layers')"
        [attr.aria-pressed]="activeSheet() === 'layers'"
        class="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors"
        [class.text-emerald-700]="activeSheet() === 'layers'"
        [class.bg-emerald-50/80]="activeSheet() === 'layers'"
        [class.text-slate-600]="activeSheet() !== 'layers'"
      >
        <mat-icon class="!text-[20px] !w-[20px] !h-[20px] leading-none">layers</mat-icon>
        <span class="text-[11px] font-semibold leading-none tabular-nums">
          Layers@if (studio.layers().length > 0) { ({{ studio.layers().length }})}
        </span>
      </button>

      <button
        type="button"
        (click)="toggleSheet('assets')"
        [attr.aria-pressed]="activeSheet() === 'assets'"
        class="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors"
        [class.text-emerald-700]="activeSheet() === 'assets'"
        [class.bg-emerald-50/80]="activeSheet() === 'assets'"
        [class.text-slate-600]="activeSheet() !== 'assets'"
      >
        <mat-icon class="!text-[20px] !w-[20px] !h-[20px] leading-none">add_photo_alternate</mat-icon>
        <span class="text-[11px] font-semibold leading-none">Assets</span>
      </button>

      <button
        type="button"
        (click)="openExport()"
        [disabled]="studio.layers().length === 0"
        class="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-emerald-700 disabled:text-slate-300 transition-colors"
      >
        <mat-icon class="!text-[20px] !w-[20px] !h-[20px] leading-none">download</mat-icon>
        <span class="text-[11px] font-semibold leading-none">Export</span>
      </button>
    </nav>
  `,
})
export class MobileStudioDock {
  readonly studio = inject(StudioState);
  readonly Math = Math;

  readonly activeSheet = signal<MobileSheet>(null);
  readonly autoCutout = signal<boolean>(true);

  readonly tools: { id: ToolMode; label: string; icon: string }[] = [
    { id: 'select', label: 'Select', icon: 'near_me' },
    { id: 'wand', label: 'Wand', icon: 'auto_fix_high' },
    { id: 'erase', label: 'Erase', icon: 'cleaning_services' },
    { id: 'restore', label: 'Restore', icon: 'brush' },
    { id: 'eyedropper', label: 'Color Pick', icon: 'colorize' },
  ];

  readonly alignments: { id: AlignmentType; label: string; icon: string }[] = [
    { id: 'left', label: 'Align left', icon: 'align_horizontal_left' },
    { id: 'center-h', label: 'Align horizontal center', icon: 'align_horizontal_center' },
    { id: 'right', label: 'Align right', icon: 'align_horizontal_right' },
    { id: 'top', label: 'Align top', icon: 'align_vertical_top' },
    { id: 'center-v', label: 'Align vertical middle', icon: 'align_vertical_center' },
    { id: 'bottom', label: 'Align bottom', icon: 'align_vertical_bottom' },
  ];

  toggleSheet(sheet: Exclude<MobileSheet, null>): void {
    this.activeSheet.update((curr) => (curr === sheet ? null : sheet));
  }

  sheetTitle(sheet: Exclude<MobileSheet, null>): string {
    switch (sheet) {
      case 'tools':
        return 'Tools & Canvas';
      case 'cutout':
        return 'Background Removal';
      case 'layers':
        return `Layers (${this.studio.layers().length})`;
      case 'assets':
        return 'Photos, Starter Assets & Ads';
    }
  }

  selectToolAndClose(tool: ToolMode): void {
    this.studio.setTool(tool);
    this.activeSheet.set(null);
  }

  isSelected(id: string): boolean {
    return this.studio.selectedLayerIds().includes(id);
  }

  pickedCssColor(): string {
    const c = this.studio.pickedColor();
    return `rgb(${c.r}, ${c.g}, ${c.b})`;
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

  onFileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      void this.studio.handleFiles(input.files);
      input.value = '';
      this.activeSheet.set(null);
    }
  }

  loadDemoAndClose(): void {
    void this.studio.loadStarterComposition();
    this.activeSheet.set(null);
  }

  addAssetAndClose(asset: SampleAsset): void {
    void this.studio.addSampleAsset(asset, undefined, this.autoCutout());
    this.activeSheet.set(null);
  }

  openExport(): void {
    this.activeSheet.set(null);
    this.studio.isExportModalOpen.set(true);
  }

  trackById(_idx: number, item: LayerItem): string {
    return item.id;
  }
}
