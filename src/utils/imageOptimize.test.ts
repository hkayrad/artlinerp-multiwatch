import { describe, it, expect } from 'vitest';
import {
  CARD_UPLOAD_MAX_EDGE,
  computeScaledDimensions,
  optimizeCardImageForUpload,
} from './imageOptimize';

describe('computeScaledDimensions', () => {
  it('keeps dimensions unchanged when within maxEdge', () => {
    expect(computeScaledDimensions(800, 1200, CARD_UPLOAD_MAX_EDGE)).toEqual({
      width: 800,
      height: 1200,
      resized: false,
    });
    expect(computeScaledDimensions(832, 1193, CARD_UPLOAD_MAX_EDGE)).toEqual({
      width: 832,
      height: 1193,
      resized: false,
    });
  });

  it('scales portrait and landscape dimensions proportionally to fit maxEdge', () => {
    expect(computeScaledDimensions(2400, 3600, 1200)).toEqual({
      width: 800,
      height: 1200,
      resized: true,
    });
    expect(computeScaledDimensions(3000, 1500, 1200)).toEqual({
      width: 1200,
      height: 600,
      resized: true,
    });
  });
});

describe('optimizeCardImageForUpload', () => {
  it('returns GIFs and non-browser inputs untouched without throwing', async () => {
    const gif = new File([new Uint8Array([71, 73, 70])], 'anim.gif', { type: 'image/gif' });
    const png = new File([new Uint8Array([137, 80, 78, 71])], 'card.png', { type: 'image/png' });

    await expect(optimizeCardImageForUpload(gif)).resolves.toBe(gif);
    await expect(optimizeCardImageForUpload(png)).resolves.toBe(png);
  });
});
