import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeViewportFitZoom,
  detectIosPlatform,
  isStickyBudgetSafe,
} from './pwa-utils';

test('detectIosPlatform identifies iPhone, iPad, and touch-capable iPadOS', () => {
  assert.equal(
    detectIosPlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
      5,
    ),
    true,
  );
  assert.equal(
    detectIosPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      5,
    ),
    true,
  );
  assert.equal(
    detectIosPlatform(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36',
      5,
    ),
    false,
  );
});

test('computeViewportFitZoom fits 1080x1080 canvas cleanly inside 390x844 mobile viewport', () => {
  const mobileZoom = computeViewportFitZoom(1080, 1080, 390, 844);
  assert.ok(mobileZoom * 1080 <= 360, `Expected <=360px, got ${mobileZoom * 1080}`);
  assert.ok(mobileZoom >= 0.25 && mobileZoom <= 0.35);

  const desktopZoom = computeViewportFitZoom(1080, 1080, 1440, 900);
  assert.equal(desktopZoom, 0.52);
});

test('isStickyBudgetSafe enforces <= 15% mobile sticky surface cap', () => {
  assert.equal(isStickyBudgetSafe(52, 60, 844), true); // 13.27%
  assert.equal(isStickyBudgetSafe(72, 80, 844), false); // 18.0%
});
