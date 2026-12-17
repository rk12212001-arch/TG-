import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AdSettingsModal } from './components/ad-settings-modal';
import { CanvasStage } from './components/canvas-stage';
import { ExportModal } from './components/export-modal';
import { InspectorPanel } from './components/inspector-panel';
import { ToolRail } from './components/tool-rail';
import { TopBar } from './components/top-bar';
import { AdManager } from './services/ad-manager';
import { StudioState } from './services/studio-state';

@Component({
  selector: 'app-root',
  imports: [
    TopBar,
    ToolRail,
    CanvasStage,
    InspectorPanel,
    ExportModal,
    AdSettingsModal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'onKeyDown($event)',
  },
  template: `
    <div class="min-h-screen lg:h-screen flex flex-col bg-slate-50 text-slate-900 lg:overflow-hidden">
      <app-top-bar />

      <div class="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <app-tool-rail />
        <app-canvas-stage class="flex-1 min-w-0 min-h-[420px] lg:min-h-0 flex" />
        <app-inspector-panel />
      </div>

      <app-export-modal />
      <app-ad-settings-modal />
    </div>
  `,
})
export class App {
  private readonly studio = inject(StudioState);
  private readonly adManager = inject(AdManager);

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
