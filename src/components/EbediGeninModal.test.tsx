import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  EBEDI_GENIN_COOLDOWN_MS,
  EBEDI_GENIN_STORAGE_KEY,
  EbediGeninModal,
  dismissEbediGeninPopup,
  readEbediGeninPrefs,
  shouldAutoOpenEbediGenin,
} from './EbediGeninModal';

const noop = () => {};

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe('EbediGeninModal', () => {
  it('renders nothing when closed', () => {
    expect(
      renderToStaticMarkup(<EbediGeninModal isOpen={false} onClose={noop} />)
    ).toBe('');
  });

  it('renders the Genin4ever card, formatted quote lines, signature, opt-out checkbox, and CTA when open', () => {
    const html = renderToStaticMarkup(
      <EbediGeninModal isOpen={true} onClose={noop} />
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('src="/Genin4ever.webp"');
    expect(html).toContain('Konoha&#x27;nın milyonlarca genini varsa ben de onlardan biriyim.');
    expect(html).toContain('Konoha&#x27;nın on genini varsa ben de onlardan biriyim.');
    expect(html).toContain('Konoha&#x27;nın sadece bir genini varsa o benim.');
    expect(html).toContain('Konoha&#x27;nın genini yoksa, bu; artık dünyada olmadığım anlamına gelir.');
    expect(html).toContain('- EBEDİ GENİN');
    expect(html).toContain('@Corvilen');
    expect(html).toContain('AKANE USUI');
    expect(html).toContain('Klansız, Konohagakure');
    expect(html).not.toContain('Klanbiz');
    expect(html).toContain('GENIN #01');
    expect(html).toContain('Ebedi Genin Mührü');
    expect(html).toContain('Kartı çevirmek için tıklayın');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('Bir daha gösterme');
    expect(html).toContain('Ebedi Genin&#x27;e Saygılar');
    expect(html).toContain('aria-label="Kapat"');
  });

  it('reflects initialNeverShowAgain on the checkbox when opened', () => {
    const unchecked = renderToStaticMarkup(
      <EbediGeninModal isOpen={true} initialNeverShowAgain={false} onClose={noop} />
    );
    expect(unchecked).not.toContain('checked=""');

    const checked = renderToStaticMarkup(
      <EbediGeninModal isOpen={true} initialNeverShowAgain={true} onClose={noop} />
    );
    expect(checked).toContain('checked=""');
  });
});

describe('EbediGeninModal persistence & route gating', () => {
  it('auto-opens on every public route when no cooldown or opt-out exists, and skips admin', () => {
    const publicRoutes = [
      'multiwatch',
      'eserler',
      'ekran-goruntuleri',
      'videolar',
      'klipler',
      'kartlar',
    ] as const;

    for (const route of publicRoutes) {
      expect(shouldAutoOpenEbediGenin(route, {}, 1_000_000)).toBe(true);
    }
    expect(shouldAutoOpenEbediGenin('admin', {}, 1_000_000)).toBe(false);
  });

  it('suppresses auto-open during the 24-hour cooldown and re-enables after 24 hours', () => {
    const storage = createMemoryStorage();
    const t0 = 1_700_000_000_000;

    dismissEbediGeninPopup(false, storage, t0);
    const prefs = readEbediGeninPrefs(storage);

    expect(prefs).toEqual({ dismissedAt: t0 });
    expect(shouldAutoOpenEbediGenin('multiwatch', prefs, t0 + 1_000)).toBe(false);
    expect(
      shouldAutoOpenEbediGenin('multiwatch', prefs, t0 + EBEDI_GENIN_COOLDOWN_MS - 1)
    ).toBe(false);
    expect(
      shouldAutoOpenEbediGenin('multiwatch', prefs, t0 + EBEDI_GENIN_COOLDOWN_MS)
    ).toBe(true);
  });

  it('stays suppressed permanently when neverShowAgain is chosen, even past 24 hours', () => {
    const storage = createMemoryStorage();
    const t0 = 1_700_000_000_000;

    dismissEbediGeninPopup(true, storage, t0);
    const prefs = readEbediGeninPrefs(storage);

    expect(prefs).toEqual({ dismissedAt: t0, neverShowAgain: true });
    expect(
      shouldAutoOpenEbediGenin('multiwatch', prefs, t0 + EBEDI_GENIN_COOLDOWN_MS * 30)
    ).toBe(false);
  });

  it('ignores malformed storage JSON gracefully', () => {
    const storage = createMemoryStorage({
      [EBEDI_GENIN_STORAGE_KEY]: '{not valid json',
    });

    const prefs = readEbediGeninPrefs(storage);
    expect(prefs).toEqual({});
    expect(shouldAutoOpenEbediGenin('multiwatch', prefs, 1_000_000)).toBe(true);
  });
});
