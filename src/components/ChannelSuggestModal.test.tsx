import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { ChannelSuggestModal } from './ChannelSuggestModal';

/**
 * Characterization of the channel-suggest move onto the shared Modal
 * (spec: docs/ui-redesign.md §5.2/§3, review finding; the §5.2 precedent is
 * ticket #12 — see FanartUploadModal.test.tsx).
 *
 * WHY these pins: §5.2 lists ChannelSuggestModal among the five ad-hoc
 * shells the shared Modal primitive replaces. The legacy shell additionally
 * refused to close mid-submission; the primitive always honors close
 * requests, so the form passes a guarded `onClose` (the pattern documented
 * on Modal itself). What this repo's logic-only (server-rendered) setup can
 * pin is the delegation contract — the open modal IS a shared-Modal render
 * (title-bar markers the legacy shell never carried: row `shrink-0`,
 * `min-w-0` / `truncate` title, `shrink-0` close; primitive-owned
 * `aria-labelledby` via useId) — plus the preserved feature surface: pending
 * notice, form fields, honeypot, village picker, submit gating and the
 * Turkish strings. The guard wiring and the submit round-trip need a DOM to
 * observe — the same documented gap as FanartUploadModal.test.tsx.
 */

type SuggestProps = ComponentProps<typeof ChannelSuggestModal>;

const noop = () => {};

function renderSuggest(overrides: Partial<SuggestProps> = {}) {
  const props: SuggestProps = {
    isOpen: true,
    onClose: noop,
    onSubmitted: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<ChannelSuggestModal {...props} />);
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

describe('ChannelSuggestModal on the shared Modal (§5.2)', () => {
  it('mounts the open form inside the shared Modal title bar', () => {
    const html = renderSuggest();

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
    expect(html).toMatch(/<h2[^>]*truncate[^>]*>Kadroya Kanal Öner<\/h2>/);
    expect(buttonTag(html, 'aria-label="Kapat"')).toContain('shrink-0');

    // The form body stays the scrollable region inside the primitive's
    // max-h-[92dvh] flex card — same overflow contract as the legacy shell.
    // (Ticket 7 design pass: p-4 space-y-3.5 → p-5 space-y-4, the airy
    // whitespace bump; the overflow contract is what this pin guards.)
    expect(html).toContain('p-5 space-y-4 overflow-y-auto');

    // The title icon rides the primitive's icon slot.
    expect(html).toMatch(/<svg[^>]*lucide-sparkles[^>]*text-orange-400[^>]*>/);
  });

  it('lets the primitive own the title wiring — no hardcoded title id', () => {
    const html = renderSuggest();
    // aria-labelledby must point at an element that exists, whatever id
    // scheme the primitive picks (useId). The legacy hardcoded id is gone:
    // a static id would collide if two shared-Modal consumers ever render
    // at once.
    const labelledby = html.match(/aria-labelledby="([^"]+)"/)?.[1] ?? '';
    expect(labelledby).not.toBe('');
    expect(html).toContain(`id="${labelledby}"`);
    expect(html).not.toContain('channel-suggest-title');
  });

  it('renders nothing when closed — the mount/unmount lifecycle belongs to the primitive', () => {
    expect(renderSuggest({ isOpen: false })).toBe('');
  });
});

describe('ChannelSuggestModal feature parity (§3/§7)', () => {
  it('keeps the pending notice', () => {
    // The trust contract with visitors: suggestions are held for admin
    // approval before joining the roster (§12: Kanal Öner).
    const html = renderSuggest();
    expect(html).toContain('Öneriniz yönetici onayından sonra yayıncı kadrosuna eklenecektir.');
    expect(html).toContain('bg-amber-500/10 border-amber-500/30 text-xs text-amber-200');
  });

  it('keeps the form fields with their Turkish labels and required gates', () => {
    const html = renderSuggest();
    expect(html).toContain('Karakter / Oyuncu Adı *');
    expect(html).toContain('Rol / Klan (İsteğe Bağlı)');
    expect(html).toContain('Kanal Adı veya Yayın Linki *');
    expect(html).toContain('Platform');
    expect(html).toContain('Köy Seçimi');
    expect(html).toContain('Not / Öneren (İsteğe Bağlı)');
    // Browser-side gates stay on the two required inputs.
    expect(html).toMatch(/<input[^>]*id="suggest-name"[^>]*required/);
    expect(html).toMatch(/<input[^>]*id="suggest-channel"[^>]*required/);
    // The channel input stays on the mono face (handle input, §4.2).
    expect(html).toMatch(/<input[^>]*id="suggest-channel"[^>]*font-mono/);
    // Platform select keeps both options (the selected one carries
    // `selected=""` in SSR output).
    expect(html).toMatch(/<option value="kick"[^>]*>Kick<\/option>/);
    expect(html).toMatch(/<option value="twitch"[^>]*>Twitch<\/option>/);
  });

  it('keeps the honeypot field invisible to humans and wired to the form', () => {
    // Anti-spam trap (§7: the API contract includes the honeypot): hidden,
    // out of the tab order, never autofilled — the bot still sees it.
    const html = renderSuggest();
    expect(html).toMatch(/<div class="hidden" aria-hidden="true">/);
    expect(html).toContain('>Website<');
    expect(html).toMatch(
      /<input[^>]*id="suggest-website"[^>]*tabindex="-1"[^>]*autocomplete="off"/i
    );
  });

  it('keeps the village picker with meta-driven labels and the Konoha default', () => {
    const html = renderSuggest();
    expect(html).toContain('>Konoha<');
    expect(html).toContain('>Suna<');
    expect(html).toContain('>Diğer<');
    // Default selection rides VILLAGE_META.activeClass (Konoha emerald);
    // unselected chips stay on the neutral page treatment.
    expect(html).toContain('bg-emerald-500 text-slate-950 font-bold border-emerald-400');
    expect(html).toContain('bg-page border-line text-slate-300 hover:bg-raised');
  });

  it('keeps the submit gating and the action buttons', () => {
    const html = renderSuggest();
    // Submit stays disabled until name + channel are filled (SSR renders the
    // empty form); the label is the §12 term.
    const submitTag =
      (html.match(/<button[^>]*>/g) ?? []).find(t => t.includes('type="submit"')) ?? '';
    expect(isDisabledAttr(submitTag)).toBe(true);
    expect(html).toContain('Öneriyi Gönder');
    // İptal stays available outside submission.
    const iptalAttrs = html.match(/<button([^>]*)>İptal/)?.[1] ?? '';
    expect(iptalAttrs).not.toBe('');
    expect(isDisabledAttr(iptalAttrs)).toBe(false);
  });
});
