import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './App';

/**
 * Characterization of the page-area transition (2026-12-09, spec motion
 * clause in docs/redesign-from-scratch.md).
 *
 * WHY these pins: route changes animate the incoming page area (page-in —
 * 200ms fade + 8px rise, tailwind.config.js), and the multiwatch workspace
 * never unmounts across navigation: while another route is active it leaves
 * the flow (absolute inset-0 — identical geometry, so no iframe reflow) and
 * goes invisible, so the stream iframes and their audio survive the trip.
 *
 * The hidden/visible swap, the enter-class replay, and the fanart/admin
 * wrappers are route-state-driven client behavior that needs a DOM to
 * observe; this repo's logic-only (server-rendered) setup pins the
 * always-visible surface: on the default route the workspace wrapper IS
 * the page-in animated, in-flow element, and the hidden-state classes are
 * absent. The lifecycle itself (workspace node identity across
 * multiwatch→fanart→multiwatch, iframe survival, reduced-motion zeroing)
 * is browser-probe-proven, per the repo's precedent for DOM lifecycle
 * (DrawerShell, b66bbd1).
 */
describe('App page transition (logic-only surface)', () => {
  it('renders the multiwatch workspace as the page-in animated surface', () => {
    const html = renderToStaticMarkup(<App />);

    // The workspace wrapper carries the enter animation on the default
    // route (route changes replay it by re-adding the class).
    expect(html).toContain(
      'flex-1 min-h-0 flex overflow-hidden relative animate-page-in'
    );
    // The hidden-state classes belong to the other-route swap only.
    expect(html).not.toContain(
      'absolute inset-0 flex overflow-hidden invisible'
    );
  });
});