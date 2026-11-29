import { CITIES, LOCALITIES } from '../data/places.js';
import { createMatcher } from './voice/lexicon.js';

const CITY_BY_KEY = new Map(CITIES.map((city) => [city.key, city]));
const LOCALITY_BY_KEY = new Map(LOCALITIES.map((locality) => [locality.key, locality]));

// First 3 digits of a PIN code -> city, for PIN codes that are not in our area list.
const PIN_PREFIX_TO_CITY = {
  560: 'bengaluru', 110: 'delhi', 400: 'mumbai', 600: 'chennai', 700: 'kolkata', 500: 'hyderabad',
  226: 'lucknow', 302: 'jaipur',
};

const cityMatcher = createMatcher(
  Object.fromEntries(CITIES.map((c) => [c.key, [...c.aliases, c.name, c.names.hi]])),
);
const localityMatcher = createMatcher(
  Object.fromEntries(LOCALITIES.map((l) => [l.key, [...l.aliases, l.name, l.names.hi]])),
);

export const placeName = (place, lang = 'en') => (lang === 'hi' && place?.names?.hi) || place?.name;

function localityPlace(locality) {
  const city = CITY_BY_KEY.get(locality.city);
  return {
    type: 'locality',
    key: locality.key,
    name: locality.name,
    names: locality.names,
    cityKey: city.key,
    cityName: city.name,
    pincode: locality.pincode,
    lat: locality.lat,
    lng: locality.lng,
  };
}

function cityPlace(city) {
  return { type: 'city', key: city.key, name: city.name, names: city.names, cityKey: city.key, cityName: city.name, lat: city.lat, lng: city.lng };
}

export function findLocality(key) {
  const locality = LOCALITY_BY_KEY.get(String(key).toLowerCase());
  return locality ? localityPlace(locality) : null;
}

export function findCity(key) {
  const city = CITY_BY_KEY.get(String(key).toLowerCase());
  return city ? cityPlace(city) : null;
}

export function findByPincode(pincode) {
  const exact = LOCALITIES.find((locality) => locality.pincode === pincode);
  if (exact) return { ...localityPlace(exact), type: 'pincode', pincode };
  const city = CITY_BY_KEY.get(PIN_PREFIX_TO_CITY[pincode.slice(0, 3)]);
  if (city) return { ...cityPlace(city), type: 'pincode', pincode, approximate: true };
  return null;
}

// Finds a known area or city in the spoken words. A PIN code is checked first.
export function matchPlace(tokens, { pincode } = {}) {
  if (pincode) {
    const byPin = findByPincode(pincode);
    if (byPin) return byPin;
  }
  const locality = localityMatcher.best(tokens);
  if (locality) return localityPlace(LOCALITY_BY_KEY.get(locality.key));
  const city = cityMatcher.best(tokens);
  if (city) return cityPlace(CITY_BY_KEY.get(city.key));
  return null;
}

export const listCities = (lang = 'en') =>
  CITIES.map((city) => ({
    key: city.key,
    name: placeName(city, lang),
    state: city.state,
    lat: city.lat,
    lng: city.lng,
    localities: LOCALITIES.filter((l) => l.city === city.key).map((l) => ({
      key: l.key,
      name: placeName(l, lang),
      pincode: l.pincode,
      lat: l.lat,
      lng: l.lng,
    })),
  }));
