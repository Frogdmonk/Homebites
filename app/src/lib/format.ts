// Money is stored in paise. ₹479 when whole, ₹101.80 when not (style-guide §4).
export function rupees(paise: number | null | undefined): string {
  const p = paise ?? 0;
  return p % 100 === 0 ? `₹${(p / 100).toLocaleString('en-IN')}` : `₹${(p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-07" → "Mon 7 Dec" (dates are IST calendar dates from the server) */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${DAYS[dt.getUTCDay()].slice(0, 3)} ${d} ${MONTHS[m - 1]}`;
}
export function dayName(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** Greeting by the time in India, whatever the phone's own time zone is. */
export function greeting(now = new Date()): string {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(now));
  return h < 12 ? 'Good morning,' : h < 17 ? 'Good afternoon,' : 'Good evening,';
}

/** Indian mobile number: keep digits, last 10. */
export function cleanIndianMobile(input: string): string {
  return input.replace(/[^0-9]/g, '').replace(/^91(?=\d{10}$)/, '').slice(-10);
}

/** 3240 → "3.2 km", 600 → "600 m" */
export function km(metres: number | null | undefined): string {
  if (metres == null) return '';
  return metres < 1000 ? `${Math.round(metres / 100) * 100} m` : `${(metres / 1000).toFixed(1).replace(/\.0$/, '')} km`;
}

/** "19:00:00" → "7 PM", "20:30" → "8:30 PM" */
export function clock12(t: string | null | undefined): string {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const hh = h % 12 || 12, ap = h < 12 ? 'AM' : 'PM';
  return m ? `${hh}:${String(m).padStart(2, '0')} ${ap}` : `${hh} ${ap}`;
}

/** An address line for people: a pin saved without a street name ("Pinned location (13.08, 77.63)") reads "Pinned on the map". */
export function placeName(formatted: string | null | undefined): string {
  if (!formatted) return '';
  return /^Pinned location(\s*\(|\s+on the map|$)/.test(formatted) ? 'Pinned on the map' : formatted;
}
