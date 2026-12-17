import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SampleAsset, ToolMode } from '../core/models';
import { StudioState } from '../services/studio-state';
import { AdBanner } from './ad-banner';

interface ToolButtonDef {
  id: ToolMode;
  label: string;
  shortcut: string;
  icon: string;
}

@Component({
  selector: 'app-tool-rail',
  imports: [MatIconModule, AdBanner],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside
      aria-label="Tools and starter assets"
      class="bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col lg:w-64 shrink-0 min-h-0"
    >
      <!-- Tool Mode Strip -->
      <div class="p-3 border-b border-slate-200">
        <div class="flex items-center justify-between mb-2">
          <h2 class="text-xs font-semibold text-slate-500 tracking-wide">Tools</h2>
          <span class="text-[11px] font-mono text-slate-400 tabular-nums">
            {{ studio.canvasWidth() }} × {{ studio.canvasHeight() }}
          </span>
        </div>

        <div class="grid grid-cols-5 lg:grid-cols-2 gap-1.5">
          @for (tool of tools; track tool.id) {
            <button
              type="button"
              (click)="studio.setTool(tool.id)"
              [attr.aria-pressed]="studio.activeTool() === tool.id"
              [attr.aria-label]="tool.label + ' (' + tool.shortcut + ')'"
              class="flex items-center justify-center lg:justify-start gap-2 px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              [class.bg-slate-900]="studio.activeTool() === tool.id"
              [class.text-white]="studio.activeTool() === tool.id"
              [class.border-slate-900]="studio.activeTool() === tool.id"
              [class.bg-white]="studio.activeTool() !== tool.id"
              [class.text-slate-700]="studio.activeTool() !== tool.id"
              [class.border-slate-200]="studio.activeTool() !== tool.id"
              [class.hover:bg-slate-50]="studio.activeTool() !== tool.id"
            >
              <mat-icon class="!text-[17px] !w-[17px] !h-[17px] leading-none shrink-0">
                {{ tool.icon }}
              </mat-icon>
              <span class="hidden lg:inline truncate">{{ tool.label }}</span>
            </button>
          }
        </div>
      </div>

      <!-- Upload & Project Import -->
      <div class="p-3 border-b border-slate-200 flex lg:flex-col gap-2">
        <label
          class="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-900 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
        >
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none">add_photo_alternate</mat-icon>
          <span>Add Images</span>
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
          (click)="studio.loadStarterComposition()"
          [disabled]="studio.isProcessing()"
          class="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50"
        >
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none text-emerald-600">layers</mat-icon>
          <span>3-Layer Demo</span>
        </button>
      </div>

      <!-- Draggable Starter Assets -->
      <div class="hidden lg:flex flex-col flex-1 min-h-0 p-3">
        <div class="flex items-center justify-between mb-2">
          <h2 class="text-xs font-semibold text-slate-500 tracking-wide">
            Drag or Click Assets
          </h2>
          <button
            type="button"
            (click)="autoCutoutOnDrop.set(!autoCutoutOnDrop())"
            [attr.aria-pressed]="autoCutoutOnDrop()"
            class="text-[11px] font-medium px-2 py-0.5 rounded border transition-colors whitespace-nowrap"
            [class.bg-emerald-50]="autoCutoutOnDrop()"
            [class.text-emerald-700]="autoCutoutOnDrop()"
            [class.border-emerald-200]="autoCutoutOnDrop()"
            [class.bg-white]="!autoCutoutOnDrop()"
            [class.text-slate-500]="!autoCutoutOnDrop()"
            [class.border-slate-200]="!autoCutoutOnDrop()"
          >
            {{ autoCutoutOnDrop() ? 'Auto Cutout: On' : 'Auto Cutout: Off' }}
          </button>
        </div>

        <div class="grid grid-cols-2 gap-2.5 overflow-y-auto studio-scroll pr-0.5">
          @for (asset of studio.sampleAssets; track asset.id) {
            <button
              type="button"
              draggable="true"
              (dragstart)="onAssetDragStart($event, asset)"
              (click)="studio.addSampleAsset(asset, undefined, autoCutoutOnDrop())"
              [attr.aria-label]="'Add ' + asset.name + ' layer'"
              class="group text-left rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-emerald-400 p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <div class="aspect-square rounded-lg overflow-hidden bg-white border border-slate-100 mb-1.5 flex items-center justify-center">
                <img
                  [src]="asset.src"
                  [alt]="asset.name"
                  referrerpolicy="no-referrer"
                  class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
              </div>
              <div class="text-xs font-medium text-slate-800 truncate">
                {{ asset.name }}
              </div>
              <div class="text-[11px] text-slate-400 truncate">
                {{ asset.category }}
              </div>
            </button>
          }
        </div>
      </div>

      <!-- Configurable Ad Unit (Desktop sidebar) -->
      <div class="hidden lg:block">
        <app-ad-banner />
      </div>
    </aside>
  `,
})
export class ToolRail {
  readonly studio = inject(StudioState);
  readonly autoCutoutOnDrop = signal<boolean>(false);

  readonly tools: ToolButtonDef[] = [
    { id: 'select', label: 'Select', shortcut: 'V', icon: 'near_me' },
    { id: 'wand', label: 'Wand', shortcut: 'W', icon: 'auto_fix_high' },
    { id: 'erase', label: 'Erase', shortcut: 'E', icon: 'cleaning_services' },
    { id: 'restore', label: 'Restore', shortcut: 'R', icon: 'brush' },
    { id: 'eyedropper', label: 'Color Pick', shortcut: 'I', icon: 'colorize' },
  ];

  onFileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      void this.studio.handleFiles(input.files);
      input.value = '';
    }
  }

  onAssetDragStart(event: DragEvent, asset: SampleAsset): void {
    if (!event.dataTransfer) return;
    event.dataTransfer.setData(
      'application/x-chromacut-asset',
      JSON.stringify({ id: asset.id, autoCutout: this.autoCutoutOnDrop() }),
    );
    event.dataTransfer.effectAllowed = 'copy';
  }
}
