import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  approveChannelSuggestion,
  fetchChannelSuggestions,
  rejectChannelSuggestion,
  submitChannelSuggestion,
  validateChannelSuggestionInput,
} from './suggestionService';

describe('suggestionService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('validateChannelSuggestionInput', () => {
    it('validates and normalizes Kick/Twitch URLs and channel names', () => {
      expect(
        validateChannelSuggestionInput({
          name: 'Kakashi Hatake',
          channel: 'https://www.twitch.tv/kakashi_rp',
          platform: 'kick',
        })
      ).toEqual({
        error: null,
        channel: 'kakashi_rp',
        platform: 'twitch',
      });

      expect(
        validateChannelSuggestionInput({
          name: 'Gaara',
          channel: '@gaara-suna',
          platform: 'kick',
        })
      ).toEqual({
        error: null,
        channel: 'gaara-suna',
        platform: 'kick',
      });
    });

    it('rejects empty names or invalid/too-short channels', () => {
      expect(
        validateChannelSuggestionInput({ name: '  ', channel: 'zade', platform: 'kick' }).error
      ).not.toBeNull();
      expect(
        validateChannelSuggestionInput({ name: 'Valid', channel: 'a', platform: 'kick' }).error
      ).not.toBeNull();
    });
  });

  it('submits a valid suggestion to /api/suggestions.php', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 'pending',
          item: {
            id: 'cs-123',
            name: 'Shikamaru Nara',
            channel: 'shikamaru',
            platform: 'kick',
            village: 'konoha',
            createdAt: '2026-11-29T12:00:00Z',
          },
        }),
        { status: 202, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const created = await submitChannelSuggestion({
      name: 'Shikamaru Nara',
      channel: 'https://kick.com/shikamaru',
      platform: 'twitch',
      village: 'konoha',
      roleTag: 'Chunin',
    });

    expect(created.id).toBe('cs-123');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toMatchObject({
      name: 'Shikamaru Nara',
      channel: 'shikamaru',
      platform: 'kick',
      village: 'konoha',
      roleTag: 'Chunin',
    });
  });

  it('fetches, approves, and rejects suggestions via /api/suggestions.php', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: 'cs-1',
                name: 'Temari',
                channel: 'temari',
                platform: 'kick',
                village: 'suna',
                createdAt: '2026-11-29T12:00:00Z',
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            suggestionId: 'cs-1',
            item: {
              id: 'temari',
              name: 'Temari',
              channel: 'temari',
              platform: 'kick',
              village: 'suna',
              isDefaultActive: false,
            },
            streams: [
              {
                id: 'temari',
                name: 'Temari',
                channel: 'temari',
                platform: 'kick',
                village: 'suna',
                isDefaultActive: false,
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ deleted: 'cs-2' }), { status: 200 }));

    vi.stubGlobal('fetch', fetchMock);

    const list = await fetchChannelSuggestions();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('cs-1');

    const approved = await approveChannelSuggestion('cs-1', { village: 'suna' });
    expect(approved.streams).toHaveLength(1);
    expect(approved.item.channel).toBe('temari');

    await rejectChannelSuggestion('cs-2');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
