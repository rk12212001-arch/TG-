import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PwaManager } from '../services/pwa-manager';

@Component({
  selector: 'app-pwa-install-button',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!pwa.isInstalled()) {
      @if (compact()) {
        <button
          type="button"
          (click)="pwa.promptInstall()"
          aria-label="Install mobile app"
          title="Install ChromaCut Mobile App"
          class="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <mat-icon class="!text-[16px] !w-[16px] !h-[16px] leading-none">install_mobile</mat-icon>
          <span>Install</span>
        </button>
      } @else {
        <button
          type="button"
          (click)="pwa.promptInstall()"
          class="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none text-emerald-700">install_mobile</mat-icon>
          <span>
            @if (pwa.canNativeInstall()) {
              Install Mobile App
            } @else if (pwa.isIOS()) {
              Add to iPhone Home Screen
            } @else {
              Install as Mobile App
            }
          </span>
        </button>
      }
    }

    @if (pwa.showInstallGuide()) {
      <div class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-0 sm:p-4">
        <button
          type="button"
          tabindex="-1"
          aria-label="Close mobile install instructions backdrop"
          (click)="pwa.closeInstallGuide()"
          class="fixed inset-0 w-full h-full cursor-default"
        ></button>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          class="relative z-10 w-full sm:max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl shadow-xl p-5 space-y-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <img
                src="/pwa-192x192.png"
                alt="ChromaCut App Icon"
                class="w-11 h-11 rounded-xl border border-slate-200 shrink-0"
              />
              <div>
                <h2 id="pwa-install-title" class="text-base font-bold text-slate-900">
                  Install ChromaCut Mobile App
                </h2>
                <p class="text-xs text-slate-500 mt-0.5">
                  Works full-screen &amp; offline on Android and iPhone
                </p>
              </div>
            </div>
            <button
              type="button"
              (click)="pwa.closeInstallGuide()"
              aria-label="Close install instructions"
              class="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <mat-icon class="!text-[20px] !w-[20px] !h-[20px] leading-none">close</mat-icon>
            </button>
          </div>

          @if (pwa.isIOS()) {
            <ol class="space-y-2.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <li class="flex items-start gap-2.5">
                <span class="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">1</span>
                <span>Tap the <strong>Share</strong> icon in Safari’s toolbar.</span>
              </li>
              <li class="flex items-start gap-2.5">
                <span class="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">2</span>
                <span>Scroll down and tap <strong>Add to Home Screen</strong>.</span>
              </li>
              <li class="flex items-start gap-2.5">
                <span class="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">3</span>
                <span>Tap <strong>Add</strong> to launch ChromaCut like a native app.</span>
              </li>
            </ol>
          } @else {
            <ol class="space-y-2.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <li class="flex items-start gap-2.5">
                <span class="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">1</span>
                <span>Open your browser menu (<strong>⋮</strong> in Chrome Android or <strong>Install icon</strong> in address bar).</span>
              </li>
              <li class="flex items-start gap-2.5">
                <span class="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">2</span>
                <span>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</span>
              </li>
              <li class="flex items-start gap-2.5">
                <span class="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">3</span>
                <span>ChromaCut opens standalone with full-screen touch editing and offline caching.</span>
              </li>
            </ol>
          }

          <button
            type="button"
            (click)="pwa.closeInstallGuide()"
            class="w-full min-h-[44px] py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
          >
            Got It
          </button>
        </div>
      </div>
    }
  `,
})
export class PwaInstallButton {
  readonly pwa = inject(PwaManager);
  readonly compact = input<boolean>(false);
}
