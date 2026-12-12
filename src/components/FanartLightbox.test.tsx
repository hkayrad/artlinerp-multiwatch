import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { FanartLightbox, clampLightboxZoom, resolveLightboxNavAction } from './FanartLightbox';
import type { FanartItem } from '../types/fanart';

/**
 * Characterization of the fanart lightbox restyle (spec: docs/ui-redesign.md
 * §4.2/§4.3/§6.4, ticket #14).
 *
 * WHY these pins: the lightbox moves into the chrome language, but §6.4
 * keeps four behavior contracts — prev/next + keyboard navigation, the
 * blurred→full crossfade, and admin-only delete. The repo's logic-only
 * (server-rendered) setup cannot run the component's effects or image load
 * events, so the pins split by observability:
 *
 * - the keyboard contract is pinned at the pure `resolveLightboxNavAction`
 *   seam (same precedent as Toast's `scheduleToastDismiss`);
 * - the crossfade is pinned at its initial render state — the blurred thumb
 *   layer, the opacity-transitioning full image and the loading chip coexist
 *   while loading; the onLoad→opaque transition and the onError fallback
 *   need a DOM (the documented gap, same as ChatDrawer/Toast);
 * - nav/delete/close are pinned at markup (the onClick wiring itself is a
 *   few lines of glue that needs a DOM to observe).
 *
 * The restyle pins encode the §4.3 color discipline (sky gone as a standing
 * semantic, orange not a non-primary accent, rose confined to the danger
 * delete), the shared-layer consumption (village chip via Badge/VILLAGE_META
 * tints) and the kept motion (animate-fade-in under the global
 * prefers-reduced-motion kill switch).
 */

type LightboxProps = ComponentProps<typeof FanartLightbox>;

const noop = () => {};

const konohaItem: FanartItem = {
  id: 'f1',
  filename: 'gaara.jpg',
  url: '/uploads/fanart/gaara.jpg',
  thumbUrl: '/uploads/fanart/thumbs/gaara.jpg',
  title: 'Gaara POV',
  artist: 'Asma',
  village: 'konoha',
  description: 'RP sahne çalışması.',
  width: 800,
  height: 600,
  createdAt: '2026-11-01T12:00:00.000Z',
  uploadedBy: 'visitor',
};

function renderLightbox(overrides: Partial<LightboxProps> = {}) {
  const props: LightboxProps = {
    item: konohaItem,
    hasPrev: true,
    hasNext: true,
    isAdmin: false,
    onClose: noop,
    onPrev: noop,
    onNext: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<FanartLightbox {...props} />);
}

describe('keyboard navigation seam (§6.4)', () => {
  it('maps Escape to close and the arrow keys to prev/next', () => {
    // The keyboard contract survives the restyle: Esc closes, arrows walk
    // the gallery — these are the only keys the lightbox consumes.
    expect(resolveLightboxNavAction('Escape', true, true)).toBe('close');
    expect(resolveLightboxNavAction('ArrowLeft', true, false)).toBe('prev');
    expect(resolveLightboxNavAction('ArrowRight', false, true)).toBe('next');
  });

  it('honors the gallery ends — no wrap-around navigation', () => {
    // hasPrev/hasNext come from the parent's filtered index; pressing an
    // arrow past an end must do nothing rather than loop or jump.
    expect(resolveLightboxNavAction('ArrowLeft', false, true)).toBeNull();
    expect(resolveLightboxNavAction('ArrowRight', true, false)).toBeNull();
  });

  it('ignores unrelated keys', () => {
    expect(resolveLightboxNavAction('a', true, true)).toBeNull();
    expect(resolveLightboxNavAction('ArrowUp', true, true)).toBeNull();
    expect(resolveLightboxNavAction('Enter', true, true)).toBeNull();
  });
});

describe('prev/next + close markup (§6.4)', () => {
  it('renders the prev/next buttons with Turkish labels when navigation is available', () => {
    const html = renderLightbox();
    expect(html).toContain('aria-label="Önceki eser"');
    expect(html).toContain('aria-label="Sonraki eser"');
  });

  it('hides the nav buttons at the gallery ends and keeps close everywhere', () => {
    const html = renderLightbox({ hasPrev: false, hasNext: false });
    expect(html).not.toContain('aria-label="Önceki eser"');
    expect(html).not.toContain('aria-label="Sonraki eser"');
    // Close stays reachable at every position (button + Esc + backdrop).
    expect(html).toContain('aria-label="Kapat"');
  });

  it('keeps the original-size link with its new-tab safety attributes', () => {
    const html = renderLightbox();
    const anchor = html.match(/<a[^>]*>/)?.[0] ?? '';
    expect(anchor).toContain('href="/uploads/fanart/gaara.jpg"');
    expect(anchor).toContain('target="_blank"');
    expect(anchor).toContain('rel="noopener noreferrer"');
    expect(anchor).toContain('title="Orijinal boyutta aç"');
  });

  it('keeps the dialog contract', () => {
    const html = renderLightbox();
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-label="Gaara POV"');
    expect(html).toContain('fixed inset-0 !mt-0');
  });
});

describe('blurred→full crossfade (§6.4)', () => {
  it('shows the blurred thumb layer under the opacity-transitioning full image while loading', () => {
    const html = renderLightbox();
    // Two layers coexist during load: the blurred preview and the full
    // image fading in over it.
    expect(html.match(/<img/g)).toHaveLength(2);
    expect(html).toContain('blur-[2px]');
    expect(html).toContain('transition-opacity duration-200');
    expect(html).toContain('opacity-0');
    // The loading chip rides the same !fullLoaded state.
    expect(html).toContain('Yükleniyor...');
    expect(html).toContain('animate-spin');
  });

  it('renders a single unblurred layer when there is no distinct thumb', () => {
    const html = renderLightbox({ item: { ...konohaItem, thumbUrl: null } });
    expect(html.match(/<img/g)).toHaveLength(1);
    expect(html).not.toContain('blur-[2px]');
    expect(html).toContain('Yükleniyor...');
  });

  it('treats a thumb equal to the full url as no preview', () => {
    const html = renderLightbox({ item: { ...konohaItem, thumbUrl: konohaItem.url } });
    expect(html.match(/<img/g)).toHaveLength(1);
    expect(html).not.toContain('blur-[2px]');
  });
});

describe('admin delete (§6.4)', () => {
  it('shows the delete action to admins that carry a delete handler', () => {
    const html = renderLightbox({ isAdmin: true, onDelete: noop });
    expect(html).toContain('title="Eseri sil"');
    expect(html).toContain('>Sil<');
  });

  it('never shows delete on the public gallery surface', () => {
    // MedyaPage's image section renders the lightbox with isAdmin={false}
    // for visitors; the delete control must not appear even by accident.
    const html = renderLightbox();
    expect(html).not.toContain('Eseri sil');
    expect(html).not.toContain('>Sil<');
  });

  it('gates delete on both the admin flag and the handler', () => {
    const html = renderLightbox({ isAdmin: true });
    expect(html).not.toContain('Eseri sil');
  });
});

describe('admin move control (#35, D3)', () => {
  it('shows the move action to admins that carry a handler and a label', () => {
    const html = renderLightbox({
      isAdmin: true,
      moveActions: [{ label: 'Taşı: Ekran Görüntüleri', onMove: noop }],
    });
    // One "Taşı" dropdown trigger; destinations are listed once it opens.
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('>Taşı<');
  });

  it('never shows move on the public gallery surface', () => {
    // MedyaPage's image section renders the lightbox without move props for
    // visitors; the control must not appear even by accident.
    const html = renderLightbox({ moveActions: [{ label: 'Taşı: Eserler', onMove: noop }] });
    expect(html).not.toContain('Taşı:');
  });

  it('gates move on the admin flag, the handler and the label together', () => {
    // Same three-way gate as delete: any missing half hides the control, so
    // a half-wired admin surface can never expose a move that does nothing.
    const moveActions = [{ label: 'Taşı: Eserler', onMove: noop }];
    expect(renderLightbox({ moveActions })).not.toContain('Taşı:');
    expect(renderLightbox({ isAdmin: true, moveActions: [] })).not.toContain('Taşı:');
  });

  it('keeps move chrome neutral — rose stays delete-only (§4.3)', () => {
    const html = renderLightbox({
      isAdmin: true,
      moveActions: [{ label: 'Taşı: Eserler', onMove: noop }],
    });
    // Move is not a danger action: it must not ride the rose semantic that
    // is confined to delete.
    const moveBtn = (html.match(/<button[^>]*aria-haspopup="menu"[^>]*>/g) ?? [])[0] ?? '';
    expect(moveBtn).not.toContain('rose');
    expect(moveBtn).toContain('bg-surface');
  });
});

describe('chrome language + color discipline (§4.2/§4.3)', () => {
  it('drops the sky semantic from the original link (§4.3)', () => {
    const html = renderLightbox();
    // §4.3: sky is not a standing semantic color anymore — the external
    // link icon rides the neutral muted treatment instead.
    expect(html).not.toContain('sky-');
    const icon = html.match(/<svg[^>]*lucide-external-link[^>]*>/)?.[0] ?? '';
    expect(icon).toContain('text-slate-400');
  });

  it('keeps orange off non-primary chrome and rose confined to danger (§4.3)', () => {
    const html = renderLightbox();
    // Orange is the single primary accent: the artist line and the loading
    // spinner moved to neutral treatments (no primary action in the box).
    expect(html).not.toContain('text-orange-400');
    expect(html).not.toContain('rose-');
    const admin = renderLightbox({ isAdmin: true, onDelete: noop });
    // Rose stays the danger vocabulary (matches the shared danger variant).
    expect(admin).toContain('border-rose-500/40');
    expect(admin).toContain('text-rose-300');
  });

  it('consumes the shared village meta through the Badge primitive', () => {
    const html = renderLightbox();
    expect(html).toContain('>Konoha<');
    expect(html).toContain('bg-emerald-500/15');
    const genel = renderLightbox({ item: { ...konohaItem, village: 'genel' } });
    expect(genel).toContain('>Genel<');
    // The genel badge is the sanctioned orange-tinted outlier (Badge doc).
    expect(genel).toContain('bg-orange-500/15');
  });

  it('keeps the token chrome, the fade-in motion and the mono meta face', () => {
    const html = renderLightbox();
    // animate-fade-in is the global prefers-reduced-motion kill switch's
    // target (index.css) — dropping it would opt the overlay out of motion.
    expect(html).toContain('bg-black/90');
    expect(html).toContain('backdrop-blur-md');
    expect(html).toContain('animate-fade-in');
    // One border vocabulary across bars and image frame (Modal/Toast).
    expect(html).toContain('border-line/80');
    // §4.2: numerals/meta (date, dimensions) stay on the mono face.
    expect(html).toContain('font-mono');
    expect(html).toContain('800×600');
  });
});

describe('enhanced lightbox controls (zoom, download, filmstrip, inspector)', () => {
  it('clamps zoom values cleanly between 1x and 3x', () => {
    expect(clampLightboxZoom(0.5)).toBe(1);
    expect(clampLightboxZoom(1.5)).toBe(1.5);
    expect(clampLightboxZoom(3)).toBe(3);
    expect(clampLightboxZoom(4.5)).toBe(3);
  });

  it('renders zoom toolbar, download action, and panel toggle', () => {
    const html = renderLightbox();
    expect(html).toContain('aria-label="Yakınlaştır"');
    expect(html).toContain('aria-label="Uzaklaştır"');
    expect(html).toContain('>100%<');
    expect(html).toContain('title="Görseli indir"');
    expect(html).toContain('download="gaara.jpg"');
    expect(html).toContain('aria-label="Bilgi panelini gizle"');
  });

  it('renders gallery counter, creator filter button, and thumbnail filmstrip when provided', () => {
    const html = renderLightbox({
      currentIndex: 0,
      totalCount: 2,
      onFilterCreator: noop,
      onSelectId: noop,
      filmstripItems: [
        { id: 'f1', title: 'Gaara POV', thumbnailUrl: '/uploads/fanart/thumbs/gaara.jpg' },
        { id: 'f2', title: 'Naruto POV', thumbnailUrl: '/uploads/fanart/thumbs/naruto.jpg' },
      ],
    });
    expect(html).toContain('1 / 2');
    expect(html).toContain('title="Asma içeriklerini filtrele"');
    expect(html).toContain('aria-current="true"');
    expect(html).toContain('Naruto POV');
  });

  it('renders the Yapay Zeka status badge when item.isAi is true', () => {
    const html = renderLightbox({
      item: { ...konohaItem, isAi: true, aiSource: 'ComfyUI' },
    });
    expect(html).toContain('>Yapay Zeka<');
    expect(html).toContain('ComfyUI');
  });
});

describe('description link rendering', () => {
  it('renders http(s) URLs in the description as safe new-tab links', () => {
    // Descriptions are user free text: a pasted URL must become clickable,
    // opening in a new tab without referrer like the site's other links.
    const html = renderLightbox({
      item: { ...konohaItem, description: 'Kaynak: https://www.kick.com/artline' },
    });
    expect(html).toContain('Kaynak: ');
    expect(html).toContain(
      '<a href="https://www.kick.com/artline" target="_blank" rel="noopener noreferrer"',
    );
  });
});
