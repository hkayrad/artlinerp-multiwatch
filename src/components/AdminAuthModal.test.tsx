import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { AdminAuthForm } from './AdminAuthModal';

/**
 * Characterization of the admin consistency pass (spec: docs/ui-redesign.md
 * §5.2/§6.5, ticket #15) for the admin auth card.
 *
 * WHY these pins: the login flow is on the ticket's keep-list — the fields,
 * their labels, the default username, the unconfigured warning and the
 * submit label must survive the consistency pass 1:1 — while the card picks
 * up the shared primitives: the action buttons move onto the Button
 * primitive (primary submit / secondary cancel) and the chrome stays on the
 * semantic tokens (no raw ninja-* classes). The unused AdminAuthModal
 * wrapper export is deliberately NOT pinned: spec §10 says mention, do not
 * delete, and the ticket leaves it untouched — pinning its ad-hoc shell
 * would freeze it against the eventual Modal migration the spec §5.2
 * anticipates.
 */

type AuthFormProps = ComponentProps<typeof AdminAuthForm>;

const noop = () => {};

function renderForm(overrides: Partial<AuthFormProps> = {}) {
  const props: AuthFormProps = {
    configured: true,
    onSuccess: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<AdminAuthForm {...props} />);
}

/** The first button element (tag + content) whose markup contains `needle`. */
function buttonTag(html: string, needle: string) {
  const tags = html.match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? [];
  return tags.find(t => t.includes(needle)) ?? '';
}

describe('AdminAuthForm login flow — unchanged (ticket keep-list)', () => {
  it('keeps the credential fields with their labels and autocomplete', () => {
    const html = renderForm();
    expect(html).toContain('>Yönetici Kullanıcı Adı<');
    expect(html).toContain('>Şifre<');
    expect(html).toContain('id="admin-username"');
    expect(html).toContain('id="admin-password"');
    expect(html).toContain('autoComplete="username"');
    expect(html).toContain('autoComplete="current-password"');
    // The legacy default username survives the pass.
    expect(html).toContain('value="admin"');
    expect(html.match(/type="password"/)).not.toBeNull();
  });

  it('keeps the unconfigured-server warning', () => {
    const html = renderForm({ configured: false });
    expect(html).toContain('api/config.php');
    expect(html).toContain('yapılandırılmamış');
  });

  it('keeps the cancel button optional', () => {
    // No onCancel -> no cancel affordance (the inline login card path).
    expect(renderForm()).not.toContain('>İptal<');
    // With onCancel -> the secondary cancel button.
    expect(renderForm({ onCancel: noop })).toContain('>İptal<');
  });
});

describe('AdminAuthForm on shared primitives', () => {
  it('moves the submit onto the Button primitive (primary, h-9 px-4)', () => {
    const tag = buttonTag(renderForm(), '>Giriş Yap<');
    // Markers rendered only by the shared Button primitive (ui/Button.tsx).
    expect(tag).toContain('justify-center');
    expect(tag).toContain('py-2');
    expect(tag).toContain('bg-orange-600 hover:bg-orange-500');
    expect(tag).toContain('h-9 px-4');
    expect(tag).toContain('type="submit"');
    // The busy label stays.
    expect(renderForm()).toContain('>Giriş Yap<');
  });

  it('moves the cancel onto the Button primitive (secondary)', () => {
    const tag = buttonTag(renderForm({ onCancel: noop }), '>İptal<');
    expect(tag).toContain('justify-center');
    expect(tag).toContain('py-2');
    expect(tag).toContain('bg-page hover:bg-raised border border-line');
    expect(tag).toContain('h-9');
  });

  it('applies token chrome with no raw ninja-* classes left', () => {
    const html = renderForm();
    expect(html).toContain('bg-page');
    expect(html).toContain('border-line');
    expect(html).not.toContain('ninja-');
  });
});
