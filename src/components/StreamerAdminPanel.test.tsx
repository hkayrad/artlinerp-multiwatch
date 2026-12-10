import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { StreamerAdminPanel, StreamerEditModal } from './StreamerAdminPanel';
import type { StreamItem } from '../config/siteConfig';

/**
 * Characterization of the admin consistency pass (spec: docs/ui-redesign.md
 * §5.2/§6.5, ticket #15).
 *
 * WHY these pins: the streamer admin surface is a consistency pass, not a
 * redesign — the ticket's acceptance criteria are (a) tokens/primitives
 * applied, (b) the edit modal moved onto the shared Modal primitive, and
 * (c) the roster CRUD surface (add form, village filter pills with counts,
 * search, rows, edit/delete affordances) unchanged 1:1. Server-rendered
 * markup is the only observable surface without jsdom, so the pins cover
 * exactly that: the CRUD controls and their Turkish labels, the token
 * chrome (no raw ninja-* classes left), the Button-primitive markers on the
 * adoptable action buttons, and — via the extracted StreamerEditModal seam
 * (the parent gates the dialog on internal state, unreachable in SSR) — the
 * Modal delegation contract: role=dialog + aria-modal + aria-labelledby,
 * the size="md" card, the title-bar close button, and the Kaydet busy gate.
 *
 * The compact row icon buttons and the village filter pills keep their
 * hand-rolled classes on purpose: the Button primitive's base padding does
 * not compress to h-7/h-8 geometry without a class conflict, and the pills
 * carry the count badges the ticket keeps as-is.
 */

type PanelProps = ComponentProps<typeof StreamerAdminPanel>;

const noop = () => {};

const konohaStreamer: StreamItem = {
  id: 'k1',
  name: 'Hokage POV',
  channel: 'hokage',
  platform: 'kick',
  village: 'konoha',
  roleTag: 'Kazekage',
  isDefaultActive: true,
};

const sunaStreamer: StreamItem = {
  id: 's1',
  name: 'Gaara POV',
  channel: 'gaara',
  platform: 'twitch',
  village: 'suna',
};

const digerStreamer: StreamItem = {
  id: 'd1',
  name: 'ANBU Lideri',
  channel: 'anbu',
  platform: 'kick',
  village: 'diger',
};

function renderPanel(overrides: Partial<PanelProps> = {}) {
  const props: PanelProps = {
    rosterStreams: [konohaStreamer, sunaStreamer, digerStreamer],
    onStreamersChange: noop,
    onNotify: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<StreamerAdminPanel {...props} />);
}

/** The first button element (tag + content) whose markup contains `needle`. */
function buttonTag(html: string, needle: string) {
  const tags = html.match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? [];
  return tags.find(t => t.includes(needle)) ?? '';
}

/** Markers rendered only by the shared Button primitive (ui/Button.tsx). */
const BUTTON_BASE_MARKERS = ['justify-center', 'py-2'];

describe('StreamerAdminPanel CRUD surface — unchanged (ticket keep-list)', () => {
  it('keeps the add-streamer form: fields, default-active toggle and submit', () => {
    const html = renderPanel();
    expect(html).toContain('>Yeni Yayıncı Ekle<');
    expect(html).toContain('Derleme gerekmeden anında kadroya eklenir');
    expect(html).toContain('placeholder="Karakter / İsim (örn: Akio Akasaki)"');
    expect(html).toContain('placeholder="Kanal adı veya link (örn: zade)"');
    expect(html).toContain('placeholder="Rol (örn: Jonin)"');
    expect(html).toContain('>Sayfa açılışında varsayılan olarak açık gelsin<');
    expect(html).toContain('>Yayıncı Ekle<');
  });

  it('keeps the village filter pills with their count badges and the search field', () => {
    const html = renderPanel();
    // Labels come from VILLAGE_META (ticket #1 consolidation); counts ride
    // the pills — the ticket keeps both structure and counts as-is.
    expect(html).toContain('>Tümü<');
    expect(html).toContain('>Konoha<');
    expect(html).toContain('>Suna<');
    expect(html).toContain('>Diğer<');
    expect(html).toContain('>3<'); // Tümü
    expect(html).toContain('>1<'); // Konoha / Suna / Diğer: one each
    expect(html).toContain('placeholder="İsim, kanal veya rol ara..."');
    // The default Tümü pill carries the orange accent active state.
    expect(buttonTag(html, '>Tümü<')).toContain('bg-orange-500 text-white border-orange-400');
  });

  it('keeps the streamer rows: name, @channel, roleTag, Oto chip and platform dot', () => {
    const html = renderPanel();
    expect(html).toContain('>Hokage POV<');
    expect(html).toContain('@hokage');
    expect(html).toContain('>Kazekage<');
    // Oto marks default-active streamers only — exactly one of three rows.
    expect(html.match(/>Oto</g)).toHaveLength(1);
    expect(html).toMatch(/<span[^>]*bg-kick[^>]*>/); // kick dot
    expect(html).toMatch(/<span[^>]*bg-twitch[^>]*>/); // twitch dot
  });

  it('keeps the edit/delete row affordances with their Turkish labels', () => {
    const html = renderPanel();
    expect(buttonTag(html, 'Hokage POV düzenle')).toContain('aria-label="Hokage POV düzenle"');
    expect(buttonTag(html, 'Hokage POV sil')).toContain('aria-label="Hokage POV sil"');
    // The edit gate: no dialog is mounted until a streamer is being edited.
    expect(html).not.toContain('role="dialog"');
  });

  it('keeps the empty state', () => {
    expect(renderPanel({ rosterStreams: [] })).toContain('Eşleşen yayıncı bulunamadı.');
  });
});

describe('StreamerAdminPanel on shared primitives', () => {
  it('applies token chrome with no raw ninja-* classes left', () => {
    const html = renderPanel();
    // Ticket #15: tokens across the admin surfaces — semantic tokens only.
    expect(html).toContain('bg-surface');
    expect(html).toContain('border-line');
    expect(html).not.toContain('ninja-');
  });

  it('moves the add submit onto the Button primitive (primary, h-9 px-4)', () => {
    const tag = buttonTag(renderPanel(), '>Yayıncı Ekle<');
    for (const marker of BUTTON_BASE_MARKERS) expect(tag).toContain(marker);
    expect(tag).toContain('bg-orange-600 hover:bg-orange-500');
    expect(tag).toContain('h-9 px-4');
    expect(tag).toContain('type="submit"');
  });
});

describe('StreamerEditModal on the shared Modal primitive', () => {
  function renderModal(overrides: { isBusy?: boolean } = {}) {
    return renderToStaticMarkup(
      <StreamerEditModal
        editing={konohaStreamer}
        isBusy={overrides.isBusy ?? false}
        onClose={noop}
        onSave={noop}
        onEditingChange={noop}
      />
    );
  }

  it('mounts the dialog as a shared Modal card: overlay, title bar, size md', () => {
    const html = renderModal();
    // Modal delegation markers (ui/Modal.tsx): dialog semantics + labelled
    // title + the primitive's max-height contract. The legacy ad-hoc shell
    // had none of these — aria-labelledby and max-h-[92dvh] prove the move.
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="');
    expect(html).toContain('max-h-[92dvh]');
    // size="md" keeps the legacy max-w-md card width.
    expect(html).toContain('max-w-md');
    expect(html).toContain('>Yayıncı Bilgilerini Düzenle<');
    // The title-bar close button is the primitive's, in Turkish.
    expect(html).toContain('aria-label="Kapat"');
  });

  it('keeps the edit form fields and the busy gate on Kaydet', () => {
    const html = renderModal();
    expect(html).toContain('>Karakter / Görünen Ad<');
    expect(html).toContain('>Kanal Adı<');
    expect(html).toContain('>Platform<');
    expect(html).toContain('>Köy<');
    expect(html).toContain('>Rol Etiketi<');
    expect(html).toContain('>Sayfa açılışında varsayılan olarak açık gelsin<');
    // Kaydet is the shared primary Button; it disables while the save runs
    // (the CRUD busy gate, preserved through the move).
    const save = buttonTag(html, '>Kaydet<');
    for (const marker of BUTTON_BASE_MARKERS) expect(save).toContain(marker);
    expect(save).toContain('bg-orange-600');
    expect(save).toContain('type="submit"');
    // React SSR renders the disabled attribute as disabled="" — the Button
    // base's disabled:opacity-* classes always contain "disabled", so pin
    // the attribute, not the substring.
    expect(save).not.toContain('disabled=""');
    const busy = buttonTag(renderModal({ isBusy: true }), '>Kaydet<');
    expect(busy).toContain('disabled=""');
  });

  it('moves İptal onto the secondary Button and Kaydet onto the primary', () => {
    const html = renderModal();
    const cancel = buttonTag(html, '>İptal<');
    for (const marker of BUTTON_BASE_MARKERS) expect(cancel).toContain(marker);
    expect(cancel).toContain('bg-page hover:bg-raised border border-line');
    expect(cancel).toContain('h-9');
  });

  it('renders the on-demand Kanal Doğrula health-check trigger', () => {
    const html = renderPanel();
    expect(html).toContain('>Kanal Doğrula<');
  });
});
