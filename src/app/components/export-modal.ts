import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { formatBytes } from '../core/layer-math';
import { ExportFormat, ExportScope } from '../core/models';
import { StudioState } from '../services/studio-state';

@Component({
  selector: 'app-export-modal',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (studio.isExportModalOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      >
        <button
          type="button"
          tabindex="-1"
          aria-label="Close export dialog backdrop"
          (click)="studio.isExportModalOpen.set(false)"
          class="fixed inset-0 w-full h-full cursor-default"
        ></button>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-dialog-title"
          class="relative z-10 bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          <!-- Header -->
          <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 id="export-dialog-title" class="text-base font-bold text-slate-900">
                Export Composition
              </h2>
              <p class="text-xs text-slate-500 mt-0.5">
                Choose transparent or solid-matte formats with custom scale
              </p>
            </div>
            <button
              type="button"
              (click)="studio.isExportModalOpen.set(false)"
              aria-label="Close export dialog"
              class="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <mat-icon class="!text-[20px] !w-[20px] !h-[20px] leading-none">close</mat-icon>
            </button>
          </div>

          <!-- Body -->
          <div class="p-5 overflow-y-auto studio-scroll grid grid-cols-1 md:grid-cols-2 gap-6">
            <!-- Left: Live Preview -->
            <div class="flex flex-col gap-3">
              <div
                class="aspect-square rounded-xl border border-slate-200 overflow-hidden flex items-center justify-center p-4"
                [class.checker-light]="format() !== 'jpeg'"
                [style.background-color]="format() === 'jpeg' ? matteColor() : null"
              >
                @if (previewUrl()) {
                  <img
                    [src]="previewUrl()"
                    alt="Export preview"
                    class="max-w-full max-h-full object-contain"
                  />
                } @else {
                  <span class="text-xs text-slate-400">Rendering preview…</span>
                }
              </div>

              <div class="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums px-1">
                <span>{{ outputWidth() }} × {{ outputHeight() }} px</span>
                <span>Est. {{ formattedSize() }}</span>
              </div>
            </div>

            <!-- Right: Format & Settings -->
            <div class="flex flex-col gap-4">
              <!-- Format Tabs -->
              <div>
                <span class="block text-xs font-semibold text-slate-700 mb-1.5">
                  File Format
                </span>
                <div class="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-lg">
                  @for (f of formats; track f.id) {
                    <button
                      type="button"
                      (click)="format.set(f.id)"
                      [attr.aria-pressed]="format() === f.id"
                      class="py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
                      [class.bg-white]="format() === f.id"
                      [class.text-slate-900]="format() === f.id"
                      [class.shadow-xs]="format() === f.id"
                      [class.text-slate-600]="format() !== f.id"
                      [class.hover:text-slate-900]="format() !== f.id"
                    >
                      {{ f.label }}
                    </button>
                  }
                </div>
                <p class="text-[11px] text-slate-500 mt-1.5">
                  {{ formatHint() }}
                </p>
              </div>

              <!-- Scope -->
              <div>
                <span class="block text-xs font-semibold text-slate-700 mb-1.5">
                  Export Area
                </span>
                <div class="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    (click)="scope.set('canvas')"
                    [attr.aria-pressed]="scope() === 'canvas'"
                    class="px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap"
                    [class.bg-slate-900]="scope() === 'canvas'"
                    [class.text-white]="scope() === 'canvas'"
                    [class.border-slate-900]="scope() === 'canvas'"
                    [class.bg-white]="scope() !== 'canvas'"
                    [class.text-slate-700]="scope() !== 'canvas'"
                    [class.border-slate-200]="scope() !== 'canvas'"
                  >
                    Full Canvas
                  </button>
                  <button
                    type="button"
                    (click)="scope.set('selected')"
                    [disabled]="studio.selectedLayers().length === 0"
                    [attr.aria-pressed]="scope() === 'selected'"
                    class="px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap disabled:opacity-40"
                    [class.bg-slate-900]="scope() === 'selected'"
                    [class.text-white]="scope() === 'selected'"
                    [class.border-slate-900]="scope() === 'selected'"
                    [class.bg-white]="scope() !== 'selected'"
                    [class.text-slate-700]="scope() !== 'selected'"
                    [class.border-slate-200]="scope() !== 'selected'"
                  >
                    Selected Only ({{ studio.selectedLayers().length }})
                  </button>
                </div>
              </div>

              <!-- Resolution Scale -->
              @if (format() !== 'json') {
                <div>
                  <span class="block text-xs font-semibold text-slate-700 mb-1.5">
                    Resolution Scale
                  </span>
                  <div class="grid grid-cols-3 gap-1.5">
                    @for (s of [1, 2, 3]; track s) {
                      <button
                        type="button"
                        (click)="scale.set(s)"
                        [attr.aria-pressed]="scale() === s"
                        class="py-1.5 text-xs font-mono font-medium rounded-lg border transition-colors"
                        [class.bg-slate-900]="scale() === s"
                        [class.text-white]="scale() === s"
                        [class.border-slate-900]="scale() === s"
                        [class.bg-white]="scale() !== s"
                        [class.text-slate-700]="scale() !== s"
                        [class.border-slate-200]="scale() !== s"
                      >
                        {{ s }}×
                      </button>
                    }
                  </div>
                </div>
              }

              <!-- Quality slider for WebP / JPEG -->
              @if (format() === 'webp' || format() === 'jpeg') {
                <div>
                  <div class="flex items-center justify-between text-xs mb-1">
                    <label for="export-quality" class="font-semibold text-slate-700">
                      Quality
                    </label>
                    <span class="font-mono text-slate-500 tabular-nums">
                      {{ Math.round(quality() * 100) }}%
                    </span>
                  </div>
                  <input
                    id="export-quality"
                    type="range"
                    min="0.3"
                    max="1"
                    step="0.05"
                    [value]="quality()"
                    (input)="onQualityChange($event)"
                    class="w-full accent-emerald-600"
                  />
                </div>
              }

              <!-- Matte Background for JPEG -->
              @if (format() === 'jpeg') {
                <div>
                  <span class="block text-xs font-semibold text-slate-700 mb-1.5">
                    Matte Background (JPEG has no alpha)
                  </span>
                  <div class="flex items-center gap-2">
                    @for (swatch of matteSwatches; track swatch) {
                      <button
                        type="button"
                        (click)="matteColor.set(swatch)"
                        [attr.aria-label]="'Set matte color ' + swatch"
                        class="w-7 h-7 rounded-lg border transition-transform"
                        [style.background-color]="swatch"
                        [class.ring-2]="matteColor() === swatch"
                        [class.ring-emerald-600]="matteColor() === swatch"
                        [class.border-slate-300]="matteColor() !== swatch"
                      ></button>
                    }
                    <input
                      type="color"
                      aria-label="Custom matte background color"
                      [value]="matteColor()"
                      (input)="onColorInput($event)"
                      class="w-8 h-8 rounded cursor-pointer border border-slate-200 p-0.5 bg-white"
                    />
                  </div>
                </div>
              }

              <!-- Filename -->
              <div>
                <label for="export-filename" class="block text-xs font-semibold text-slate-700 mb-1.5">
                  Filename
                </label>
                <div class="flex items-center border border-slate-200 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-emerald-600">
                  <input
                    id="export-filename"
                    type="text"
                    [value]="filename()"
                    (input)="onFilenameInput($event)"
                    class="flex-1 px-3 py-2 text-xs text-slate-900 bg-white focus:outline-none"
                    placeholder="chromacut-export"
                  />
                  <span class="px-3 py-2 text-xs font-mono text-slate-500 bg-slate-50 border-l border-slate-200">
                    .{{ format() === 'json' ? 'chromacut.json' : format() }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Footer -->
          <div class="px-4 sm:px-5 py-3.5 sm:py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
            <button
              type="button"
              (click)="studio.copyPngToClipboard()"
              class="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] leading-none">content_copy</mat-icon>
              <span>Copy<span class="hidden sm:inline"> PNG</span></span>
            </button>

            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="studio.isExportModalOpen.set(false)"
                class="min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                (click)="onDownload()"
                class="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <mat-icon class="!text-[17px] !w-[17px] !h-[17px] leading-none">download</mat-icon>
                <span>Download {{ format().toUpperCase() }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class ExportModal {
  readonly studio = inject(StudioState);
  readonly Math = Math;

  readonly format = signal<ExportFormat>('png');
  readonly scope = signal<ExportScope>('canvas');
  readonly scale = signal<number>(1);
  readonly quality = signal<number>(0.92);
  readonly matteColor = signal<string>('#ffffff');
  readonly filename = signal<string>('chromacut-composite');

  readonly previewUrl = signal<string>('');
  readonly outputWidth = signal<number>(1080);
  readonly outputHeight = signal<number>(1080);
  readonly formattedSize = signal<string>('—');

  readonly formats: { id: ExportFormat; label: string }[] = [
    { id: 'png', label: 'PNG' },
    { id: 'webp', label: 'WebP' },
    { id: 'jpeg', label: 'JPEG' },
    { id: 'svg', label: 'SVG' },
    { id: 'json', label: 'JSON' },
  ];

  readonly matteSwatches = ['#ffffff', '#0f172a', '#f1f5f9', '#10b981'];

  constructor() {
    effect(() => {
      const open = this.studio.isExportModalOpen();
      if (!open) return;

      const fmt = this.format();
      const sc = this.scope();
      const scl = this.scale();
      const qual = this.quality();
      const matte = this.matteColor();
      this.studio.renderTick();

      void this.refreshPreview(fmt, sc, scl, qual, matte);
    });
  }

  formatHint(): string {
    switch (this.format()) {
      case 'png':
        return 'Lossless PNG with full alpha transparency.';
      case 'webp':
        return 'Modern compact WebP with alpha transparency.';
      case 'jpeg':
        return 'Compressed JPEG flattened onto chosen matte color.';
      case 'svg':
        return 'Layered SVG preserving transforms and transparent cutouts.';
      case 'json':
        return 'Editable ChromaCut project file with all layers intact.';
    }
  }

  private async refreshPreview(
    format: ExportFormat,
    scope: ExportScope,
    scale: number,
    quality: number,
    matteColor: string,
  ): Promise<void> {
    const res = await this.studio.generateExportBlob({
      format,
      scope,
      scale,
      quality,
      matteColor,
    });
    this.previewUrl.set(res.previewUrl);
    this.outputWidth.set(res.width);
    this.outputHeight.set(res.height);
    this.formattedSize.set(formatBytes(res.blob.size));
  }

  onQualityChange(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.quality.set(val);
  }

  onColorInput(event: Event): void {
    this.matteColor.set((event.target as HTMLInputElement).value);
  }

  onFilenameInput(event: Event): void {
    this.filename.set((event.target as HTMLInputElement).value);
  }

  async onDownload(): Promise<void> {
    await this.studio.downloadExport({
      format: this.format(),
      scope: this.scope(),
      scale: this.scale(),
      quality: this.quality(),
      matteColor: this.matteColor(),
      filename: this.filename(),
    });
    this.studio.isExportModalOpen.set(false);
  }
}
