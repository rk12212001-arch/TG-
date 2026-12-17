import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import {
  AdSlotConfig,
  DEFAULT_AD_CONFIG,
  isValidAdsenseClientId,
  sanitizeAdImageUrl,
  sanitizeExternalUrl,
} from '../core/ad-config';

const STORAGE_KEY = 'chromacut_ad_config_v1';

@Injectable({ providedIn: 'root' })
export class AdManager {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly config = signal<AdSlotConfig>(this.loadInitialConfig());
  readonly isModalOpen = signal<boolean>(false);

  constructor() {
    if (this.isBrowser) {
      const cfg = this.config();
      if (cfg.mode === 'adsense' && isValidAdsenseClientId(cfg.adsenseClientId)) {
        this.ensureAdsenseScript(cfg.adsenseClientId);
      }
    }
  }

  openSettings(): void {
    this.isModalOpen.set(true);
  }

  closeSettings(): void {
    this.isModalOpen.set(false);
  }

  saveConfig(next: AdSlotConfig): void {
    const sanitized: AdSlotConfig = {
      ...next,
      customTitle: next.customTitle.trim() || 'Sponsored',
      customDescription: next.customDescription.trim(),
      customCtaLabel: next.customCtaLabel.trim() || 'Learn More',
      customLinkUrl: sanitizeExternalUrl(next.customLinkUrl),
      customImageUrl: sanitizeAdImageUrl(next.customImageUrl),
      adsenseClientId: next.adsenseClientId.trim(),
      adsenseSlotId: next.adsenseSlotId.trim(),
    };

    this.config.set(sanitized);

    if (this.isBrowser) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
      } catch {
        // ignore storage quota errors
      }
      if (
        sanitized.mode === 'adsense' &&
        isValidAdsenseClientId(sanitized.adsenseClientId)
      ) {
        this.ensureAdsenseScript(sanitized.adsenseClientId);
      }
    }
  }

  resetConfig(): void {
    this.config.set({ ...DEFAULT_AD_CONFIG });
    if (this.isBrowser) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }

  private loadInitialConfig(): AdSlotConfig {
    if (!this.isBrowser) return { ...DEFAULT_AD_CONFIG };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_AD_CONFIG };
      const parsed = JSON.parse(raw) as Partial<AdSlotConfig>;
      return {
        ...DEFAULT_AD_CONFIG,
        ...parsed,
        customLinkUrl: sanitizeExternalUrl(parsed.customLinkUrl ?? ''),
        customImageUrl: sanitizeAdImageUrl(parsed.customImageUrl ?? ''),
      };
    } catch {
      return { ...DEFAULT_AD_CONFIG };
    }
  }

  private ensureAdsenseScript(clientId: string): void {
    if (!this.isBrowser || !isValidAdsenseClientId(clientId)) return;
    const existing = document.querySelector(
      'script[data-chromacut-adsense="true"]',
    );
    if (existing) return;

    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset['chromacutAdsense'] = 'true';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
    document.head.appendChild(script);
  }
}
