import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { ChatDrawer } from './ChatDrawer';
import type { StreamItem } from '../config/siteConfig';

/**
 * Characterization of the chat drawer restyle (spec: docs/ui-redesign.md
 * §4.3/§4.4/§4.5/§5.2/§6.2, ticket #10).
 *
 * WHY these pins: the drawer moves off its self-managed legacy shell
 * (enter-only slide, `return null` on close, i.e. the snap) onto the shared
 * DrawerShell primitive, which owns the enter/exit lifecycle: closing keeps
 * the panel mounted through the 300ms slide-out and ends on `animationend`
 * (below md) / width `transitionend` (md+), after which the panel hides — it
 * is never unloaded since 2026-12-09. The closing transition itself is
 * DrawerShell-internal and
 * needs a DOM to observe; what this repo's logic-only (server-rendered) setup
 * can pin is the delegation contract: the open panel IS a DrawerShell panel
 * (landmark label via the prop, shell-only classes, width via `className`),
 * and the closed drawer renders nothing — no stray markup, no self-gated
 * null-return that would blank the panel mid-exit.
 *
 * The multi-mode per-panel popout/close strip and the tab-strip scroll
 * chevrons are state-gated (a client click / measured overflow); what the
 * logic-only setup pins is the always-visible surface — the mode-toggle
 * contract, tab selection state, the unchanged embed/popout URLs (§7 chat
 * embed contract) — plus the §4.3 color discipline (purple removed as a
 * standing chat semantic) and the §4.5 un-cramped hit targets.
 */

type ChatProps = ComponentProps<typeof ChatDrawer>;

const noop = () => {};

const twitchStream: StreamItem = {
  id: 't1',
  name: 'Gaara POV',
  channel: 'gaara',
  platform: 'twitch',
  village: 'suna',
};

const kickStream: StreamItem = {
  id: 'k1',
  name: 'Hokage POV',
  channel: 'hokage',
  platform: 'kick',
  village: 'konoha',
};

function renderChat(overrides: Partial<ChatProps> = {}) {
  const props: ChatProps = {
    isOpen: true,
    streams: [twitchStream, kickStream],
    onClose: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<ChatDrawer {...props} />);
}

/** The opening tag of the drawer panel (the DrawerShell `<aside>`). */
function panelTag(html: string) {
  return html.match(/<aside[^>]*>/)?.[0] ?? '';
}

/** The opening tag of the first button whose markup contains `needle`. */
function buttonTag(html: string, needle: string) {
  const tags = html.match(/<button[^>]*>/g) ?? [];
  return tags.find(t => t.includes(needle)) ?? '';
}

/** The opening tag of the first anchor whose markup contains `needle`. */
function anchorTag(html: string, needle: string) {
  const tags = html.match(/<a[^>]*>/g) ?? [];
  return tags.find(t => t.includes(needle)) ?? '';
}

describe('ChatDrawer on DrawerShell', () => {
  it('mounts the open drawer as a DrawerShell panel with enter animation and responsive width', () => {
    const html = renderChat();
    const tag = panelTag(html);

    // The landmark label rides the primitive's ariaLabel prop — the legacy
    // self-managed aside had none.
    expect(tag).toContain('aria-label="Canlı Sohbet"');
    // DrawerShell's responsive split: fixed full-screen below md, in-flow at md+.
    expect(tag).toContain('fixed inset-0 z-40 md:relative md:inset-auto md:z-auto');
    // DrawerShell-only marker: the legacy main panel did not carry
    // select-none. Its presence proves the panel is DrawerShell-managed,
    // which is what makes the exit lifecycle reachable.
    expect(tag).toContain('select-none');
    // Enter animation + token chrome come from the primitive.
    expect(tag).toContain('animate-slide-in-right');
    expect(tag).toContain('bg-surface');
    expect(tag).toContain('border-l border-line/80');
    // The md+ width (and the legacy min-h-0) ride the className prop — on the
    // panel for in-flow space and, since 2026-12-09, on the inner layout
    // wrapper so content never squishes mid-collapse.
    expect(tag).toContain('md:w-80 xl:w-96');
    expect(tag).toContain('min-h-0');
    expect(html).toContain('absolute inset-y-0 left-0 w-full md:w-auto');
  });

  it('renders nothing when closed before its first open — the lifecycle belongs to DrawerShell', () => {
    // DrawerShell returns null while never-mounted, so a closed-before-first-
    // open drawer leaves no markup of its own. Since 2026-12-09 a drawer that
    // has been open once is never unloaded: the settled close hides the panel
    // (visibility:hidden) instead — a client-only lifecycle, SSR-unobservable.
    // The delegation it relies on is pinned by the panel-identity test above.
    expect(renderChat({ isOpen: false })).toBe('');
  });

  it('routes the no-streams empty state through the same shell', () => {
    const html = renderChat({ streams: [] });
    // Same DrawerShell panel — the empty state no longer carries its own
    // self-managed shell (the second snap path).
    const tag = panelTag(html);
    expect(tag).toContain('aria-label="Canlı Sohbet"');
    expect(tag).toContain('animate-slide-in-right');
    expect(html).toContain('Sohbetini görüntülemek için en az bir yayın ekleyin.');
    // No chat embed without a stream.
    expect(html).not.toContain('<iframe');
    // The icon-only close button now carries the same label as the main
    // drawer's close.
    expect(buttonTag(html, 'Sohbeti gizle')).toContain('aria-label="Sohbeti gizle"');
  });
});

describe('ChatDrawer feature parity', () => {
  it('keeps the header: title, platform chip, mode toggle, popout and close', () => {
    const html = renderChat(); // streams[0] = twitch, single mode
    expect(html).toContain('>Canlı Sohbet<');
    // Single mode: the meta chip shows the active stream's platform.
    expect(html).toContain('>twitch<');
    // Mode toggle (streams > 1): aria-pressed reflects the single mode. The
    // tooltip/aria states the CURRENT mode and the action together (friction
    // pass A2) — the visible label alone contradicted the action before.
    expect(html).toContain('>Tekli<');
    expect(html).toContain('title="Şu an: Tekli — Çoklu sohbet moduna geç"');
    expect(html).toContain('aria-pressed="false"');
    // Popout + close keep their labels — friction pass C3 moves them from
    // native titles to the rail's instant ui/Tooltip (the `>label<` needles
    // pin the tooltip text; the aria-labels are unchanged).
    expect(html).toContain('>Sohbeti ayrı pencerede aç<');
    expect(html).toContain('>Sohbeti gizle (C)<');
  });

  it('hides the mode toggle with a single stream', () => {
    const html = renderChat({ streams: [twitchStream] });
    expect(html).not.toContain('Çoklu sohbet moduna geç');
    expect(html).not.toContain('>Tekli<');
    // The chip still shows the single platform.
    expect(html).toContain('>twitch<');
  });

  it('keeps the channel tab strip with selection state and platform dots', () => {
    const html = renderChat();
    // One selected tab by default (the first stream); the mode toggle keeps
    // its own aria-pressed="false", so exactly one button is pressed.
    const pressed = html.match(/<button[^>]*aria-pressed="true"[^>]*>/g) ?? [];
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toContain('bg-raised text-white border-orange-500/60');
    expect(html).toContain(
      'border-transparent text-slate-400 hover:text-slate-200 hover:bg-surface'
    );
    // Platform dots ride the brand colors (§4.3): kick green, twitch purple.
    expect(html).toMatch(/<span[^>]*bg-twitch[^>]*>/);
    expect(html).toMatch(/<span[^>]*bg-kick[^>]*>/);
    // Names render with the truncation cap.
    expect(html).toContain('Gaara POV');
    expect(html).toContain('Hokage POV');
    expect(html).toContain('truncate max-w-[120px]');
    // Scroll chevrons stay hidden until overflow is measured (client-side).
    expect(html).not.toContain('Sola kaydır');
    expect(html).not.toContain('Sağa kaydır');
  });

  it('keeps the chat embeds unchanged (Twitch darkpopout, Kick 7TV)', () => {
    // Twitch-first: the active stream's embed iframe. Server-side rendering
    // has no window, so getParentDomain falls back to 'localhost'; React
    // escapes the '&' in the attribute.
    const twitchHtml = renderChat();
    expect(twitchHtml).toContain(
      'src="https://www.twitch.tv/embed/gaara/chat?parent=localhost&amp;darkpopout=true"'
    );
    expect(twitchHtml).toContain('title="Sohbet - gaara"');
    expect(twitchHtml).toContain(
      'sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-forms"'
    );
    // Single mode embeds exactly one chat.
    expect(twitchHtml.match(/<iframe/g)).toHaveLength(1);

    // Kick-first: the Kick embed with its 7TV flag.
    const kickHtml = renderChat({ streams: [kickStream, twitchStream] });
    expect(kickHtml).toContain('src="https://chat.kick.cx/embed/hokage?7tv=true"');
    expect(kickHtml).toContain('title="Sohbet - hokage"');
  });

  it('keeps the popout links pointing at the platform popout chat', () => {
    // The header popout follows the active stream (streams[0] in single
    // mode); per-platform popout URLs are preserved (§7).
    expect(renderChat()).toContain('href="https://www.twitch.tv/popout/gaara/chat"');
    expect(renderChat({ streams: [kickStream, twitchStream] })).toContain(
      'href="https://kick.com/popout/hokage/chat"'
    );
    // New-tab safety attributes ride the anchor.
    const anchor = anchorTag(renderChat(), 'Sohbeti ayrı pencerede aç');
    expect(anchor).toContain('target="_blank"');
    expect(anchor).toContain('rel="noopener noreferrer"');
  });
});

describe('ChatDrawer restyle discipline', () => {
  it('moves the chat surface off the removed purple semantic (§4.3)', () => {
    const html = renderChat();
    // §4.3 removes purple as a standing chat semantic; the header icon and
    // the multi-mode toggle ride the orange accent family instead. (The
    // active toggle tint is state-gated behind a client click; the icon is
    // visible in every render.)
    expect(html).not.toContain('purple-');
    expect(html).toContain('text-orange-400');
  });

  it('lifts the cramped controls to un-cramped hit targets (§4.5)', () => {
    const html = renderChat();
    // Mode toggle pill: the px-2 py-1 cluster lifts to the roster pill size;
    // the ticket-6 type pass lifts the label off the 11px floor exception to
    // the comfortable text-xs (same move as the roster controls).
    expect(buttonTag(html, 'Çoklu sohbet moduna geç')).toContain(
      'px-2.5 py-1.5 rounded-lg text-xs'
    );
    // Channel tabs: py-1 lifts to py-1.5 like the village tabs.
    expect(buttonTag(html, 'aria-pressed="true"')).toContain(
      'px-2.5 py-1.5 rounded-md text-xs'
    );
    // Header meta chip matches the roster chip sizing.
    expect(html).toContain('font-mono text-[11px] px-1.5 py-0.5');
  });
});

describe('ChatDrawer edge resize (2026-12-09)', () => {
  it('renders md+ edge separators for the width push and the docked height', () => {
    const html = renderChat();
    const separators = html.match(/<div[^>]*role="separator"[^>]*>/g) ?? [];
    // Width handle (left edge) + height handle (bottom edge), in that order.
    expect(separators).toHaveLength(2);
    expect(separators[0]).toContain('aria-label="Sohbet genişliği"');
    expect(separators[1]).toContain('aria-label="Sohbet yüksekliği"');
    // Separator semantics + keyboard reach: the bar orientation, not the
    // resize direction (width drags horizontally on a vertical bar).
    expect(separators[0]).toContain('aria-orientation="vertical"');
    expect(separators[1]).toContain('aria-orientation="horizontal"');
    expect(separators[0]).toContain('tabindex="0"');
    expect(separators[0]).toContain('cursor-col-resize');
    expect(separators[1]).toContain('cursor-row-resize');
    // md+ only: below md the overlay keeps its full-screen geometry.
    expect(separators[0]).toContain('hidden md:block');
    expect(separators[1]).toContain('hidden md:block');
  });

  it('flows the persisted geometry to the handles as aria values', () => {
    const html = renderChat({ chatWidth: 420, chatHeight: 500 });
    // The px values ride the DrawerShell props as inline width/height —
    // md+-gated and client-only, so SSR-unobservable. The aria-valuenow pair
    // is the server-visible proof that the persisted geometry reaches the
    // resize surface (and what a screen reader announces mid-drag).
    expect(html).toContain('aria-valuenow="420"');
    expect(html).toContain('aria-valuenow="500"');
  });

  it('omits aria-valuenow until a size is set — the responsive default', () => {
    // null geometry = the md:w-80 xl:w-96 default; no value to announce.
    const html = renderChat();
    expect(html).not.toContain('aria-valuenow');
  });
});
