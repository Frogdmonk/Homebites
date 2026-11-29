// HomeBite · geo (spec §8.1): free OpenStreetMap address search + "what address is at this pin".
// The app never calls OpenStreetMap services directly: this proxy sets a proper User-Agent, caches answers
// and keeps to Nominatim's "max 1 request per second" rule.
//   POST { lat, lng }                    → { formatted, area }            (reverse lookup, Nominatim)
//   POST { q, near_lat?, near_lng? }     → { results: [{ label, sub, lat, lng }] }  (search, Photon)
// Deploy with "Verify JWT" OFF (it checks the signed-in user itself).
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const UA = 'HomeBite/1.0 (homemade lunch delivery app)';

const cache = new Map<string, unknown>();
function remember(k: string, v: unknown) { if (cache.size > 800) cache.delete(cache.keys().next().value!); cache.set(k, v); return v; }
let lastNominatim = 0;
async function politeWait() {
  const wait = lastNominatim + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatim = Date.now();
}

type NomAddr = Record<string, string | undefined>;
function shortAddress(a: NomAddr, fallback: string) {
  const line1 = [a.house_number, a.road ?? a.pedestrian ?? a.footway].filter(Boolean).join(' ');
  const place = a.amenity ?? a.building ?? a.office ?? a.commercial ?? a.shop;
  const area = a.neighbourhood ?? a.suburb ?? a.quarter ?? a.village ?? a.town;
  const city = a.city ?? a.state_district ?? a.county;
  const parts = [place, line1, area, city, a.postcode].filter((p, i, arr) => p && arr.indexOf(p) === i);
  return { formatted: parts.length >= 2 ? parts.join(', ') : fallback, area: area ?? city ?? '' };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data } = await db.auth.getUser(token);
  if (!data?.user) return json({ error: 'not_signed_in' }, 401);

  let b: { lat?: number; lng?: number; q?: string; near_lat?: number; near_lng?: number };
  try { b = await req.json(); } catch { return json({ error: 'bad_request' }, 400); }

  try {
    if (typeof b.lat === 'number' && typeof b.lng === 'number') {
      const key = `r:${b.lat.toFixed(5)},${b.lng.toFixed(5)}`;
      if (cache.has(key)) return json(cache.get(key));
      await politeWait();
      const u = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=en&lat=${b.lat}&lon=${b.lng}`;
      const r = await fetch(u, { headers: { 'User-Agent': UA } });
      if (!r.ok) return json({ error: 'lookup_failed' }, 502);
      const j = await r.json();
      return json(remember(key, shortAddress(j.address ?? {}, j.display_name ?? '')));
    }
    const q = (b.q ?? '').trim();
    if (q.length < 3) return json({ results: [] });
    const near = typeof b.near_lat === 'number' && typeof b.near_lng === 'number' ? `&lat=${b.near_lat}&lon=${b.near_lng}` : '';
    const key = `s:${q.toLowerCase()}${near}`;
    if (cache.has(key)) return json(cache.get(key));
    const r = await fetch(`https://photon.komoot.io/api/?limit=6&lang=en&q=${encodeURIComponent(q)}${near}`, { headers: { 'User-Agent': UA } });
    if (!r.ok) return json({ error: 'search_failed' }, 502);
    const j = await r.json();
    const results = (j.features ?? []).map((f: { geometry: { coordinates: [number, number] }; properties: NomAddr & { name?: string } }) => {
      const p = f.properties;
      const label = p.name ?? [p.housenumber, p.street].filter(Boolean).join(' ') ?? '';
      const sub = [p.street && p.name ? p.street : null, p.district ?? p.locality, p.city, p.postcode].filter(Boolean).join(', ');
      return { label: label || sub, sub, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
    });
    return json(remember(key, { results }));
  } catch (e) {
    console.error(e);
    return json({ error: 'lookup_failed' }, 502);
  }
});
