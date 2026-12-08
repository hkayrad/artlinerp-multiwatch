import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { AdminPage, FanartEditModal } from './AdminPage';
import type { StreamItem } from '../config/siteConfig';
import type { FanartItem } from '../types/fanart';

/**
 * Characterization of the admin consistency pass (spec: docs/ui-redesign.md
 * §5.2/§6.5, ticket #15).
 *
 * WHY these seams: the ticket moves AdminPage's edit modal onto the shared
 * Modal primitive and keeps the 3-tab structure, count badges, top bar and
 * all CRUD behavior. AdminPage gates its authenticated surfaces (tabs, top
 * bar, fanart gallery) behind the refreshAll effect — the repo's logic-only
 * (server-rendered) setup cannot run effects, so the initial render is the
 * loading state; that gap is the same documented one as Toast.test.tsx and
 * ChatDrawer.test.tsx. What SSR can pin: (a) the initial loading render and
 * the unchanged props contract, and (b) the extracted FanartEditModal seam
 * (the parent gates the dialog on internal state, unreachable in SSR) — the
 * Modal delegation contract and the preserved edit form. The tab pills and
 * count badges stay byte-identical (ticket keep-list), so they carry no
 * pins here; the manual §9 checklist covers them.
 */

type AdminPageProps = ComponentProps<typeof AdminPage>;

const noop = () => {};

const oneStream: StreamItem = {
  id: 'zade',
  name: 'Akio Akasaki',
  channel: 'zade',
  platform: 'kick',
  village: 'konoha',
};

const fanartItem: FanartItem = {
  id: 'f1',
  filename: 'konoha-manzara.png',
  url: '/uploads/fanart/konoha-manzara.png',
  title: 'Konoha Manzara',
  artist: 'HKD',
  village: 'konoha',
  description: 'Test eseri',
  createdAt: '2026-12-01T12:00:00.000Z',
  uploadedBy: 'admin',
};

function renderAdminPage(overrides: Partial<AdminPageProps> = {}) {
  const props: AdminPageProps = {
    rosterStreams: [oneStream],
    onStreamersChange: noop,
    onNavigate: noop,
    onNotify: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<AdminPage {...props} />);
}

/** The first button element (tag + content) whose markup contains `needle`. */
function buttonTag(html: string, needle: string) {
  const tags = html.match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? [];
  return tags.find(t => t.includes(needle)) ?? '';
}

describe('AdminPage initial render', () => {
  it('renders the loading state and keeps its props contract', () => {
    // The authenticated surface is effect-gated (see header note); the
    // loading state is the SSR-observable half of the login flow.
    const html = renderAdminPage();
    expect(html).toContain('Yönetim paneli yükleniyor...');
  });
});

describe('FanartEditModal on the shared Modal primitive', () => {
  function renderModal(overrides: { isBusy?: boolean } = {}) {
    return renderToStaticMarkup(
      <FanartEditModal
        item={fanartItem}
        isBusy={overrides.isBusy ?? false}
        onClose={noop}
        onSave={noop}
        onItemChange={noop}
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
    expect(html).toContain('>Eser Bilgilerini Düzenle<');
    // The title-bar close button is the primitive's, in Turkish.
    expect(html).toContain('aria-label="Kapat"');
  });

  it('keeps the edit form fields, the village options and the busy gate', () => {
    const html = renderModal();
    expect(html).toContain('>Başlık<');
    expect(html).toContain('>Çizer<');
    expect(html).toContain('>Köy<');
    expect(html).toContain('>Açıklama<');
    // Village options come from FANART_VILLAGES × VILLAGE_META labels.
    expect(html).toContain('>Konoha<');
    expect(html).toContain('>Suna<');
    expect(html).toContain('>Genel<');
    // Kaydet is the shared primary Button; it disables while the save runs
    // (the CRUD busy gate, preserved through the move). React SSR renders
    // the disabled attribute as disabled="" (Button base classes always
    // contain "disabled", so pin the attribute, not the substring).
    const save = buttonTag(html, '>Kaydet<');
    expect(save).toContain('bg-orange-600');
    expect(save).toContain('type="submit"');
    expect(save).not.toContain('disabled=""');
    const busy = buttonTag(renderModal({ isBusy: true }), '>Kaydet<');
    expect(busy).toContain('disabled=""');
  });

  it('moves İptal onto the secondary Button', () => {
    const cancel = buttonTag(renderModal(), '>İptal<');
    // Markers rendered only by the shared Button primitive (ui/Button.tsx).
    expect(cancel).toContain('justify-center');
    expect(cancel).toContain('py-2');
    expect(cancel).toContain('bg-page hover:bg-raised border border-line');
    expect(cancel).toContain('h-9');
  });
});
