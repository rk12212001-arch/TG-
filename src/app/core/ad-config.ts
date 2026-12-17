export type AdProviderMode = 'custom' | 'adsense' | 'off';

export interface AdSlotConfig {
  mode: AdProviderMode;
  showSidebarAd: boolean;
  customTitle: string;
  customDescription: string;
  customImageUrl: string;
  customLinkUrl: string;
  customCtaLabel: string;
  adsenseClientId: string;
  adsenseSlotId: string;
}

/**
 * Default site-wide ad configuration.
 * To publish with your own ads for all visitors, fill in your AdSense IDs
 * or custom banner details here before publishing.
 */
export const DEFAULT_AD_CONFIG: AdSlotConfig = {
  mode: 'custom',
  showSidebarAd: true,
  customTitle: 'Your Ad Space',
  customDescription: 'Place your own banner, affiliate link, or AdSense unit here.',
  customImageUrl: '',
  customLinkUrl: '',
  customCtaLabel: 'Configure Ad',
  adsenseClientId: '',
  adsenseSlotId: '',
};

/**
 * Validates external URLs to allow only safe http(s) destinations.
 */
export function sanitizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Validates image URLs (supports https/http and safe data:image/* base64 uploads).
 */
export function sanitizeAdImageUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  return sanitizeExternalUrl(trimmed);
}

/**
 * Validates Google AdSense publisher ID format (ca-pub-XXXXXXXXXXXXXXXX).
 */
export function isValidAdsenseClientId(raw: string): boolean {
  return /^ca-pub-\d{10,20}$/.test(raw.trim());
}

/**
 * Validates Google AdSense slot ID format (digits only).
 */
export function isValidAdsenseSlotId(raw: string): boolean {
  return /^\d{6,20}$/.test(raw.trim());
}
