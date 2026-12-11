export type AiFilterMode = 'all' | 'human' | 'ai';

export interface AiMetadataDetection {
  source: string;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export function detectAiTextMarkers(keyword: string, text: string): AiMetadataDetection | null {
  const kw = keyword.trim().toLowerCase();
  const lower = text.toLowerCase();

  if (
    lower.includes('trainedalgorithmicmedia') ||
    lower.includes('compositewithtrainedalgorithmicmedia')
  ) {
    if (lower.includes('openai') || lower.includes('dall-e') || lower.includes('chatgpt')) {
      return { source: 'OpenAI / IPTC' };
    }
    if (lower.includes('google') || lower.includes('imagen') || lower.includes('gemini')) {
      return { source: 'Google / IPTC' };
    }
    if (lower.includes('firefly') || lower.includes('adobe')) {
      return { source: 'Adobe Firefly' };
    }
    return { source: 'IPTC / C2PA' };
  }

  if (
    kw === 'parameters' &&
    text.includes('Steps:') &&
    (text.includes('Sampler:') || text.includes('CFG scale:') || text.includes('Negative prompt:'))
  ) {
    return { source: 'Stable Diffusion' };
  }

  if ((kw === 'prompt' || kw === 'workflow') && text.includes('"class_type"') && text.includes('"inputs"')) {
    return { source: 'ComfyUI' };
  }

  if (
    lower.includes('novelai') &&
    (kw === 'software' || kw === 'source' || lower.includes('"sampler"') || lower.includes('"steps"'))
  ) {
    return { source: 'NovelAI' };
  }

  if (
    lower.includes('midjourney') ||
    (text.includes('Job ID:') && (text.includes('--v ') || text.includes('--ar ')))
  ) {
    return { source: 'Midjourney' };
  }

  const toolSignatures: [string, string][] = [
    ['automatic1111', 'Automatic1111'],
    ['comfyui', 'ComfyUI'],
    ['invokeai', 'InvokeAI'],
    ['fooocus', 'Fooocus'],
    ['swarmui', 'SwarmUI'],
    ['adobe firefly', 'Adobe Firefly'],
  ];
  for (const [needle, label] of toolSignatures) {
    if (lower.includes(needle)) {
      return { source: label };
    }
  }

  if (
    lower.includes('c2pa') &&
    (lower.includes('c2pa.created') ||
      lower.includes('openai') ||
      lower.includes('dall-e') ||
      lower.includes('imagen') ||
      lower.includes('firefly'))
  ) {
    return { source: 'C2PA' };
  }

  return null;
}

async function inflateZlibBytes(compressed: Uint8Array): Promise<string> {
  if (typeof DecompressionStream !== 'function') {
    return '';
  }
  try {
    const stream = new Blob([new Uint8Array(compressed)]).stream().pipeThrough(new DecompressionStream('deflate'));
    const buffer = await new Response(stream).arrayBuffer();
    return new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  } catch {
    return '';
  }
}

function isPngSignature(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) return false;
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

/**
 * Parses PNG tEXt/zTXt/iTXt chunks and scans XMP/EXIF/C2PA header markers from
 * raw image bytes before client-side canvas compression strips them.
 */
export async function detectAiMetadataFromBytes(
  bytes: Uint8Array
): Promise<AiMetadataDetection | null> {
  const decoder = new TextDecoder('latin1');
  const utf8Decoder = new TextDecoder('utf-8', { fatal: false });

  if (isPngSignature(bytes)) {
    let offset = 8;
    let chunks = 0;
    while (offset + 8 <= bytes.length && chunks < 256) {
      chunks++;
      const length = readUint32BE(bytes, offset);
      const type = decoder.decode(bytes.subarray(offset + 4, offset + 8));
      const dataStart = offset + 8;
      const dataEnd = dataStart + length;
      if (type === 'IEND' || dataEnd > bytes.length) break;

      if (type === 'tEXt' || type === 'zTXt' || type === 'iTXt') {
        const chunkData = bytes.subarray(dataStart, Math.min(dataEnd, dataStart + 512 * 1024));
        const nullIdx = chunkData.indexOf(0);
        if (nullIdx > 0) {
          const keyword = decoder.decode(chunkData.subarray(0, nullIdx));
          const rest = chunkData.subarray(nullIdx + 1);
          let text = '';
          if (type === 'tEXt') {
            text = utf8Decoder.decode(rest);
          } else if (type === 'zTXt' && rest.length > 2) {
            text = await inflateZlibBytes(rest.subarray(1));
          } else if (type === 'iTXt' && rest.length >= 2) {
            const compFlag = rest[0];
            const afterFlags = rest.subarray(2);
            const langEnd = afterFlags.indexOf(0);
            if (langEnd >= 0) {
              const afterLang = afterFlags.subarray(langEnd + 1);
              const transEnd = afterLang.indexOf(0);
              if (transEnd >= 0) {
                const payload = afterLang.subarray(transEnd + 1);
                text = compFlag === 1 ? await inflateZlibBytes(payload) : utf8Decoder.decode(payload);
              }
            }
          }
          if (text) {
            const hit = detectAiTextMarkers(keyword, text);
            if (hit) return hit;
          }
        }
      }

      offset = dataEnd + 4;
    }
  }

  const rawText = decoder.decode(bytes);
  return detectAiTextMarkers('xmp', rawText);
}

/**
 * Reads bounded metadata slices from a raw File (up to 512 KB head + 256 KB tail,
 * or up to 2 MB for PNGs where metadata chunks precede/trail IDAT) and detects
 * AI generator metadata without buffering large images completely.
 */
export async function detectAiMetadataInFile(file: File): Promise<AiMetadataDetection | null> {
  try {
    if (file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')) {
      const headSize = Math.min(file.size, 1536 * 1024);
      const headBuf = await file.slice(0, headSize).arrayBuffer();
      const headHit = await detectAiMetadataFromBytes(new Uint8Array(headBuf));
      if (headHit) return headHit;
      if (file.size > headSize) {
        const tailStart = Math.max(headSize, file.size - 256 * 1024);
        const tailBuf = await file.slice(tailStart, file.size).arrayBuffer();
        const tailText = new TextDecoder('latin1').decode(new Uint8Array(tailBuf));
        return detectAiTextMarkers('xmp', tailText);
      }
      return null;
    }

    const headSize = Math.min(file.size, 512 * 1024);
    const headBuf = await file.slice(0, headSize).arrayBuffer();
    const headBytes = new Uint8Array(headBuf);
    if (file.size <= headSize) {
      return detectAiMetadataFromBytes(headBytes);
    }
    const tailStart = Math.max(headSize, file.size - 256 * 1024);
    const tailBuf = await file.slice(tailStart, file.size).arrayBuffer();
    const tailBytes = new Uint8Array(tailBuf);
    const combined = new Uint8Array(headBytes.length + tailBytes.length);
    combined.set(headBytes, 0);
    combined.set(tailBytes, headBytes.length);
    return detectAiMetadataFromBytes(combined);
  } catch {
    return null;
  }
}
