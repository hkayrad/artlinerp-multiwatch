import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShortcutsModal } from './ShortcutsModal';

describe('ShortcutsModal', () => {
  it('renders nothing when closed', () => {
    expect(renderToStaticMarkup(<ShortcutsModal isOpen={false} onClose={() => {}} />)).toBe('');
  });

  it('renders multiwatch and lightbox shortcuts inside a labelled dialog when open', () => {
    const html = renderToStaticMarkup(<ShortcutsModal isOpen={true} onClose={() => {}} />);

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Klavye Kısayolları');
    expect(html).toContain('Yayın İzleme (Multiwatch)');
    expect(html).toContain('Medya Önizleme (Lightbox)');
    for (const key of ['R', 'C', '1–9', '/', '?', 'Esc', '←', '→', 'I']) {
      expect(html).toContain(`>${key}<`);
    }
  });
});
