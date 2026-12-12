import { describe, it, expect, vi, afterEach } from 'vitest';
import { createDebouncedSearchSync } from './useSearchParamSync';

/**
 * Contract behind the gallery search boxes: the `?q=` param is rewritten only
 * after the search box settles (300ms), rapid typing produces a single write
 * with the final text instead of one per keystroke, and navigating away
 * mid-typing cancels the pending write.
 */
describe('createDebouncedSearchSync', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function stubLocation(search = '') {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      location: { pathname: '/eserler', search },
      history: { replaceState },
    });
    return replaceState;
  }

  it('does not write the param until the search box settles', () => {
    const replaceState = stubLocation();
    vi.useFakeTimers();

    createDebouncedSearchSync().schedule('Kakashi', '/eserler');

    vi.advanceTimersByTime(299);
    expect(replaceState).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/eserler?q=Kakashi');
  });

  it('writes once with the final text when typing restarts the window', () => {
    const replaceState = stubLocation();
    vi.useFakeTimers();
    const sync = createDebouncedSearchSync();

    sync.schedule('K', '/eserler');
    vi.advanceTimersByTime(100);
    sync.schedule('Ka', '/eserler');
    vi.advanceTimersByTime(100);
    sync.schedule('Kakashi', '/eserler');
    vi.advanceTimersByTime(300);

    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/eserler?q=Kakashi');
  });

  it('dispose cancels a pending write (navigation away mid-typing)', () => {
    const replaceState = stubLocation();
    vi.useFakeTimers();
    const sync = createDebouncedSearchSync();

    sync.schedule('Kakashi', '/eserler');
    vi.advanceTimersByTime(100);
    sync.dispose();
    vi.advanceTimersByTime(5000);

    expect(replaceState).not.toHaveBeenCalled();
  });
});