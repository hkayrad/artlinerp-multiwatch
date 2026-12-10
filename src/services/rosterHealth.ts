import type { StreamItem } from '../config/siteConfig';

export type ChannelHealthState = 'ok' | 'missing' | 'unreachable';

export interface ChannelHealthResult {
  state: ChannelHealthState;
  detail?: string;
}

const HEALTH_CHECK_CONCURRENCY = 4;

async function checkKickChannel(slug: string): Promise<ChannelHealthResult> {
  try {
    const res = await fetch(`/api/kick.php?channel=${encodeURIComponent(slug)}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return {
        state: 'unreachable',
        detail: res.status === 502 ? 'Kick kanalı bulunamadı veya erişilemiyor' : `HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as Record<string, unknown> | null;
    if (json && (typeof json.slug === 'string' || typeof json.id === 'number' || json.user)) {
      return { state: 'ok' };
    }
    return { state: 'missing', detail: 'Geçersiz Kick yanıtı' };
  } catch {
    return { state: 'unreachable', detail: 'Ağ hatası' };
  }
}

async function checkTwitchViaDecapi(login: string): Promise<ChannelHealthResult> {
  try {
    const res = await fetch(`https://decapi.me/twitch/id/${encodeURIComponent(login)}`);
    if (!res.ok) {
      return { state: 'unreachable', detail: `HTTP ${res.status}` };
    }
    const text = (await res.text()).trim();
    const lower = text.toLowerCase();
    if (/^\d+$/.test(text)) {
      return { state: 'ok' };
    }
    if (lower.includes('no user') || lower.includes('404')) {
      return { state: 'missing', detail: 'Twitch kullanıcısı bulunamadı' };
    }
    return { state: 'unreachable', detail: text.slice(0, 60) || 'Durum belirsiz' };
  } catch {
    return { state: 'unreachable', detail: 'Ağ hatası' };
  }
}

async function checkTwitchBatch(logins: string[]): Promise<Record<string, ChannelHealthResult>> {
  const out: Record<string, ChannelHealthResult> = {};
  if (logins.length === 0) return out;

  try {
    const res = await fetch(
      `/api/twitch.php?users=${encodeURIComponent(logins.join(','))}`,
      { headers: { Accept: 'application/json' } }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        configured?: boolean;
        users?: Record<string, { exists?: boolean }>;
      };
      if (json?.configured === true && json.users && typeof json.users === 'object') {
        for (const login of logins) {
          const entry = json.users[login];
          if (entry?.exists) {
            out[login] = { state: 'ok' };
          } else {
            out[login] = { state: 'missing', detail: 'Twitch kullanıcısı bulunamadı' };
          }
        }
        return out;
      }
    }
  } catch {
    // fall back to DecAPI below
  }

  for (let i = 0; i < logins.length; i += HEALTH_CHECK_CONCURRENCY) {
    const slice = logins.slice(i, i + HEALTH_CHECK_CONCURRENCY);
    const settled = await Promise.all(
      slice.map(async (login) => [login, await checkTwitchViaDecapi(login)] as const)
    );
    for (const [login, result] of settled) {
      out[login] = result;
    }
  }
  return out;
}

/**
 * On-demand roster channel validation (/admin "Kanal Doğrula").
 * Keys results by `${platform}:${channel.toLowerCase()}` without mutating the roster.
 */
export async function checkRosterHealth(
  streams: StreamItem[]
): Promise<Record<string, ChannelHealthResult>> {
  const results: Record<string, ChannelHealthResult> = {};
  const kickSlugs = Array.from(
    new Set(streams.filter((s) => s.platform === 'kick').map((s) => s.channel.toLowerCase()))
  );
  const twitchLogins = Array.from(
    new Set(streams.filter((s) => s.platform === 'twitch').map((s) => s.channel.toLowerCase()))
  );

  const twitchTask = checkTwitchBatch(twitchLogins).then((map) => {
    for (const [login, res] of Object.entries(map)) {
      results[`twitch:${login}`] = res;
    }
  });

  const kickTask = (async () => {
    for (let i = 0; i < kickSlugs.length; i += HEALTH_CHECK_CONCURRENCY) {
      const slice = kickSlugs.slice(i, i + HEALTH_CHECK_CONCURRENCY);
      const settled = await Promise.all(
        slice.map(async (slug) => [slug, await checkKickChannel(slug)] as const)
      );
      for (const [slug, res] of settled) {
        results[`kick:${slug}`] = res;
      }
    }
  })();

  await Promise.all([twitchTask, kickTask]);
  return results;
}
