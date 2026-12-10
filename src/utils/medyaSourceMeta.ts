import { FanartUploadPayload, FanartUploadResult } from '../types/fanart';
import { uploadFanart } from '../services/fanartService';
import { uploadScreenshot } from '../services/screenshotService';

/**
 * The Medya page's image sources (#34, D1/D2/D4): Eserler rides the fanart
 * store, Ekran Görüntüleri the screenshots store — separate stores, one
 * shared gallery section. This meta is the single parameterization surface:
 * the upload modal picks endpoint + titles from it, the page section picks
 * its copy from it. One component, one config, no duplication.
 *
 * Copy convention (§12): Turkish, existing fanart vocabulary kept verbatim
 * for the fanart source; the screenshots source mirrors the sentence
 * structure so neither domain introduces new terms.
 */
export type MedyaImageSource = 'fanart' | 'screenshots';

export interface MedyaSourceMeta {
  id: MedyaImageSource;
  /** The domain's upload endpoint wrapper (multipart POST + validation gate). */
  upload: (payload: FanartUploadPayload) => Promise<FanartUploadResult>;
  /** Section heading. */
  title: string;
  /** Section intro line under the heading. */
  intro: string;
  /** Visitor upload CTA on the page + the visitor modal title. */
  submitLabel: string;
  /** Admin modal title (admins publish directly). */
  adminTitle: string;
  /** Success toast when a visitor submission lands in the pending queue. */
  pendingToast: string;
  /** Gallery empty state: heading + guidance hint (references the CTA). */
  emptyTitle: string;
  emptyHint: string;
  /** Gallery fetch-failure fallback copy. */
  loadErrorFallback: string;
  /**
   * Move control (#35, D3): the destination category this source's items
   * move to — tab vocabulary, so the admin button reads "Taşı: <label>"
   * and the success toast names the same destination.
   */
  moveDestinationLabel: string;
  /** Role label for the creator field (Çizer for fanart, Çeken for screenshots). */
  creatorLabel: string;
}

export const MEDYA_SOURCES: Record<MedyaImageSource, MedyaSourceMeta> = {
  fanart: {
    id: 'fanart',
    upload: uploadFanart,
    title: 'Artline Fanart Galerisi',
    intro:
      'Topluluğun çizimleri ve RP sahne çalışmaları. Kendi eserini gönder veya galeriyi keşfet.',
    submitLabel: 'Fanart Gönder',
    adminTitle: 'Doğrudan Fanart Yükle',
    pendingToast:
      'Fanart gönderiniz alındı! Yönetici onayından sonra galeride görünecektir.',
    emptyTitle: 'Henüz yayınlanmış fanart yok',
    emptyHint: 'İlk çalışmayı göndermek için yukarıdaki Fanart Gönder butonunu kullanın.',
    loadErrorFallback: 'Fanart galerisi yüklenirken hata oluştu.',
    // Fanart rides the Eserler tab; its items move to the screenshots store.
    moveDestinationLabel: 'Ekran Görüntüleri',
    creatorLabel: 'Çizer',
  },
  screenshots: {
    id: 'screenshots',
    upload: uploadScreenshot,
    title: 'Artline Ekran Görüntüleri',
    intro:
      'Topluluğun oyun içi ekran görüntüleri. Kendi karesini gönder veya galeriyi keşfet.',
    submitLabel: 'Ekran Görüntüsü Gönder',
    adminTitle: 'Doğrudan Ekran Görüntüsü Yükle',
    pendingToast:
      'Ekran Görüntüsü gönderiniz alındı! Yönetici onayından sonra galeride görünecektir.',
    emptyTitle: 'Henüz yayınlanmış ekran görüntüsü yok',
    emptyHint:
      'İlk kareyi göndermek için yukarıdaki Ekran Görüntüsü Gönder butonunu kullanın.',
    loadErrorFallback: 'Ekran görüntüleri galerisi yüklenirken hata oluştu.',
    // Screenshots ride the Ekran Görüntüleri tab; their items move to fanart.
    moveDestinationLabel: 'Eserler',
    creatorLabel: 'Çeken',
  },
};
