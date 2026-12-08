import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { StreamPlayer } from './StreamPlayer';
import type { StreamItem } from '../config/siteConfig';

/**
 * Characterization of the drag-and-drop drop-target feedback (spec:
 * docs/ui-redesign.md §4.3/§7, ticket #7).
 *
 * WHY these pins: reordering must keep visible drop-target feedback, but the
 * colour discipline retires sky as a standing semantic colour — the drop
 * target moves into the orange accent family. The ring plus the "breathe to
 * swap" overlay are the two observable halves of that feedback; both must
 * stay orange and no sky class may remain.
 */

type PlayerProps = ComponentProps<typeof StreamPlayer>;

const noop = () => {};

const stream: StreamItem = {
  id: 'k1',
  name: 'Hokage POV',
  channel: 'hokage',
  platform: 'kick',
  village: 'konoha',
};

function renderPlayer(overrides: Partial<PlayerProps> = {}) {
  const props: PlayerProps = {
    stream,
    isMuted: false,
    isSolo: false,
    onToggleMute: noop,
    onSoloAudio: noop,
    onRemove: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<StreamPlayer {...props} />);
}

describe('StreamPlayer drop-target feedback', () => {
  it('keeps the drop target visible inside the orange accent family, never sky', () => {
    const html = renderPlayer({ isDropTarget: true });

    // Ring highlight + overlay hint both render...
    expect(html).toContain('ring-orange-400');
    expect(html).toContain('bg-orange-500/15');
    expect(html).toContain('Yer değiştirmek için bırakın');

    // ...and the standing sky semantic colour is gone.
    expect(html).not.toContain('sky-');
  });

  it('shows no drop feedback on tiles that are not drag-over targets', () => {
    const html = renderPlayer();
    expect(html).not.toContain('Yer değiştirmek için bırakın');
    expect(html).not.toContain('ring-orange-400');
    expect(html).not.toContain('sky-');
  });
});
