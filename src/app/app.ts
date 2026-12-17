import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AdSettingsModal } from './components/ad-settings-modal';
import { CanvasStage } from './components/canvas-stage';
import { ExportModal } from './components/export-modal';
import { InspectorPanel } from './components/inspector-panel';
import { MobileStudioDock } from './components/mobile-studio-dock';
import { ToolRail } from './components/tool-rail';
import { TopBar } from './components/top-bar';
import { AdManager } from './services/ad-manager';
import { PwaManager } from './services/pwa-manager';
import { StudioState } from './services/studio-state';

@Component({
  selector: 'app-root',
  imports: [
    MatIconModule,
    TopBar,
    ToolRail,
    CanvasStage,
    InspectorPanel,
    MobileStudioDock,
    ExportModal,
    AdSettingsModal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'onKeyDown($event)',
  },
  template: `
    <div class="h-[100dvh] lg:h-screen flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      <app-top-bar />

      @if (!pwa.isOnline()) {
        <div
          role="status"
          class="bg-amber-50 border-b border-amber-200 px-3 py-1.5 text-xs font-medium text-amber-900 flex items-center justify-center gap-1.5 shrink-0"
        >
          <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-none">wifi_off</mat-icon>
          <span>Offline mode — background removal &amp; exports still work locally</span>
        </div>
      }

      <div class="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <app-tool-rail class="hidden lg:flex" />
        <app-canvas-stage class="flex-1 min-w-0 min-h-0 flex" />
        <app-inspector-panel class="hidden lg:flex" />
      </div>

      <app-mobile-studio-dock class="lg:hidden" />

      <app-export-modal />
      <app-ad-settings-modal />
    </div>
  `,
})
export class App {
  private readonly studio = inject(StudioState);
  private readonly adManager = inject(AdManager);
  readonly pwa = inject(PwaManager);

  onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }

    const mod = event.ctrlKey || event.metaKey;

    if (event.key === 'Escape') {
      if (this.adManager.isModalOpen()) {
        this.adManager.closeSettings();
      } else if (this.studio.isExportModalOpen()) {
        this.studio.isExportModalOpen.set(false);
      } else {
        this.studio.clearSelection();
      }
      return;
    }

    if (this.adManager.isModalOpen() || this.studio.isExportModalOpen()) {
      return;
    }

    if (mod && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) {
        this.studio.redo();
      } else {
        this.studio.undo();
      }
      return;
    }

    if (mod && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      this.studio.selectAllLayers();
      return;
    }

    if (mod && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      this.studio.duplicateSelectedLayers();
      return;
    }

    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (this.studio.selectedLayers().length > 0 && !this.studio.isExportModalOpen()) {
        event.preventDefault();
        this.studio.deleteSelectedLayers();
      }
      return;
    }

    if (!mod) {
      switch (event.key.toLowerCase()) {
        case 'v':
          this.studio.setTool('select');
          break;
        case 'w':
          this.studio.setTool('wand');
          break;
        case 'e':
          this.studio.setTool('erase');
          break;
        case 'r':
          this.studio.setTool('restore');
          break;
        case 'i':
          this.studio.setTool('eyedropper');
          break;
      }
    }
  }
}
