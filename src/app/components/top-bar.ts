import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StudioState } from '../services/studio-state';
import { PwaInstallButton } from './pwa-install-button';

@Component({
  selector: 'app-top-bar',
  imports: [MatIconModule, PwaInstallButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header
      class="h-[52px] lg:h-14 shrink-0 bg-white border-b border-slate-200 px-3 lg:px-6 flex items-center justify-between gap-2 lg:gap-8"
    >
      <!-- Zone 1: Single-element brand wordmark -->
      <div class="flex items-center gap-2 min-w-0 shrink-0">
        <img
          src="/icon.svg"
          alt=""
          class="w-7 h-7 rounded-lg shrink-0 lg:hidden"
        />
        <span
          class="text-base lg:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          <span class="lg:hidden">ChromaCut</span>
          <span class="hidden lg:inline">ChromaCut Studio</span>
        </span>
      </div>

      <!-- Zone 2: Concise single-line canvas & history controls (Desktop/Tablet) -->
      <nav
        aria-label="Canvas presets and history"
        class="hidden lg:flex items-center gap-5 min-w-0"
      >
        @for (preset of studio.presets; track preset.id) {
          <button
            type="button"
            (click)="studio.setCanvasPreset(preset.id)"
            class="text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-xs"
            [class.text-slate-900]="studio.canvasPresetId() === preset.id"
            [class.border-emerald-600]="studio.canvasPresetId() === preset.id"
            [class.text-slate-500]="studio.canvasPresetId() !== preset.id"
            [class.border-transparent]="studio.canvasPresetId() !== preset.id"
            [class.hover:text-slate-900]="studio.canvasPresetId() !== preset.id"
          >
            {{ preset.label }}
          </button>
        }

        <button
          type="button"
          (click)="studio.fitCanvasToLayers()"
          [disabled]="studio.layers().length === 0"
          class="text-sm font-medium text-slate-500 hover:text-slate-900 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0 py-1 transition-colors"
        >
          Fit Canvas
        </button>

        <span class="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true"></span>

        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            (click)="studio.undo()"
            [disabled]="!studio.canUndo()"
            aria-label="Undo last action"
            title="Undo (Ctrl+Z)"
            class="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <mat-icon class="!text-[19px] !w-[19px] !h-[19px] leading-none">undo</mat-icon>
          </button>
          <button
            type="button"
            (click)="studio.redo()"
            [disabled]="!studio.canRedo()"
            aria-label="Redo last action"
            title="Redo (Ctrl+Shift+Z)"
            class="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <mat-icon class="!text-[19px] !w-[19px] !h-[19px] leading-none">redo</mat-icon>
          </button>
        </div>
      </nav>

      <!-- Zone 3: Mobile quick Undo/Redo + Install + Primary CTA -->
      <div class="flex items-center gap-1.5 lg:gap-3 shrink-0">
        <div class="flex lg:hidden items-center gap-0.5">
          <button
            type="button"
            (click)="studio.undo()"
            [disabled]="!studio.canUndo()"
            aria-label="Undo last mobile action"
            class="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
          >
            <mat-icon class="!text-[19px] !w-[19px] !h-[19px] leading-none">undo</mat-icon>
          </button>
          <button
            type="button"
            (click)="studio.redo()"
            [disabled]="!studio.canRedo()"
            aria-label="Redo last mobile action"
            class="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
          >
            <mat-icon class="!text-[19px] !w-[19px] !h-[19px] leading-none">redo</mat-icon>
          </button>
        </div>

        <app-pwa-install-button [compact]="true" />

        <button
          type="button"
          (click)="studio.isExportModalOpen.set(true)"
          [disabled]="studio.layers().length === 0"
          class="inline-flex items-center gap-1.5 px-3 lg:px-4 min-h-[38px] lg:min-h-0 lg:py-2 text-xs lg:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
        >
          <mat-icon class="!text-[17px] lg:!text-[18px] !w-[17px] lg:!w-[18px] !h-[17px] lg:!h-[18px] leading-none">download</mat-icon>
          <span>Export</span>
        </button>
      </div>
    </header>
  `,
})
export class TopBar {
  readonly studio = inject(StudioState);
}
