export const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const directionsUrl = (lat, lng) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

export function maskPhone(phone) {
  if (!phone) return undefined;
  return `${'*'.repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}`;
}

export function distanceKm(a, b) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const roundKm = (km) => (km < 10 ? Math.round(km * 10) / 10 : Math.round(km));

// Only these big cities have 8-digit landline numbers (their area code has 2 digits, and the two together make 10).
const METRO_AREA_CODES = [
  { code: '011', lat: 28.6139, lng: 77.209 }, // Delhi
  { code: '022', lat: 19.076, lng: 72.8777 }, // Mumbai
  { code: '033', lat: 22.5726, lng: 88.3639 }, // Kolkata
  { code: '044', lat: 13.0827, lng: 80.2707 }, // Chennai
  { code: '080', lat: 12.9716, lng: 77.5946 }, // Bengaluru
  { code: '040', lat: 17.385, lng: 78.4867 }, // Hyderabad
  { code: '079', lat: 23.0225, lng: 72.5714 }, // Ahmedabad
  { code: '020', lat: 18.5204, lng: 73.8567 }, // Pune
];
const METRO_KM = 60;

// Phone numbers on the public map are written in many ways. Returns the first one, written so that it also
// works when dialled from a mobile in India (a landline then needs its area code with a 0):
// "1123363728" -> "01123363728", "23580679" (in Delhi) -> "011-23580679", "91 98765 43210" -> "+91 98765 43210".
// Anything else is returned as it is.
export function dialablePhone(phone, { lat, lng } = {}) {
  const text = String(phone ?? '')
    .split(/[;,/]/)[0]
    .replace(/^[^\d+(]+/, '')
    .trim();
  const digits = text.replace(/\D/g, '');
  if (!digits) return null;
  if (text.startsWith('+') || digits.startsWith('0') || digits.length <= 5 || /^18[06]0/.test(digits)) return text;
  if (/^91\d{10}$/.test(digits)) return `+${text}`;
  if (/^[1-5]\d{9}$/.test(digits)) return `0${text}`;
  if (/^[2-6]\d{7}$/.test(digits) && Number.isFinite(lat) && Number.isFinite(lng)) {
    const metro = METRO_AREA_CODES.find((city) => distanceKm({ lat, lng }, city) <= METRO_KM);
    if (metro) return `${metro.code}-${text}`;
  }
  return text;
}
