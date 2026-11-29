// Delivery route for a chef (spec §21.2): from the kitchen, the nearest stop first, then the nearest to that, and
// so on; opened in Google Maps as one multi-stop route. Free links only: no API key, no billing.
// Distances are straight-line (spec §8.1); good for ordering stops, the map app does the real roads.
export type Stop = { id: string; lat: number; lng: number };
export type Pt = { lat: number; lng: number };

/** Straight-line distance in metres (haversine). */
export function metres(a: Pt, b: Pt): number {
  const R = 6371e3, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** The nearest stop to the kitchen first, then the nearest stop to that one, and so on until the last. */
export function orderStops<T extends Stop>(start: Pt, stops: T[]): T[] {
  const left = stops.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));
  const route: T[] = [];
  let at: Pt = start;
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i++) if (metres(at, left[i]) < metres(at, left[best])) best = i;
    at = left[best];
    route.push(left.splice(best, 1)[0]);
  }
  return route;
}

/** Total straight-line length of a route from the start, in metres. */
export const routeLength = (start: Pt, route: Pt[]) => route.reduce((sum, p, i) => sum + metres(i ? route[i - 1] : start, p), 0);

const ll = (p: Pt) => `${+p.lat.toFixed(6)},${+p.lng.toFixed(6)}`;

/**
 * Google Maps multi-stop links that START NAVIGATION straight away (not a route preview):
 * an explicit origin (the chef's current location) + dir_action=navigate. Up to 9 waypoints + the destination per link
 * (the Maps URLs limit), so long runs are split. Driving mode: Google Maps supports stops in navigation for driving.
 */
export function mapsRouteUrls(route: Pt[], origin?: Pt | null): string[] {
  const urls: string[] = [];
  for (let i = 0; i < route.length; i += 10) {
    const chunk = route.slice(i, i + 10);
    const dest = chunk[chunk.length - 1];
    const way = chunk.slice(0, -1).map(ll).join('|');
    // link 2+ starts from the last stop of the previous link (where the chef will be)
    const from = i === 0 ? origin : route[i - 1];
    urls.push('https://www.google.com/maps/dir/?api=1'
      + (from ? `&origin=${ll(from)}` : '')
      + `&destination=${ll(dest)}`
      + (way ? `&waypoints=${encodeURIComponent(way)}` : '')
      + '&travelmode=driving&dir_action=navigate');
  }
  return urls;
}

/** One stop: start turn-by-turn navigation from where you are. */
export const mapsStopUrl = (p: Pt) => `https://www.google.com/maps/dir/?api=1&destination=${ll(p)}&travelmode=two-wheeler&dir_action=navigate`;
