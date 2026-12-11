import { describe, it, expect } from 'vitest';
import {
  detectAiMetadataFromBytes,
  detectAiTextMarkers,
} from './aiMetadataDetector';

function buildPngWithTextChunk(keyword: string, text: string): Uint8Array {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const enc = new TextEncoder();
  const kwBytes = enc.encode(keyword);
  const txtBytes = enc.encode(text);
  const data = new Uint8Array(kwBytes.length + 1 + txtBytes.length);
  data.set(kwBytes, 0);
  data[kwBytes.length] = 0;
  data.set(txtBytes, kwBytes.length + 1);

  const chunk = new Uint8Array(4 + 4 + data.length + 4);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  chunk.set(enc.encode('tEXt'), 4);
  chunk.set(data, 8);

  const iend = new Uint8Array([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0]);
  const out = new Uint8Array(sig.length + chunk.length + iend.length);
  out.set(sig, 0);
  out.set(chunk, sig.length);
  out.set(iend, sig.length + chunk.length);
  return out;
}

describe('detectAiMetadataFromBytes & detectAiTextMarkers', () => {
  it('detects Stable Diffusion parameters chunk in PNGs', async () => {
    const png = buildPngWithTextChunk(
      'parameters',
      '1girl, konoha headband\nNegative prompt: blurry\nSteps: 28, Sampler: Euler a, CFG scale: 7'
    );
    await expect(detectAiMetadataFromBytes(png)).resolves.toEqual({
      source: 'Stable Diffusion',
    });
  });

  it('detects ComfyUI workflow/prompt JSON chunks in PNGs', async () => {
    const png = buildPngWithTextChunk(
      'prompt',
      '{"3":{"class_type":"KSampler","inputs":{"steps":20}}}'
    );
    await expect(detectAiMetadataFromBytes(png)).resolves.toEqual({
      source: 'ComfyUI',
    });
  });

  it('detects NovelAI software chunk and IPTC trainedAlgorithmicMedia in XMP', async () => {
    const novelAiPng = buildPngWithTextChunk('Software', 'NovelAI');
    await expect(detectAiMetadataFromBytes(novelAiPng)).resolves.toEqual({
      source: 'NovelAI',
    });

    expect(
      detectAiTextMarkers(
        'xmp',
        '<xmp><Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType><exif>Google Imagen</exif></xmp>'
      )
    ).toEqual({ source: 'Google / IPTC' });
  });

  it('does not false-positive on normal editing software metadata', async () => {
    const photoshopPng = buildPngWithTextChunk('Software', 'Adobe Photoshop 25.0');
    await expect(detectAiMetadataFromBytes(photoshopPng)).resolves.toBeNull();
    expect(detectAiTextMarkers('Software', 'CLIP STUDIO PAINT')).toBeNull();
  });
});
