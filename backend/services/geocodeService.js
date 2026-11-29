// Turns a place name or PIN code into a map point, using OpenStreetMap Nominatim.
// It is free and needs no key, but asks for at most 1 request per second, so we wait
// between requests and remember answers.
import { config } from '../config/env.js';

const cache = new Map();
const MAX_CACHE = 300;
let queue = Promise.resolve();
let lastRequestAt = 0;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchNominatim(params) {
  const gap = Date.now() - lastRequestAt;
  if (gap < 1100) await wait(1100 - gap);
  lastRequestAt = Date.now();
  const url = `${config.geocoding.url}?${new URLSearchParams({ format: 'jsonv2', limit: '1', countrycodes: 'in', ...params })}`;
  const response = await fetch(url, {
    headers: { 'User-Agent': config.geocoding.userAgent, 'Accept-Language': 'en' },
    signal: AbortSignal.timeout(config.geocoding.timeoutMs),
  });
  if (!response.ok) throw new Error(`Nominatim answered ${response.status}`);
  const [first] = await response.json();
  if (!first) return null;
  return {
    type: 'geocoded',
    name: String(first.name || first.display_name || params.q || params.postalcode).split(',')[0],
    lat: Number(first.lat),
    lng: Number(first.lon),
  };
}

// Returns { type, name, lat, lng } or null. Never throws: place search is a "nice to have".
export function geocode({ query, pincode }) {
  if (!config.geocoding.enabled || (!query && !pincode)) return Promise.resolve(null);
  const key = pincode ? `pin:${pincode}` : `q:${String(query).toLowerCase().trim()}`;
  if (cache.has(key)) return Promise.resolve(cache.get(key));

  const params = pincode ? { postalcode: pincode } : { q: query };
  const job = queue.then(async () => {
    try {
      const result = await fetchNominatim(params);
      if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
      cache.set(key, result);
      return result;
    } catch (err) {
      console.warn(`[geocode] ${err.message}`);
      return null;
    }
  });
  queue = job.catch(() => null);
  return job;
}
