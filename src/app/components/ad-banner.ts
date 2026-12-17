import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  isValidAdsenseClientId,
  isValidAdsenseSlotId,
} from '../core/ad-config';
import { AdManager } from '../services/ad-manager';

@Component({
  selector: 'app-ad-banner',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="p-3 border-t border-slate-200 bg-slate-50/70 shrink-0">
      @let cfg = adManager.config();

      @if (cfg.mode === 'off' || !cfg.showSidebarAd) {
        <div class="flex items-center justify-between text-[11px] text-slate-400">
          <span>Ad slot hidden</span>
          <button
            type="button"
            (click)="adManager.openSettings()"
            class="font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
          >
            Ad Setup
          </button>
        </div>
      } @else if (cfg.mode === 'adsense') {
        <div class="rounded-xl border border-slate-200 bg-white p-2.5">
          <div class="flex items-center justify-between mb-1.5">
            <span class="text-[11px] text-slate-400">Sponsored · AdSense</span>
            <button
              type="button"
              (click)="adManager.openSettings()"
              aria-label="Edit ad settings"
              class="text-[11px] font-medium text-slate-500 hover:text-slate-900"
            >
              Edit
            </button>
          </div>

          @if (hasValidAdsense()) {
            <ins
              class="adsbygoogle block w-full min-h-[96px]"
              [attr.data-ad-client]="cfg.adsenseClientId"
              [attr.data-ad-slot]="cfg.adsenseSlotId"
              data-ad-format="auto"
              data-full-width-responsive="true"
            ></ins>
          } @else {
            <button
              type="button"
              (click)="adManager.openSettings()"
              class="w-full py-4 px-2 rounded-lg border border-dashed border-slate-200 text-center text-xs text-slate-500 hover:border-emerald-400 hover:text-slate-800 transition-colors"
            >
              Enter AdSense ID &amp; Slot
            </button>
          }
        </div>
      } @else {
        <!-- Custom Banner / Direct Ad -->
        <div class="rounded-xl border border-slate-200 bg-white p-2.5">
          <div class="flex items-center justify-between mb-1.5">
            <span class="text-[11px] text-slate-400">Ad · Direct Slot</span>
            <button
              type="button"
              (click)="adManager.openSettings()"
              class="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-emerald-700 transition-colors"
            >
              <mat-icon class="!text-[13px] !w-[13px] !h-[13px] leading-none">tune</mat-icon>
              <span>Edit</span>
            </button>
          </div>

          @if (cfg.customLinkUrl) {
            <a
              [href]="cfg.customLinkUrl"
              target="_blank"
              rel="noopener noreferrer sponsored"
              class="block group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg"
            >
              @if (cfg.customImageUrl) {
                <div class="mb-2 rounded-lg overflow-hidden border border-slate-100 bg-slate-50 max-h-24 flex items-center justify-center">
                  <img
                    [src]="cfg.customImageUrl"
                    [alt]="cfg.customTitle"
                    referrerpolicy="no-referrer"
                    class="w-full h-24 object-cover"
                  />
                </div>
              }
              <div class="text-xs font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors truncate">
                {{ cfg.customTitle }}
              </div>
              @if (cfg.customDescription) {
                <p class="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                  {{ cfg.customDescription }}
                </p>
              }
              <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 mt-1.5">
                <span>{{ cfg.customCtaLabel }}</span>
                <mat-icon class="!text-[13px] !w-[13px] !h-[13px] leading-none">open_in_new</mat-icon>
              </span>
            </a>
          } @else {
            <button
              type="button"
              (click)="adManager.openSettings()"
              class="w-full text-left rounded-lg border border-dashed border-slate-200 hover:border-emerald-400 bg-slate-50/70 hover:bg-emerald-50/40 p-2.5 transition-colors"
            >
              <div class="text-xs font-semibold text-slate-800">
                {{ cfg.customTitle }}
              </div>
              <p class="text-[11px] text-slate-500 mt-0.5 leading-snug">
                {{ cfg.customDescription }}
              </p>
              <span class="inline-block text-[11px] font-semibold text-emerald-700 mt-1.5">
                Set Up Own Ad
              </span>
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class AdBanner {
  readonly adManager = inject(AdManager);

  readonly hasValidAdsense = computed(() => {
    const cfg = this.adManager.config();
    return (
      isValidAdsenseClientId(cfg.adsenseClientId) &&
      isValidAdsenseSlotId(cfg.adsenseSlotId)
    );
  });
}
