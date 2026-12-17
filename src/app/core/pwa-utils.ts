export function detectIosPlatform(
  userAgent: string,
  maxTouchPoints: number,
): boolean {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return true;
  }
  // iPadOS Safari reports Macintosh with touch points
  return /macintosh/.test(ua) && maxTouchPoints > 1;
}

export function computeViewportFitZoom(
  canvasWidth: number,
  canvasHeight: number,
  viewportWidth: number,
  viewportHeight: number,
): number {
  const safeW = Math.max(1, canvasWidth);
  const safeH = Math.max(1, canvasHeight);

  if (viewportWidth > 0 && viewportWidth < 1024) {
    const availW = Math.max(220, viewportWidth - 40);
    const availH = Math.max(220, viewportHeight - 250);
    const fit = Math.min(availW / safeW, availH / safeH, 0.85);
    return Number(Math.max(0.18, fit).toFixed(2));
  }

  const maxDim = Math.max(safeW, safeH);
  const ideal = Math.max(0.22, Math.min(1, 560 / maxDim));
  return Number(ideal.toFixed(2));
}

export function isStickyBudgetSafe(
  topBarHeight: number,
  bottomBarHeight: number,
  viewportHeight: number,
): boolean {
  if (viewportHeight <= 0) return false;
  return (topBarHeight + bottomBarHeight) / viewportHeight <= 0.15;
}
