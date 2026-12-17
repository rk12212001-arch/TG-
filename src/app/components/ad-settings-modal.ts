import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  AdProviderMode,
  AdSlotConfig,
  isValidAdsenseClientId,
  isValidAdsenseSlotId,
  sanitizeExternalUrl,
} from '../core/ad-config';
import { AdManager } from '../services/ad-manager';

@Component({
  selector: 'app-ad-settings-modal',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (adManager.isModalOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      >
        <button
          type="button"
          tabindex="-1"
          aria-label="Close ad setup backdrop"
          (click)="adManager.closeSettings()"
          class="fixed inset-0 w-full h-full cursor-default"
        ></button>

        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ad-setup-title"
          class="relative z-10 bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
        >
          <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 id="ad-setup-title" class="text-base font-bold text-slate-900">
                Your Ad Slot Setup
              </h2>
              <p class="text-xs text-slate-500 mt-0.5">
                Configure your own direct banner ad or Google AdSense unit
              </p>
            </div>
            <button
              type="button"
              (click)="adManager.closeSettings()"
              aria-label="Close ad setup dialog"
              class="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <mat-icon class="!text-[20px] !w-[20px] !h-[20px] leading-none">close</mat-icon>
            </button>
          </div>

          <div class="p-5 overflow-y-auto studio-scroll space-y-4">
            <!-- Mode Tabs -->
            <div>
              <span class="block text-xs font-semibold text-slate-700 mb-1.5">
                Ad Mode
              </span>
              <div class="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                @for (m of modes; track m.id) {
                  <button
                    type="button"
                    (click)="patchDraft({ mode: m.id })"
                    [attr.aria-pressed]="draft().mode === m.id"
                    class="py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
                    [class.bg-white]="draft().mode === m.id"
                    [class.text-slate-900]="draft().mode === m.id"
                    [class.shadow-xs]="draft().mode === m.id"
                    [class.text-slate-600]="draft().mode !== m.id"
                  >
                    {{ m.label }}
                  </button>
                }
              </div>
            </div>

            @if (draft().mode === 'custom') {
              <div class="space-y-3">
                <div>
                  <label for="ad-title" class="block text-xs font-semibold text-slate-700 mb-1">
                    Ad Headline
                  </label>
                  <input
                    id="ad-title"
                    type="text"
                    [value]="draft().customTitle"
                    (input)="patchDraft({ customTitle: $any($event.target).value })"
                    class="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    placeholder="e.g. 50% Off Print Packs"
                  />
                </div>

                <div>
                  <label for="ad-desc" class="block text-xs font-semibold text-slate-700 mb-1">
                    Short Copy
                  </label>
                  <input
                    id="ad-desc"
                    type="text"
                    [value]="draft().customDescription"
                    (input)="patchDraft({ customDescription: $any($event.target).value })"
                    class="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    placeholder="Brief offer description"
                  />
                </div>

                <div>
                  <label for="ad-link" class="block text-xs font-semibold text-slate-700 mb-1">
                    Destination Link (https://)
                  </label>
                  <input
                    id="ad-link"
                    type="url"
                    [value]="draft().customLinkUrl"
                    (input)="patchDraft({ customLinkUrl: $any($event.target).value })"
                    class="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    placeholder="https://yourstore.com/promo"
                  />
                  @if (draft().customLinkUrl && !isLinkValid()) {
                    <p class="text-[11px] text-rose-600 mt-1">
                      Enter a valid http:// or https:// URL.
                    </p>
                  }
                </div>

                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label for="ad-cta" class="block text-xs font-semibold text-slate-700 mb-1">
                      Button Label
                    </label>
                    <input
                      id="ad-cta"
                      type="text"
                      [value]="draft().customCtaLabel"
                      (input)="patchDraft({ customCtaLabel: $any($event.target).value })"
                      class="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      placeholder="Visit Site"
                    />
                  </div>

                  <div>
                    <span class="block text-xs font-semibold text-slate-700 mb-1">
                      Banner Image
                    </span>
                    <label
                      class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer transition-colors"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] leading-none">image</mat-icon>
                      <span>Upload Banner</span>
                      <input
                        type="file"
                        accept="image/*"
                        class="sr-only"
                        (change)="onBannerUpload($event)"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label for="ad-image-url" class="block text-xs font-semibold text-slate-700 mb-1">
                    Or Banner Image URL
                  </label>
                  <input
                    id="ad-image-url"
                    type="url"
                    [value]="draft().customImageUrl"
                    (input)="patchDraft({ customImageUrl: $any($event.target).value })"
                    class="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    placeholder="https://example.com/banner.jpg"
                  />
                </div>
              </div>
            }

            @if (draft().mode === 'adsense') {
              <div class="space-y-3">
                <div>
                  <label for="adsense-client" class="block text-xs font-semibold text-slate-700 mb-1">
                    AdSense Publisher ID
                  </label>
                  <input
                    id="adsense-client"
                    type="text"
                    [value]="draft().adsenseClientId"
                    (input)="patchDraft({ adsenseClientId: $any($event.target).value })"
                    class="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    placeholder="ca-pub-1234567890123456"
                  />
                  @if (draft().adsenseClientId && !isClientValid()) {
                    <p class="text-[11px] text-rose-600 mt-1">
                      Must match format ca-pub- followed by 10–20 digits.
                    </p>
                  }
                </div>

                <div>
                  <label for="adsense-slot" class="block text-xs font-semibold text-slate-700 mb-1">
                    Ad Unit Slot ID
                  </label>
                  <input
                    id="adsense-slot"
                    type="text"
                    [value]="draft().adsenseSlotId"
                    (input)="patchDraft({ adsenseSlotId: $any($event.target).value })"
                    class="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    placeholder="9876543210"
                  />
                  @if (draft().adsenseSlotId && !isSlotValid()) {
                    <p class="text-[11px] text-rose-600 mt-1">
                      Slot ID should be 6–20 digits.
                    </p>
                  }
                </div>

                <p class="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-2.5 leading-relaxed">
                  Note: Direct banner ads work immediately on free subdomains, while Google AdSense approval generally requires your own top-level domain connected to your published site.
                </p>
              </div>
            }
          </div>

          <div class="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
            <button
              type="button"
              (click)="onReset()"
              class="text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
            >
              Reset Default
            </button>

            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="adManager.closeSettings()"
                class="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Cancel
              </button>
              <button
                type="button"
                (click)="onSave()"
                class="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
              >
                Save Ad Settings
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class AdSettingsModal {
  readonly adManager = inject(AdManager);
  readonly draft = signal<AdSlotConfig>({ ...this.adManager.config() });

  readonly modes: { id: AdProviderMode; label: string }[] = [
    { id: 'custom', label: 'Direct Banner' },
    { id: 'adsense', label: 'Google AdSense' },
    { id: 'off', label: 'Off' },
  ];

  constructor() {
    effect(() => {
      if (this.adManager.isModalOpen()) {
        this.draft.set({ ...this.adManager.config() });
      }
    });
  }

  patchDraft(patch: Partial<AdSlotConfig>): void {
    this.draft.update((curr) => ({ ...curr, ...patch }));
  }

  isLinkValid(): boolean {
    return sanitizeExternalUrl(this.draft().customLinkUrl) !== '';
  }

  isClientValid(): boolean {
    return isValidAdsenseClientId(this.draft().adsenseClientId);
  }

  isSlotValid(): boolean {
    return isValidAdsenseSlotId(this.draft().adsenseSlotId);
  }

  onBannerUpload(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      this.patchDraft({ customImageUrl: String(reader.result) });
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  onReset(): void {
    this.adManager.resetConfig();
    this.draft.set({ ...this.adManager.config() });
  }

  onSave(): void {
    this.adManager.saveConfig(this.draft());
    this.adManager.closeSettings();
  }
}
