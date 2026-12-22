import { sanitizeUrl } from '../shared/securityHelpers';
import type {
  GuestbookEntryRecord,
  LifeLatelyItemRecord,
  LiteratureWorkRecord,
  PublicWeatherResponse,
  SocialPostRecord,
  TravelDestinationRecord,
  V2SiteConfig,
  WebsiteVersionKey,
} from '../shared/v2Types';
import type { V2Repository } from './db/v2Repo';

export interface V2RouteResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

const weatherCache = new Map<string, { data: PublicWeatherResponse; expiresAt: number }>();

function mapWmoCodeToWeather(code: number): { condition: string; icon: PublicWeatherResponse['icon'] } {
  if (code === 0) return { condition: 'Clear', icon: 'sun' };
  if (code <= 3) return { condition: 'Partly Cloudy', icon: 'cloud' };
  if (code === 45 || code === 48) return { condition: 'Misty', icon: 'mist' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { condition: 'Rain', icon: 'rain' };
  if ((code >= 71 && code <= 77) || code >= 85) return { condition: 'Snow', icon: 'snow' };
  return { condition: 'Cloudy', icon: 'cloud' };
}

export async function fetchWeatherSafely(city: string, lat: number, lon: number): Promise<PublicWeatherResponse> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = weatherCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lon))}&current=temperature_2m,weather_code`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return { available: false, city };
    }
    const json = (await res.json()) as { current?: { temperature_2m?: number; weather_code?: number } };
    const tempC = typeof json.current?.temperature_2m === 'number' ? Math.round(json.current.temperature_2m) : undefined;
    if (tempC === undefined) {
      return { available: false, city };
    }
    const mapped = mapWmoCodeToWeather(Number(json.current?.weather_code || 0));
    const data: PublicWeatherResponse = {
      available: true,
      city,
      tempC,
      tempF: Math.round((tempC * 9) / 5 + 32),
      condition: mapped.condition,
      icon: mapped.icon,
      source: 'Open-Meteo',
      updatedAt: new Date().toISOString(),
    };
    weatherCache.set(key, { data, expiresAt: Date.now() + 20 * 60_000 });
    return data;
  } catch {
    // Honest unavailable state — never invent fake temperatures
    return { available: false, city };
  }
}

export async function handlePublicV2Route(params: {
  pathname: string;
  method: string;
  searchParams: URLSearchParams;
  v2Repo: V2Repository;
  readJson: <T>() => Promise<T>;
  verifyTurnstile?: (token?: string) => Promise<{ ok: boolean; status?: number; error?: string }>;
}): Promise<V2RouteResult | null> {
  const { pathname, method, searchParams, v2Repo, readJson, verifyTurnstile } = params;

  if (pathname === '/api/public/version' && method === 'GET') {
    const summary = await v2Repo.getActiveVersionSummary();
    return {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
      body: {
        activeVersion: summary.activeVersion,
        v2Status: summary.v2Status,
        v2ScheduledAt: summary.v2ScheduledAt,
      },
    };
  }

  if (pathname === '/api/public/v2/bundle' && method === 'GET') {
    const [summary, literature, travel, socialPosts, guestbook, lifeLately, translations] = await Promise.all([
      v2Repo.getActiveVersionSummary(),
      v2Repo.listLiterature(false),
      v2Repo.listTravel(false),
      v2Repo.listSocialPosts(false),
      v2Repo.listGuestbook(true),
      v2Repo.listLifeLately(false),
      v2Repo.getTranslationsMap(),
    ]);
    return {
      status: 200,
      body: {
        activeVersion: summary.activeVersion,
        v2Status: summary.v2Status,
        config: summary.v2Config,
        literature,
        travel,
        socialPosts,
        guestbook,
        lifeLately,
        translations,
      },
    };
  }

  if (pathname === '/api/public/weather' && method === 'GET') {
    const summary = await v2Repo.getActiveVersionSummary();
    const cw = summary.v2Config.clockWeather;
    if (!cw.weatherEnabled) {
      return { status: 200, body: { available: false, city: cw.weatherCity } };
    }
    const qLat = searchParams.get('lat');
    const qLon = searchParams.get('lon');
    const qCity = searchParams.get('city');
    const lat = qLat && Number.isFinite(Number(qLat)) ? Number(qLat) : cw.weatherLat;
    const lon = qLon && Number.isFinite(Number(qLon)) ? Number(qLon) : cw.weatherLon;
    const city = (qCity || cw.weatherCity || 'Local').slice(0, 48);
    const data = await fetchWeatherSafely(city, lat, lon);
    return { status: 200, headers: { 'Cache-Control': 'public, max-age=300' }, body: data };
  }

  if (pathname === '/api/public/literature' && method === 'GET') {
    return { status: 200, body: await v2Repo.listLiterature(false) };
  }

  if (pathname.startsWith('/api/public/literature/') && pathname.endsWith('/like') && method === 'POST') {
    const slug = decodeURIComponent(pathname.slice('/api/public/literature/'.length, -'/like'.length));
    const likesCount = await v2Repo.likeLiterature(slug);
    return { status: 200, body: { ok: true, likesCount } };
  }

  if (pathname === '/api/public/travel' && method === 'GET') {
    return { status: 200, body: await v2Repo.listTravel(false) };
  }

  if (pathname === '/api/public/social-wall' && method === 'GET') {
    return { status: 200, body: await v2Repo.listSocialPosts(false) };
  }

  if (pathname === '/api/public/life-lately' && method === 'GET') {
    return { status: 200, body: await v2Repo.listLifeLately(false) };
  }

  if (pathname === '/api/public/guestbook' && method === 'GET') {
    return { status: 200, body: await v2Repo.listGuestbook(true) };
  }

  if (pathname === '/api/public/guestbook' && method === 'POST') {
    const body = await readJson<{ name?: string; email?: string; location?: string; message?: string; turnstileToken?: string }>();
    if (verifyTurnstile) {
      const check = await verifyTurnstile(body.turnstileToken);
      if (!check.ok) {
        return { status: check.status || 403, body: { error: check.error || 'Verification failed' } };
      }
    }
    if (!body.name?.trim() || !body.message?.trim()) {
      return { status: 400, body: { error: 'Name and message are required.' } };
    }
    const created = await v2Repo.createGuestbookEntry({
      name: body.name,
      email: body.email,
      location: body.location,
      message: body.message,
    });
    return {
      status: 201,
      body: {
        ok: true,
        entry: created,
        message: 'Thank you! Your guestbook note has been submitted for moderation.',
      },
    };
  }

  return null;
}

export async function handleAdminV2Route(params: {
  pathname: string;
  method: string;
  v2Repo: V2Repository;
  actorEmail: string;
  readJson: <T>() => Promise<T>;
}): Promise<V2RouteResult | null> {
  const { pathname, method, v2Repo, actorEmail, readJson } = params;

  // ===== Official Site Configuration (Draft / Publish / Revisions) =====
  if (pathname === '/api/admin/site/config' && method === 'GET') {
    return { status: 200, body: await v2Repo.getSiteConfigBundle() };
  }

  if (pathname === '/api/admin/site/draft' && method === 'PUT') {
    const body = await readJson<{ config?: Partial<V2SiteConfig>; note?: string }>();
    const saved = await v2Repo.saveV2DraftConfig(body.config || (body as Partial<V2SiteConfig>), actorEmail, body.note);
    return { status: 200, body: { ok: true, draftConfig: saved } };
  }

  if (pathname === '/api/admin/site/publish' && method === 'POST') {
    const body = await readJson<{ config?: Partial<V2SiteConfig>; note?: string }>();
    const result = await v2Repo.publishSiteConfig(body.config, actorEmail, body.note || 'Published live configuration');
    return { status: 200, body: { ok: true, ...result } };
  }

  // ===== Legacy Version Endpoints (retained safely as single-site config endpoints) =====
  if (pathname === '/api/admin/versions' && method === 'GET') {
    const [versions, draftConfig, revisions] = await Promise.all([
      v2Repo.getVersions(),
      v2Repo.getV2DraftConfig(),
      v2Repo.listVersionRevisions(30),
    ]);
    return { status: 200, body: { versions, draftConfig, revisions } };
  }

  if (pathname === '/api/admin/versions/draft' && method === 'PUT') {
    const body = await readJson<{ config?: Partial<V2SiteConfig>; note?: string }>();
    const saved = await v2Repo.saveV2DraftConfig(body.config || (body as Partial<V2SiteConfig>), actorEmail, body.note);
    return { status: 200, body: { ok: true, draftConfig: saved } };
  }

  if (pathname === '/api/admin/versions/publish' && method === 'POST') {
    const body = await readJson<{ versionKey?: WebsiteVersionKey; note?: string; confirm?: boolean }>();
    const result = await v2Repo.activateVersion('v2', actorEmail, body.note || 'Published configuration live');
    return { status: 200, body: { ok: true, ...result } };
  }

  if (pathname === '/api/admin/versions/rollback' && method === 'POST') {
    const body = await readJson<{ targetVersion?: WebsiteVersionKey; note?: string }>();
    const target: WebsiteVersionKey = body.targetVersion === 'v1' ? 'v1' : 'v2';
    const result = await v2Repo.activateVersion(target, actorEmail, body.note || `Rolled back to ${target.toUpperCase()}`);
    return { status: 200, body: { ok: true, ...result } };
  }

  if (pathname === '/api/admin/versions/schedule' && method === 'POST') {
    const body = await readJson<{ scheduledAt?: string; note?: string }>();
    if (!body.scheduledAt) return { status: 400, body: { error: 'scheduledAt ISO datetime is required.' } };
    const versions = await v2Repo.scheduleV2Publish(body.scheduledAt, actorEmail, body.note);
    return { status: 200, body: { ok: true, versions } };
  }

  if (pathname === '/api/admin/versions/cancel-schedule' && method === 'POST') {
    const versions = await v2Repo.cancelV2Schedule(actorEmail);
    return { status: 200, body: { ok: true, versions } };
  }

  // ===== Literature CRUD =====
  if (pathname === '/api/admin/literature' && method === 'GET') {
    return { status: 200, body: await v2Repo.listLiterature(true) };
  }
  if (pathname === '/api/admin/literature' && method === 'POST') {
    const body = await readJson<Partial<LiteratureWorkRecord>>();
    if (!body.title?.trim() && !body.titleNe?.trim()) {
      return { status: 400, body: { error: 'Title (English or Nepali) is required.' } };
    }
    return { status: 200, body: await v2Repo.upsertLiterature(body) };
  }
  if (pathname.startsWith('/api/admin/literature/') && method === 'DELETE') {
    await v2Repo.deleteLiterature(decodeURIComponent(pathname.slice('/api/admin/literature/'.length)));
    return { status: 200, body: { ok: true } };
  }

  // ===== Travel CRUD =====
  if (pathname === '/api/admin/travel' && method === 'GET') {
    return { status: 200, body: await v2Repo.listTravel(true) };
  }
  if (pathname === '/api/admin/travel' && method === 'POST') {
    const body = await readJson<Partial<TravelDestinationRecord>>();
    if (!body.name?.trim()) return { status: 400, body: { error: 'Destination name is required.' } };
    return { status: 200, body: await v2Repo.upsertTravel(body) };
  }
  if (pathname.startsWith('/api/admin/travel/') && method === 'DELETE') {
    await v2Repo.deleteTravel(decodeURIComponent(pathname.slice('/api/admin/travel/'.length)));
    return { status: 200, body: { ok: true } };
  }

  // ===== Social Wall CRUD =====
  if (pathname === '/api/admin/social-posts' && method === 'GET') {
    return { status: 200, body: await v2Repo.listSocialPosts(true) };
  }
  if (pathname === '/api/admin/social-posts' && method === 'POST') {
    const body = await readJson<Partial<SocialPostRecord>>();
    return {
      status: 200,
      body: await v2Repo.upsertSocialPost({
        ...body,
        postUrl: body.postUrl ? sanitizeUrl(body.postUrl) : '',
      }),
    };
  }
  if (pathname.startsWith('/api/admin/social-posts/') && method === 'DELETE') {
    await v2Repo.deleteSocialPost(decodeURIComponent(pathname.slice('/api/admin/social-posts/'.length)));
    return { status: 200, body: { ok: true } };
  }

  // ===== Guestbook Moderation =====
  if (pathname === '/api/admin/guestbook' && method === 'GET') {
    return { status: 200, body: await v2Repo.listGuestbook(false) };
  }
  if (pathname.startsWith('/api/admin/guestbook/') && method === 'PATCH') {
    const id = decodeURIComponent(pathname.slice('/api/admin/guestbook/'.length));
    const body = await readJson<{ status?: GuestbookEntryRecord['status']; adminReply?: string }>();
    const updated = await v2Repo.updateGuestbookEntry(id, body);
    if (!updated) return { status: 404, body: { error: 'Guestbook entry not found.' } };
    return { status: 200, body: updated };
  }
  if (pathname.startsWith('/api/admin/guestbook/') && method === 'DELETE') {
    await v2Repo.deleteGuestbookEntry(decodeURIComponent(pathname.slice('/api/admin/guestbook/'.length)));
    return { status: 200, body: { ok: true } };
  }

  // ===== Life Lately CRUD =====
  if (pathname === '/api/admin/life-lately' && method === 'GET') {
    return { status: 200, body: await v2Repo.listLifeLately(true) };
  }
  if (pathname === '/api/admin/life-lately' && method === 'POST') {
    const body = await readJson<Partial<LifeLatelyItemRecord>>();
    if (!body.title?.trim() && !body.titleNe?.trim()) {
      return { status: 400, body: { error: 'Title is required.' } };
    }
    return { status: 200, body: await v2Repo.upsertLifeLately(body) };
  }
  if (pathname.startsWith('/api/admin/life-lately/') && method === 'DELETE') {
    await v2Repo.deleteLifeLately(decodeURIComponent(pathname.slice('/api/admin/life-lately/'.length)));
    return { status: 200, body: { ok: true } };
  }

  // ===== Bilingual Translations =====
  if (pathname === '/api/admin/translations' && method === 'GET') {
    return { status: 200, body: await v2Repo.listTranslationOverrides() };
  }
  if (pathname === '/api/admin/translations' && method === 'PUT') {
    const body = await readJson<{ locale?: 'en' | 'ne'; key?: string; value?: string }>();
    if (!body.key?.trim() || (body.locale !== 'en' && body.locale !== 'ne')) {
      return { status: 400, body: { error: 'Valid locale (en|ne) and translation key are required.' } };
    }
    await v2Repo.upsertTranslation(body.locale, body.key.trim(), String(body.value || ''), actorEmail);
    return { status: 200, body: { ok: true } };
  }

  return null;
}
