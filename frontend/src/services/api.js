// Talks to our Express server. Every call gives back the JSON reply, or throws an ApiError.
export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK', details = [] } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(method, path, body, { signal, headers = {}, binary = false } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the server.', { code: 'NETWORK' });
  }
  if (response.ok && binary) return response.blob();
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(data?.error ?? `Request failed (${response.status})`, {
      status: response.status,
      code: data?.code ?? (response.status >= 500 ? 'SERVER_ERROR' : 'REQUEST_FAILED'),
      details: data?.details ?? [],
    });
  }
  return data;
}

// { a: 1, b: '', c: null } -> "?a=1"
export function toQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

// Lists that rarely change are fetched once per language.
const cache = new Map();
const cached = (key, load) => {
  if (!cache.has(key)) cache.set(key, load().catch((err) => {
    cache.delete(key);
    throw err;
  }));
  return cache.get(key);
};

const id = (value) => encodeURIComponent(value);

function visitRequest(method, path = '', body, options = {}) {
  let token;
  try {
    token = localStorage.getItem('ss.doctorVisitKey');
    if (!token) {
      token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('ss.doctorVisitKey', token);
    }
    if (!/^[a-f\d]{64}$/.test(token)) throw new Error('Invalid device key');
  } catch {
    throw new ApiError('Private browser storage is unavailable. Doctor visits cannot be accessed safely.', { code: 'VISIT_STORAGE' });
  }
  return request(method, `/doctor-visits${path}`, body, {
    ...options, headers: { Authorization: `Bearer ${token}` },
  });
}

export const api = {
  languages: () => cached('languages', () => request('GET', '/meta/languages')),
  departments: (lang) => cached(`departments:${lang}`, () => request('GET', `/meta/departments${toQuery({ lang })}`)),
  cities: (lang) => cached(`cities:${lang}`, () => request('GET', `/meta/cities${toQuery({ lang })}`)),

  searchHospitals: (params, options) => request('GET', `/hospitals/search${toQuery(params)}`, undefined, options),
  hospital: (hospitalId, lang, options) => request('GET', `/hospitals/${id(hospitalId)}${toQuery({ lang })}`, undefined, options),
  opd: (hospitalId, params, options) => request('GET', `/hospitals/${id(hospitalId)}/opd${toQuery(params)}`, undefined, options),

  slots: (params, options) => request('GET', `/appointments/slots${toQuery(params)}`, undefined, options),
  book: (body) => request('POST', '/appointments', body),
  myAppointments: (userId, lang, options) =>
    request('GET', `/appointments/user/${id(userId)}${toQuery({ lang })}`, undefined, options),
  cancelAppointment: (appointmentId, userId) =>
    request('DELETE', `/appointments/${id(appointmentId)}${toQuery({ userId })}`),

  register: (body) => request('POST', '/users/register', body),
  user: (userId) => request('GET', `/users/${id(userId)}`),
  savePreferences: (userId, body) => request('PATCH', `/users/${id(userId)}/preferences`, body),

  guidance: (params, options) => request('GET', `/guidance${toQuery(params)}`, undefined, options),

  voiceStatus: () => request('GET', '/voice/status'),
  voiceCommand: (body) => request('POST', '/voice/command', body),
  voiceRespond: (body, options) => request('POST', '/voice/respond', body, options),
  transcribe: (body, options) => request('POST', '/voice/transcribe', body, options),

  doctorVisits: () => visitRequest('GET'),
  doctorVisitLanguages: () => cached('doctorVisitLanguages', () => visitRequest('GET', '/languages')),
  doctorVisit: (visitId) => visitRequest('GET', `/${id(visitId)}`),
  saveDoctorVisit: (body) => visitRequest('POST', '', body),
  transcribeDoctorVisit: (visitId) => visitRequest('POST', `/${id(visitId)}/transcribe`, {}),
  doctorVisitAudio: (visitId, options) => visitRequest('GET', `/${id(visitId)}/audio`, undefined, { ...options, binary: true }),
  reviewDoctorVisit: (visitId, body) => visitRequest('PATCH', `/${id(visitId)}/review`, body),
  askDoctorVisit: (visitId, body) => visitRequest('POST', `/${id(visitId)}/questions`, body),
  deleteDoctorVisit: (visitId) => visitRequest('DELETE', `/${id(visitId)}`),
};
