import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { VideoUploadModal, VideoLinkFeedback } from './VideoUploadModal';
import { VIDEO_LINK_ERROR } from '../services/videoService';

/**
 * Characterization of the link-only video submission form (#37, revision 1).
 *
 * WHY these pins: revision 1 removed direct file uploads — the form is a URL
 * input plus metadata, so the acceptance surface is (a) NO file input exists
 * anywhere in the modal, (b) the client-side pre-validation feedback tells
 * the user which player will play the link before submit (the server stays
 * authoritative — detectVideoSource mirrors parse_video_link 1:1), and (c)
 * the shared feature surface the image modals established carries over:
 * shared Modal mount, pending notice, honeypot, village picker, submit
 * gating, audience-specific titles. The guard wiring and the actual submit
 * round trip need a DOM/network — the service wire contract is pinned in
 * videoService.test.ts (same documented split as FanartUploadModal).
 */

type UploadProps = ComponentProps<typeof VideoUploadModal>;

const noop = () => {};

function renderUpload(overrides: Partial<UploadProps> = {}) {
  const props: UploadProps = {
    isOpen: true,
    isAdmin: false,
    onClose: noop,
    onUploaded: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<VideoUploadModal {...props} />);
}

/** Standalone `disabled` attribute (class names like `disabled:opacity-40` must not count). */
function isDisabledAttr(attrs: string) {
  return /(^|\s)disabled(\s|=|$)/.test(attrs);
}

describe('VideoUploadModal link-only form (#37, revision 1)', () => {
  it('mounts the open form inside the shared Modal with audience titles', () => {
    const html = renderUpload();

    // Dialog semantics ride the primitive (same contract as FanartUploadModal).
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toMatch(/<h2[^>]*truncate[^>]*>Video Gönder<\/h2>/);
    expect(html).toContain('p-5 space-y-4 overflow-y-auto');

    // The admin variant swaps the title (admins publish directly).
    expect(html).not.toContain('Doğrudan Video Yükle');
    expect(renderUpload({ isAdmin: true })).toContain('Doğrudan Video Yükle');
  });

  it('has no file input anywhere — submissions are links only', () => {
    // Revision 1: the chunked-upload draft is out of scope; a file field
    // reappearing here would mean the modal drifted back to upload mode.
    const html = renderUpload();
    expect(html).not.toMatch(/<input[^>]*type="file"/);
    expect(html).not.toContain('Görseli sürükleyip bırakın');
    // The link input is the primary field: type=url, required, maxLength 500.
    // Case-insensitive: the SSR serializer keeps `maxLength` camelCase while
    // lowercasing `required` — casing is not the contract (same precedent as
    // the honeypot pin in FanartUploadModal.test).
    expect(html).toMatch(
      /<input[^>]*id="video-link"[^>]*type="url"[^>]*maxlength="500"[^>]*required/i
    );
    // The allowlist hint and Streamable highlight stay visible under the input.
    expect(html).toContain('Desteklenen kaynaklar:');
    expect(html).toContain('https://streamable.com/');
    expect(html).toContain(
      'YouTube, Vimeo veya Streamable bağlantısı ya da doğrudan .mp4/.webm/.ogg video adresi.'
    );
  });

  it('keeps the pending notice and the audience-specific submit labels', () => {
    const visitor = renderUpload();
    expect(visitor).toContain('Gönderiniz yönetici onayından sonra galeride yayınlanır.');
    expect(visitor).toContain('Onaya Gönder');

    const admin = renderUpload({ isAdmin: true });
    expect(admin).toContain('Yönetici oturumu açık: Video doğrudan galeriye yayınlanır.');
    expect(admin).toContain('Galeriye Yayınla');
  });

  it('keeps the honeypot field invisible to humans and wired to the form', () => {
    // Anti-spam trap (same §7 contract as the image modals): hidden, out of
    // the tab order, never autofilled — the bot still sees it.
    const html = renderUpload();
    expect(html).toMatch(/<div class="hidden" aria-hidden="true">/);
    expect(html).toContain('>Website<');
    expect(html).toMatch(
      /<input[^>]*id="video-website"[^>]*tabindex="-1"[^>]*autocomplete="off"/i
    );
  });

  it('keeps the village picker with the Konoha default and the required labels', () => {
    const html = renderUpload();
    expect(html).toContain('Köy Etiketi');
    expect(html).toContain('>Konoha<');
    expect(html).toContain('>Suna<');
    expect(html).toContain('>Genel<');
    // Default selection rides VILLAGE_META.activeClass (Konoha emerald).
    expect(html).toContain('bg-emerald-500 text-slate-950 font-bold border-emerald-400');
    // D8 vocabulary: the video domain renames artist→uploader.
    expect(html).toContain('Video Başlığı *');
    expect(html).toContain('İçerik Sahibi / Kanal *');
    expect(html).toContain('İçerik Sahibi Bağlantısı (İsteğe Bağlı)');
    expect(html).toContain('Gönderen (Farklıysa)');
    expect(html).toContain('Açıklama (İsteğe Bağlı)');
    expect(html).toMatch(/<input[^>]*id="video-title"[^>]*required/);
    expect(html).toMatch(/<input[^>]*id="video-uploader"[^>]*required/);
  });

  it('gates submit until a link is entered', () => {
    const html = renderUpload();
    const submitTag =
      (html.match(/<button[^>]*>/g) ?? []).find(t => t.includes('type="submit"')) ?? '';
    // Initial state: empty link input → submit disabled (client gate; the
    // service re-validates before the network call).
    expect(isDisabledAttr(submitTag)).toBe(true);
    // İptal stays available outside submission.
    const iptalAttrs = html.match(/<button([^>]*)>İptal/)?.[1] ?? '';
    expect(iptalAttrs).not.toBe('');
    expect(isDisabledAttr(iptalAttrs)).toBe(false);
  });
});

describe('VideoLinkFeedback playback-mode seam (#37)', () => {
  it('renders nothing for an empty input', () => {
    expect(renderToStaticMarkup(<VideoLinkFeedback url="   " />)).toBe('');
  });

  it('names the iframe player for platform embeds', () => {
    const html = renderToStaticMarkup(
      <VideoLinkFeedback url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />
    );
    expect(html).toContain('Gömülü oynatıcı ile izlenecek (YouTube/Vimeo/Streamable).');
    // Feedback, not an error: no rose semantic on the valid path.
    expect(html).not.toContain('rose');
  });

  it('names the HTML5 player for direct video URLs', () => {
    const html = renderToStaticMarkup(
      <VideoLinkFeedback url="https://cdn.example.com/clip.mp4" />
    );
    expect(html).toContain('HTML5 oynatıcı ile izlenecek (doğrudan video).');
    expect(html).not.toContain('rose');
  });

  it('blocks unknown shapes with the server-copy error before submit', () => {
    // The pre-validation shows the exact error the server would return —
    // the user learns the allowlist without burning a round trip (and, for
    // visitors, without burning rate-limit quota).
    const html = renderToStaticMarkup(
      <VideoLinkFeedback url="https://example.com/not-a-video" />
    );
    expect(html).toContain(VIDEO_LINK_ERROR);
    expect(html).toContain('rose');
  });
});