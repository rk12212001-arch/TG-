import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { detectIosPlatform } from '../core/pwa-utils';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

@Injectable({ providedIn: 'root' })
export class PwaManager {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private deferredPrompt: BeforeInstallPromptEvent | null = null;

  readonly isOnline = signal<boolean>(true);
  readonly isInstalled = signal<boolean>(false);
  readonly canNativeInstall = signal<boolean>(false);
  readonly isIOS = signal<boolean>(false);
  readonly showInstallGuide = signal<boolean>(false);
  readonly swRegistered = signal<boolean>(false);

  constructor() {
    if (!this.isBrowser) return;

    this.isOnline.set(navigator.onLine);
    this.isIOS.set(
      detectIosPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0),
    );
    this.isInstalled.set(this.checkStandaloneMode());

    window.addEventListener('online', () => this.isOnline.set(true));
    window.addEventListener('offline', () => this.isOnline.set(false));

    window.addEventListener('beforeinstallprompt', (event: Event) => {
      event.preventDefault();
      this.deferredPrompt = event as BeforeInstallPromptEvent;
      this.canNativeInstall.set(true);
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.canNativeInstall.set(false);
      this.isInstalled.set(true);
      this.showInstallGuide.set(false);
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then(() => {
          this.swRegistered.set(true);
        })
        .catch(() => {
          this.swRegistered.set(false);
        });
    }
  }

  private checkStandaloneMode(): boolean {
    const nav = navigator as Navigator & { standalone?: boolean };
    const mediaStandalone =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches;
    return mediaStandalone || nav.standalone === true;
  }

  async promptInstall(): Promise<'accepted' | 'dismissed' | 'guide'> {
    if (!this.isBrowser) return 'guide';

    if (this.deferredPrompt) {
      await this.deferredPrompt.prompt();
      const choice = await this.deferredPrompt.userChoice;
      this.deferredPrompt = null;
      this.canNativeInstall.set(false);
      if (choice.outcome === 'accepted') {
        this.isInstalled.set(true);
      }
      return choice.outcome;
    }

    this.showInstallGuide.set(true);
    return 'guide';
  }

  closeInstallGuide(): void {
    this.showInstallGuide.set(false);
  }
}
