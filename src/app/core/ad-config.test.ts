import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidAdsenseClientId,
  isValidAdsenseSlotId,
  sanitizeAdImageUrl,
  sanitizeExternalUrl,
} from './ad-config';

test('sanitizeExternalUrl allows http/https and blocks javascript/data schemes', () => {
  assert.equal(sanitizeExternalUrl('https://example.com/offer'), 'https://example.com/offer');
  assert.equal(sanitizeExternalUrl('http://shop.test/deal'), 'http://shop.test/deal');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('data:text/html,<script>'), '');
  assert.equal(sanitizeExternalUrl('not-a-url'), '');
});

test('sanitizeAdImageUrl allows https and data:image URLs', () => {
  assert.equal(sanitizeAdImageUrl('https://cdn.example.com/banner.png'), 'https://cdn.example.com/banner.png');
  assert.equal(sanitizeAdImageUrl('data:image/png;base64,AAA'), 'data:image/png;base64,AAA');
  assert.equal(sanitizeAdImageUrl('javascript:void(0)'), '');
});

test('AdSense ID validators match ca-pub and numeric slot IDs', () => {
  assert.equal(isValidAdsenseClientId('ca-pub-1234567890123456'), true);
  assert.equal(isValidAdsenseClientId('pub-1234'), false);
  assert.equal(isValidAdsenseSlotId('9876543210'), true);
  assert.equal(isValidAdsenseSlotId('abc'), false);
});
