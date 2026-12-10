import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { FanartUploadModal } from './FanartUploadModal';

/**
 * Characterization of the fanart upload move onto the shared Modal
 * (spec: docs/ui-redesign.md §5.2/§6.4/§7, ticket #12).
 *
 * WHY these pins: ticket #12 moves the form off its ad-hoc shell onto the
 * shared Modal primitive, which owns the overlay, the title bar and the
 * Esc + backdrop-mousedown close. The legacy shell additionally refused to
 * close mid-submission; the primitive always honors close requests, so the
 * form passes a guarded `onClose` (the pattern documented on Modal itself).
 * What this repo's logic-only (server-rendered) setup can pin is the
 * delegation contract — the open modal IS a shared-Modal render (title-bar
 * markers the legacy shell never carried: row `shrink-0`, `min-w-0` /
 * `truncate` title, `shrink-0` close; primitive-owned `aria-labelledby`
 * via useId) — plus the preserved feature surface: pending notice,
 * drag-and-drop zone, honeypot, village picker and submit gating. The guard
 * wiring and the preview / title-autofill interactions need a DOM to
 * observe — the same documented gap as Toast.test.tsx / ChatDrawer.test.tsx.
 */

type UploadProps = ComponentProps<typeof FanartUploadModal>;

const noop = () => {};

function renderUpload(overrides: Partial<UploadProps> = {}) {
  const props: UploadProps = {
    isOpen: true,
    isAdmin: false,
    source: 'fanart',
    onClose: noop,
    onUploaded: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<FanartUploadModal {...props} />);
}

/** Opening tag of the first button whose tag contains `needle`. */
function buttonTag(html: string, needle: string) {
  const tags = html.match(/<button[^>]*>/g) ?? [];
  return tags.find(t => t.includes(needle)) ?? '';
}

/** Standalone `disabled` attribute (class names like `disabled:opacity-40` must not count). */
function isDisabledAttr(attrs: string) {
  return /(^|\s)disabled(\s|=|$)/.test(attrs);
}

describe('FanartUploadModal on the shared Modal (§5.2)', () => {
  it('mounts the open form inside the shared Modal title bar', () => {
    const html = renderUpload();

    // Dialog semantics ride the primitive.
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');

    // The title bar is the primitive's: row `shrink-0`, `min-w-0` title
    // wrapper, `truncate` heading and `shrink-0` close are Modal-only
    // markers — the legacy ad-hoc shell carried none of them.
    expect(
      html
    ).toContain('justify-between gap-2 px-4 py-3 border-b border-line/80 bg-page/60 shrink-0');
    expect(html).toContain('flex items-center gap-2 min-w-0');
    expect(html).toMatch(/<h2[^>]*truncate[^>]*>Fanart Gönder<\/h2>/);
    expect(buttonTag(html, 'aria-label="Kapat"')).toContain('shrink-0');

    // The form body stays the scrollable region inside the primitive's
    // max-h-[92dvh] flex card — same overflow contract as the legacy shell.
    // (Ticket 7 design pass: p-4 space-y-3.5 → p-5 space-y-4, the airy
    // whitespace bump; the overflow contract is what this pin guards.)
    expect(html).toContain('p-5 space-y-4 overflow-y-auto');

    // Visitor-facing title; the admin variant swaps it.
    expect(html).not.toContain('Doğrudan Fanart Yükle');
    expect(renderUpload({ isAdmin: true })).toContain('Doğrudan Fanart Yükle');
  });

  it('parameterizes titles per image source (#34)', () => {
    // One component, two domains: the screenshots source swaps titles
    // (visitor CTA + admin publish) while the shared feature surface —
    // notice, drop zone, village picker, gating — stays identical. The
    // parameterization is labels + endpoint only, so a mis-wired source
    // shows up here first.
    const screenshots = renderUpload({ source: 'screenshots' });
    const screenshotsAdmin = renderUpload({ source: 'screenshots', isAdmin: true });

    expect(screenshots).toMatch(/<h2[^>]*truncate[^>]*>Ekran Görüntüsü Gönder<\/h2>/);
    expect(screenshotsAdmin).toContain('Doğrudan Ekran Görüntüsü Yükle');
    // Source-independent surfaces keep their verbatim copy.
    expect(screenshots).toContain('Görseli sürükleyip bırakın veya seçin');
    expect(screenshots).toContain('Köy Etiketi');
    expect(screenshots).toContain('Onaya Gönder');
    // The fanart source carries no screenshots vocabulary.
    expect(renderUpload()).not.toContain('Ekran Görüntüsü');
  });

  it('lets the primitive own the title wiring — no hardcoded title id', () => {
    const html = renderUpload();
    // aria-labelledby must point at an element that exists, whatever id
    // scheme the primitive picks (useId). The legacy hardcoded id is gone:
    // a static id would collide if two shared-Modal consumers ever render
    // at once.
    const labelledby = html.match(/aria-labelledby="([^"]+)"/)?.[1] ?? '';
    expect(labelledby).not.toBe('');
    expect(html).toContain(`id="${labelledby}"`);
    expect(html).not.toContain('fanart-upload-title');
  });

  it('renders nothing when closed — the mount/unmount lifecycle belongs to the primitive', () => {
    expect(renderUpload({ isOpen: false })).toBe('');
  });
});

describe('FanartUploadModal feature parity (§6.4)', () => {
  it('keeps the pending notice for both audiences', () => {
    // The pending-notice behavior is the trust contract with visitors:
    // submissions are held for admin approval, admins publish directly.
    // Ticket #26 palette pass: the notice is a neutral status strip — the
    // emerald/amber tints were §4.2 village-only violations; the audience
    // distinction lives in the icon + copy, not the tint.
    const visitor = renderUpload();
    expect(visitor).toContain('Gönderiniz yönetici onayından sonra galeride yayınlanır.');
    expect(visitor).toContain('border-line bg-page/60 text-xs text-slate-300');

    const admin = renderUpload({ isAdmin: true });
    expect(admin).toContain('Yönetici oturumu açık: Eser doğrudan galeriye yayınlanır.');
    expect(admin).toContain('border-line bg-page/60 text-xs text-slate-300');
  });

  it('keeps the drag-and-drop zone with the hidden file picker', () => {
    const html = renderUpload();
    expect(html).toContain('Görseli sürükleyip bırakın veya seçin');
    expect(html).toContain('JPG, PNG, WEBP, GIF · Maksimum 8 MB');
    expect(html).toContain('border-2 border-dashed');
    // The picker input stays hidden behind the drop zone.
    expect(html).toMatch(
      /<input[^>]*type="file"[^>]*accept="image\/jpeg,image\/png,image\/webp,image\/gif"[^>]*>/
    );
  });

  it('keeps the honeypot field invisible to humans and wired to the form', () => {
    // Anti-spam trap (§7: the API contract includes the honeypot): hidden,
    // out of the tab order, never autofilled — the bot still sees it.
    const html = renderUpload();
    expect(html).toMatch(/<div class="hidden" aria-hidden="true">/);
    expect(html).toContain('>Website<');
    // Case-insensitive: React's SSR serializer keeps `autoComplete` in
    // camelCase while lowercasing `tabindex` — casing is not the contract.
    expect(html).toMatch(
      /<input[^>]*id="fanart-website"[^>]*tabindex="-1"[^>]*autocomplete="off"/i
    );
  });

  it('keeps the village picker with meta-driven labels and the Konoha default', () => {
    const html = renderUpload();
    expect(html).toContain('Köy Etiketi');
    expect(html).toContain('>Konoha<');
    expect(html).toContain('>Suna<');
    expect(html).toContain('>Genel<');
    // Default selection rides VILLAGE_META.activeClass (Konoha emerald);
    // unselected chips stay on the neutral page treatment.
    expect(html).toContain('bg-emerald-500 text-slate-950 font-bold border-emerald-400');
    expect(html).toContain('bg-page border-line text-slate-300 hover:bg-raised');
  });

  it('keeps the required-field labels and the submit gating', () => {
    const html = renderUpload();
    expect(html).toContain('Eser Başlığı *');
    expect(html).toContain('Çizer / Sanatçı *');
    expect(html).toContain('Açıklama (İsteğe Bağlı)');
    // Client-side validation entry points: the text inputs stay required
    // (browser gate) and submit stays disabled until a file is chosen.
    expect(html).toMatch(/<input[^>]*id="fanart-title"[^>]*required/);
    expect(html).toMatch(/<input[^>]*id="fanart-artist"[^>]*required/);
    const submitTag =
      (html.match(/<button[^>]*>/g) ?? []).find(t => t.includes('type="submit"')) ?? '';
    expect(isDisabledAttr(submitTag)).toBe(true);
    // İptal stays available outside submission.
    const iptalAttrs = html.match(/<button([^>]*)>İptal/)?.[1] ?? '';
    expect(iptalAttrs).not.toBe('');
    expect(isDisabledAttr(iptalAttrs)).toBe(false);
  });

  it('keeps the audience-specific submit labels', () => {
    // Visitors send for approval; admins publish directly (§6.4).
    expect(renderUpload()).toContain('Onaya Gönder');
    expect(renderUpload({ isAdmin: true })).toContain('Galeriye Yayınla');
  });
});
