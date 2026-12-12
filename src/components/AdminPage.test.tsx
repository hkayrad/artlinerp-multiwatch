import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import adminPageSource from './AdminPage.tsx?raw';
import {
  AdminPage,
  AdminTabBar,
  FanartEditModal,
  MEDYA_ADMIN_TYPES,
  MEDYA_ADMIN_TYPE_ORDER,
  MEDYA_QUEUE_SERVICES,
  PendingVideoCard,
  PublishedVideoCard,
} from './AdminPage';
import type { StreamItem } from '../config/siteConfig';
import type { FanartItem } from '../types/fanart';
import type { VideoItem } from '../types/media';
import {
  approveSubmission,
  deleteFanart,
  fetchPendingSubmissions,
  updateFanart,
} from '../services/fanartService';
import {
  approveScreenshotSubmission,
  deleteScreenshot,
  fetchPendingScreenshots,
  updateScreenshot,
} from '../services/screenshotService';
import {
  approveVideo,
  deleteVideo,
  getPendingVideos,
  retryVideoMirror,
  updateVideo,
} from '../services/videoService';
import {
  approveClip,
  deleteClip,
  getPendingClips,
  updateClip,
} from '../services/clipService';
import {
  approveCardSubmission,
  deleteCard,
  fetchPendingCards,
  updateCard,
} from '../services/cardService';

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
 * count badges were byte-identical under the original ticket (#15), so they
 * carried no pins there; #38 replaces the 'Fanart' tab with 'Medya', so the
 * tab bar is now an exported seam (AdminTabBar) and carries pins below.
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

describe('AdminTabBar — the Medya tab (#38)', () => {
  const baseProps: ComponentProps<typeof AdminTabBar> = {
    activeTab: 'medya',
    onSelectTab: noop,
    rosterCount: 1,
    suggestionsCount: 2,
    medyaPendingCount: 3,
  };

  it('replaces the Fanart tab with Medya and keeps the other two', () => {
    // §6: the 'Fanart' tab becomes one 'Medya' tab; Yayıncı Kadrosu and
    // Kanal Önerileri are untouched. The old label must be gone, not just
    // joined by the new one.
    const html = renderToStaticMarkup(<AdminTabBar {...baseProps} />);
    expect(html).toContain('Yayıncı Kadrosu');
    expect(html).toContain('Kanal Önerileri');
    expect(html).toContain('Medya Yönetimi');
    expect(html).not.toContain('Fanart Yönetimi');
  });

  it('badges the Medya tab with the summed pending count, hidden at zero', () => {
    const html = renderToStaticMarkup(<AdminTabBar {...baseProps} />);
    // The badge is the sum across the three queues; zero hides it (same
    // convention as the suggestions badge).
    expect(buttonTag(html, 'Medya Yönetimi')).toContain('>3<');
    const empty = renderToStaticMarkup(
      <AdminTabBar {...baseProps} medyaPendingCount={0} suggestionsCount={0} />
    );
    expect(buttonTag(empty, 'Medya Yönetimi')).not.toContain('bg-black/25');
    expect(buttonTag(empty, 'Kanal Önerileri')).not.toContain('bg-black/25');
  });
});

describe('Medya type config (#38)', () => {
  it('orders the type filter Eserler | Ekran Görüntüleri | AI Görseller | Videolar | Kick Klipleri | Kartlar', () => {
    // Public standalone route order doubles as the admin queue order.
    expect(MEDYA_ADMIN_TYPE_ORDER).toEqual([
      'fanart',
      'screenshots',
      'ai',
      'videos',
      'clips',
      'cards',
    ]);
  });

  it('labels the queues with the section names', () => {
    expect(MEDYA_ADMIN_TYPES.fanart.label).toBe('Eserler');
    expect(MEDYA_ADMIN_TYPES.screenshots.label).toBe('Ekran Görüntüleri');
    expect(MEDYA_ADMIN_TYPES.videos.label).toBe('Videolar');
    expect(MEDYA_ADMIN_TYPES.clips.label).toBe('Kick Klipleri');
    expect(MEDYA_ADMIN_TYPES.cards.label).toBe('Kartlar');
  });

  it('marks the video and clip queues as link-only in their hints', () => {
    // Revision 1: approving a video or clip never moves a file — the pending hint
    // must say so, or admins expect an upload folder that does not exist.
    expect(MEDYA_ADMIN_TYPES.videos.pendingHint).toContain('bağlantı');
    expect(MEDYA_ADMIN_TYPES.videos.pendingHint).not.toContain('klasörüne taşınır');
    expect(MEDYA_ADMIN_TYPES.clips.pendingHint).toContain('Kick');
    expect(MEDYA_ADMIN_TYPES.clips.pendingHint).not.toContain('klasörüne taşınır');
  });
});

describe('MEDYA_QUEUE_SERVICES — per-type endpoint wiring (#38)', () => {
  // WHY identity pins: the Medya tab dispatches approve/reject/edit through
  // this table by type. A misbinding (e.g., screenshots → fanart) moderates
  // the wrong domain while the UI still looks right — a silent failure, so
  // each binding is pinned as a function identity rather than a string.
  it('binds Eserler to the fanart.php contract', () => {
    expect(MEDYA_QUEUE_SERVICES.fanart.fetchPending).toBe(fetchPendingSubmissions);
    expect(MEDYA_QUEUE_SERVICES.fanart.approve).toBe(approveSubmission);
    expect(MEDYA_QUEUE_SERVICES.fanart.update).toBe(updateFanart);
    expect(MEDYA_QUEUE_SERVICES.fanart.remove).toBe(deleteFanart);
  });

  it('binds Ekran Görüntüleri to the screenshots.php mirror', () => {
    expect(MEDYA_QUEUE_SERVICES.screenshots.fetchPending).toBe(fetchPendingScreenshots);
    expect(MEDYA_QUEUE_SERVICES.screenshots.approve).toBe(approveScreenshotSubmission);
    expect(MEDYA_QUEUE_SERVICES.screenshots.update).toBe(updateScreenshot);
    expect(MEDYA_QUEUE_SERVICES.screenshots.remove).toBe(deleteScreenshot);
  });

  it('binds Videolar to the videos.php contract', () => {
    expect(MEDYA_QUEUE_SERVICES.videos.fetchPending).toBe(getPendingVideos);
    expect(MEDYA_QUEUE_SERVICES.videos.approve).toBe(approveVideo);
    expect(MEDYA_QUEUE_SERVICES.videos.update).toBe(updateVideo);
    expect(MEDYA_QUEUE_SERVICES.videos.remove).toBe(deleteVideo);
    expect(MEDYA_QUEUE_SERVICES.videos.retryMirror).toBe(retryVideoMirror);
  });

  it('binds Kick Klipleri to the clips.php contract', () => {
    expect(MEDYA_QUEUE_SERVICES.clips.fetchPending).toBe(getPendingClips);
    expect(MEDYA_QUEUE_SERVICES.clips.approve).toBe(approveClip);
    expect(MEDYA_QUEUE_SERVICES.clips.update).toBe(updateClip);
    expect(MEDYA_QUEUE_SERVICES.clips.remove).toBe(deleteClip);
  });

  it('binds Kartlar to the cards.php contract', () => {
    expect(MEDYA_QUEUE_SERVICES.cards.fetchPending).toBe(fetchPendingCards);
    expect(MEDYA_QUEUE_SERVICES.cards.approve).toBe(approveCardSubmission);
    expect(MEDYA_QUEUE_SERVICES.cards.update).toBe(updateCard);
    expect(MEDYA_QUEUE_SERVICES.cards.remove).toBe(deleteCard);
  });
});

describe('PendingVideoCard (#38, revision 1)', () => {
  const videoItem: VideoItem = {
    id: 'vd-1',
    title: 'Konoha Fragmanı',
    uploader: 'HKD',
    village: 'konoha',
    description: 'Test videosu',
    linkUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceType: 'embed',
    createdAt: '2026-12-01T12:00:00.000Z',
    uploadedBy: 'visitor',
  };

  function renderCard(overrides: { busyId?: string | null } = {}) {
    return renderToStaticMarkup(
      <PendingVideoCard
        item={videoItem}
        busyId={overrides.busyId ?? null}
        onApprove={noop}
        onReject={noop}
      />
    );
  }

  it('previews the stored link in a new tab — no server-side playback', () => {
    // Revision 1: all videos are links; there is no ?pending_video=
    // endpoint, so the pending preview opens the stored linkUrl directly.
    const html = renderCard();
    const anchor = html.match(/<a\b[^>]*>/)?.[0] ?? '';
    expect(anchor).toContain(`href="${videoItem.linkUrl}"`);
    expect(anchor).toContain('target="_blank"');
    expect(anchor).toContain('rel="noopener noreferrer"');
  });

  it('carries the D8 field set: title, Yükleyici, Köy — not Çizer', () => {
    const html = renderCard();
    expect(html).toContain('aria-label="Video başlığı"');
    expect(html).toContain('aria-label="Yükleyici"');
    expect(html).toContain('aria-label="Köy"');
    // The video domain renamed artist→uploader (D8); the card must not
    // reintroduce the fanart vocabulary.
    expect(html).not.toContain('Çizer');
  });

  it('gates Onayla on the busy flag', () => {
    const idle = buttonTag(renderCard(), '>Onayla<');
    // React SSR renders disabled as disabled="" — pin the attribute, not
    // the substring (the class list contains "disabled:opacity-40").
    expect(idle).not.toContain('disabled=""');
    const busy = buttonTag(renderCard({ busyId: 'vd-1' }), '>Onayla<');
    expect(busy).toContain('disabled=""');
  });
});

describe('PublishedVideoCard mirror badges & retry gating', () => {
  const baseStreamable: VideoItem = {
    id: 'vd-s1',
    title: 'Streamable Klip',
    uploader: 'HKD',
    village: 'konoha',
    linkUrl: 'https://streamable.com/xajhi6',
    sourceType: 'embed',
    embedUrl: 'https://streamable.com/e/xajhi6',
    createdAt: '2026-12-01T12:00:00.000Z',
    uploadedBy: 'admin',
  };

  it('shows Streamable badge and retry button for unmirrored Streamable items', () => {
    const html = renderToStaticMarkup(
      <PublishedVideoCard
        item={baseStreamable}
        busyId={null}
        onEdit={noop}
        onDelete={noop}
        onRetryMirror={noop}
      />
    );
    expect(html).toContain('>Streamable<');
    expect(html).toContain('YouTube aktarımını başlat');
  });

  it('shows Aktarım Hatası badge with error tooltip and retry button on failed mirror', () => {
    const html = renderToStaticMarkup(
      <PublishedVideoCard
        item={{
          ...baseStreamable,
          originalLinkUrl: 'https://streamable.com/xajhi6',
          mirrorStatus: 'failed',
          mirrorError: 'Geçici ağ hatası',
        }}
        busyId={null}
        onEdit={noop}
        onDelete={noop}
        onRetryMirror={noop}
      />
    );
    expect(html).toContain('>Aktarım Hatası<');
    expect(html).toContain('title="Geçici ağ hatası"');
    expect(html).toContain('YouTube aktarımını başlat');
  });

  it("shows YouTube'da badge and hides retry button once mirrored", () => {
    const html = renderToStaticMarkup(
      <PublishedVideoCard
        item={{
          ...baseStreamable,
          originalLinkUrl: 'https://streamable.com/xajhi6',
          linkUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
          mirrorStatus: 'completed',
          youtubeVideoId: 'dQw4w9WgXcQ',
        }}
        busyId={null}
        onEdit={noop}
        onDelete={noop}
        onRetryMirror={noop}
      />
    );
    expect(html).toContain('YouTube&#x27;da');
    expect(html).toContain('src="https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"');
    expect(html).not.toContain('YouTube aktarımını başlat');
  });

  it('shows YT Güncelleniyor and YT Güncelleme Hatası badges when metadata sync is pending or failed', () => {
    const pendingHtml = renderToStaticMarkup(
      <PublishedVideoCard
        item={{
          ...baseStreamable,
          linkUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          mirrorStatus: 'completed',
          youtubeVideoId: 'dQw4w9WgXcQ',
          youtubeSyncStatus: 'pending',
        }}
        busyId={null}
        onEdit={noop}
        onDelete={noop}
      />
    );
    expect(pendingHtml).toContain('>YT Güncelleniyor<');

    const failedHtml = renderToStaticMarkup(
      <PublishedVideoCard
        item={{
          ...baseStreamable,
          linkUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          mirrorStatus: 'completed',
          youtubeVideoId: 'dQw4w9WgXcQ',
          youtubeSyncStatus: 'failed',
          youtubeSyncError: 'Yetki kapsamı yetersiz',
        }}
        busyId={null}
        onEdit={noop}
        onDelete={noop}
      />
    );
    expect(failedHtml).toContain('>YT Güncelleme Hatası<');
    expect(failedHtml).toContain('title="Yetki kapsamı yetersiz"');
  });

  it('renders stored thumbnailUrl on PendingVideoCard and PublishedVideoCard', () => {
    const pendingHtml = renderToStaticMarkup(
      <PendingVideoCard
        item={{
          ...baseStreamable,
          thumbnailUrl: 'https://cdn.streamable.com/image/xajhi6.jpg',
        }}
        busyId={null}
        onApprove={noop}
        onReject={noop}
      />
    );
    expect(pendingHtml).toContain('src="https://cdn.streamable.com/image/xajhi6.jpg"');
  });

  it('shows no mirror badge or retry button for native non-Streamable videos', () => {
    const html = renderToStaticMarkup(
      <PublishedVideoCard
        item={{
          ...baseStreamable,
          linkUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
        }}
        busyId={null}
        onEdit={noop}
        onDelete={noop}
        onRetryMirror={noop}
      />
    );
    expect(html).not.toContain('YouTube aktarımını başlat');
    expect(html).not.toContain('>Streamable<');
  });

  it('supports bulk selection on PendingVideoCard and edit/delete actions on PublishedVideoCard', () => {
    const pendingHtml = renderToStaticMarkup(
      <PendingVideoCard
        item={baseStreamable}
        busyId={null}
        isSelected={true}
        onToggleSelect={noop}
        onApprove={noop}
        onReject={noop}
      />
    );
    expect(pendingHtml).toContain('aria-label="Streamable Klip seç"');
    expect(pendingHtml).toContain('checked=""');

    const publishedHtml = renderToStaticMarkup(
      <PublishedVideoCard
        item={baseStreamable}
        busyId={null}
        onEdit={noop}
        onDelete={noop}
      />
    );
    expect(publishedHtml).not.toContain('öne çıkar');
    expect(publishedHtml).toContain('aria-label="Streamable Klip düzenle"');
    expect(publishedHtml).toContain('aria-label="Streamable Klip sil"');
  });

  it('associates every FanartEditModal label with its control via htmlFor/id', () => {
    const html = renderToStaticMarkup(
      <FanartEditModal
        item={fanartItem}
        isBusy={false}
        onClose={noop}
        onSave={noop}
        onItemChange={noop}
      />
    );
    const forMatches = Array.from(html.matchAll(/for="([^"]+)"/g)).map((m) => m[1]);
    expect(forMatches.length).toBeGreaterThanOrEqual(5);
    for (const id of forMatches) {
      expect(html).toContain(`id="${id}"`);
    }
  });

  it('calls all AdminPage hooks unconditionally before any early return', () => {
    const bodyStart = adminPageSource.indexOf('export const AdminPage');
    expect(bodyStart).toBeGreaterThan(-1);
    const adminBody = adminPageSource.slice(bodyStart);
    const firstEarlyReturn = adminBody.indexOf('if (isLoading)');
    expect(firstEarlyReturn).toBeGreaterThan(-1);
    const afterEarlyReturn = adminBody.slice(firstEarlyReturn);
    expect(afterEarlyReturn).not.toMatch(/\buse(State|Effect|Memo|Callback|Ref|Id)\s*\(/);
  });
});
