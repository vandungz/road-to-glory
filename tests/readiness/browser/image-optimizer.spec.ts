import { test, expect } from '@playwright/test';

test('patched image optimizer resizes a real transparent game asset', async ({ request, page }) => {
  const response = await request.get('/_next/image', {
    params: { url: '/media/editorial/heritage-run-trimmed.webp', w: '384', q: '75' },
    headers: { Accept: 'image/webp' },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('image/webp');
  const bytes = await response.body();
  expect(bytes.subarray(0, 4).toString()).toBe('RIFF');
  expect(bytes.subarray(8, 12).toString()).toBe('WEBP');
  // Browser decoding verifies both codec output and the requested resize.

  const size = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = 'data:image/webp;base64,' + base64;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  }, bytes.toString('base64'));
  expect(size.width).toBe(384);
  expect(size.height).toBeGreaterThan(0);

});

test('image optimizer rejects unapproved external sources and invalid sizes', async ({ request }) => {
  for (const params of [
    { url: 'https://example.invalid/private', w: '384', q: '75' },
    { url: '/media/editorial/heritage-run-trimmed.webp', w: '999999', q: '75' },
  ]) {
    const response = await request.get('/_next/image', { params });
    expect(response.status()).toBe(400);
  }
});
