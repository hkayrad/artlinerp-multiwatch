import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AdminUploadNotificationCenter,
  formatRelativeTime,
} from './AdminUploadNotificationCenter';
import type { AdminNotificationItem } from '../types/adminNotifications';

const noop = () => {};
const base: AdminNotificationItem = {
  key: 'fanart:1',
  id: '1',
  type: 'fanart',
  title: 'Gaara Portre',
  creator: 'Sanatçı',
  village: 'suna',
  description: 'Açıklama metni',
  url: '/api/fanart.php?pending_image=1',
  thumbUrl: '/api/fanart.php?pending_image=1&thumb=1',
  isAi: true,
  createdAt: new Date().toISOString(),
};

function render(items: AdminNotificationItem[], isInboxOpen = false, floating = items) {
  return renderToStaticMarkup(
    <AdminUploadNotificationCenter
      floatingToasts={floating}
      pendingItems={items}
      busyKeys={new Set()}
      isInboxOpen={isInboxOpen}
      onOpenInbox={noop}
      onCloseInbox={noop}
      onDismiss={noop}
      onAccept={noop}
      onReject={noop}
      onEdit={noop}
    />
  );
}

describe('AdminUploadNotificationCenter', () => {
  it('shows thumbnail, details, AI badge and moderation actions on a floating card', () => {
    const html = render([base]);
    expect(html).toContain('pending_image=1&amp;thumb=1');
    expect(html).toContain('Gaara Portre');
    expect(html).toContain('Yapay Zeka');
    expect(html).toContain('Kabul Et');
    expect(html).toContain('Reddet');
  });

  it('shows front and back previews for double-sided cards', () => {
    const html = render([
      { ...base, type: 'cards', key: 'cards:1', backThumbUrl: '/api/cards.php?pending_image=1&side=back&thumb=1' },
    ]);
    expect(html).toContain('side=back');
  });

  it('caps floating cards at three and points to the inbox for the rest', () => {
    const items = ['1', '2', '3', '4', '5'].map((id) => ({ ...base, id, key: `fanart:${id}` }));
    const html = render(items);
    expect(html).toContain('+2 bekleyen daha');
    expect((html.match(/Bildirimi kapat/g) ?? []).length).toBe(3);
  });

  it('renders nothing floating when no new upload arrived, and an empty inbox message', () => {
    expect(render([], false)).toBe('');
    expect(render([], true)).toContain('Bekleyen yükleme yok.');
  });
});

describe('formatRelativeTime', () => {
  it('uses Turkish relative phrases', () => {
    const now = Date.parse('2026-12-12T12:00:00Z');
    expect(formatRelativeTime('2026-12-12T11:59:40Z', now)).toBe('az önce');
    expect(formatRelativeTime('2026-12-12T11:30:00Z', now)).toBe('30 dk önce');
    expect(formatRelativeTime('2026-12-12T09:00:00Z', now)).toBe('3 sa önce');
  });
});
