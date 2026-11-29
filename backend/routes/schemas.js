// Rules for what each API accepts. Anything that does not match gets a clear 400 error.
import { z } from 'zod';
import { LANGUAGE_CODES } from '../data/languages.js';
import { BOOKING_STEPS, SCREENS } from '../services/navigationService.js';
import { isSpecialtyId } from '../services/specialtyService.js';
import { isValidDateString } from '../utils/time.js';

const CATEGORIES = ['medical_college', 'district', 'general', 'chc', 'uphc'];
const OBJECT_ID = /^[a-f\d]{24}$/i;

// Query strings are always text, so numbers are turned into numbers first ('' counts as "not given").
const toNumber = (value) => (value === undefined || value === null || value === '' ? undefined : Number(value));
const optionalNumber = (min, max) => z.preprocess(toNumber, z.number().min(min).max(max).optional());

// "+91 98765-43210" -> "9876543210"
const cleanPhone = (value) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') return value;
  return value.replace(/[\s()-]/g, '').replace(/^(?:\+91|91(?=\d{10}$)|0(?=\d{10}$))/, '');
};

export const lang = z.enum(LANGUAGE_CODES).default('en');
// A language that may be unknown (null or left out).
const maybeLang = z.enum(LANGUAGE_CODES).nullish();
export const specialty = z.string().refine(isSpecialtyId, 'This department is not known.');
export const idOrSlug = z.string().trim().regex(/^[a-z0-9-]{1,80}$/i, 'This hospital id is not valid.');
export const objectId = z.string().regex(OBJECT_ID, 'This id is not valid.');
export const dateString = z.string().refine(isValidDateString, 'Use the date format YYYY-MM-DD.');
export const timeString = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the time format HH:MM.');
export const userId = z.uuid('This user id is not valid.');
export const pincode = z.string().trim().regex(/^[1-9]\d{5}$/, 'A PIN code has 6 digits.');
export const phone = z.preprocess(
  cleanPhone,
  z.string().regex(/^[6-9]\d{9}$/, 'Please give a 10-digit mobile number.').optional(),
);
const shortText = (max) => z.string().trim().min(1).max(max);

// ---------- hospitals ----------
export const hospitalParams = z.object({ id: idOrSlug });
export const langQuery = z.object({ lang });

export const listQuery = z.object({
  city: shortText(60).optional(),
  category: z.enum(CATEGORIES).optional(),
  specialty: specialty.optional(),
  lang,
});

export const searchQuery = z
  .object({
    q: shortText(120).optional(),
    city: shortText(60).optional(),
    locality: shortText(60).optional(),
    pincode: pincode.optional(),
    lat: optionalNumber(-90, 90),
    lng: optionalNumber(-180, 180),
    placeName: shortText(120).optional(),
    specialty: specialty.optional(),
    category: z.enum(CATEGORIES).optional(),
    // Every hospital in the app is a government hospital, so this is accepted but changes nothing.
    type: z.enum(['government']).optional(),
    maxDistanceKm: optionalNumber(1, 200),
    lang,
  })
  .refine((query) => (query.lat === undefined) === (query.lng === undefined), {
    message: 'Please give both lat and lng.',
    path: ['lat'],
  });

export const opdQuery = z.object({ specialty: specialty.optional(), lang });

// ---------- appointments ----------
export const slotsQuery = z.object({ hospitalId: idOrSlug, specialty, date: dateString.optional(), lang });

export const createAppointmentBody = z.object({
  userId,
  hospitalId: idOrSlug,
  specialty,
  date: dateString,
  time: timeString,
  patient: z.object({
    name: shortText(80),
    age: z.preprocess(toNumber, z.number().int().min(1).max(120)),
    phone,
  }),
  language: lang,
});

export const appointmentParams = z.object({
  id: z.string().regex(/^([a-f\d]{24}|DEMO-[A-Z0-9]{6})$/i, 'This appointment id is not valid.'),
});
// No language given = each booking is shown in the language it was made in.
export const optionalLangQuery = z.object({ lang: z.enum(LANGUAGE_CODES).optional() });
export const ownerQuery = optionalLangQuery.extend({ userId });
export const userParams = z.object({ userId });

// ---------- users ----------
const accessibility = z.object({
  fontScale: z.number().min(1).max(2).optional(),
  autoSpeak: z.boolean().optional(),
  highContrast: z.boolean().optional(),
});
const profileFields = {
  name: z.string().trim().max(80).optional(),
  preferredLanguage: z.enum(LANGUAGE_CODES).optional(),
  accessibility: accessibility.optional(),
};
export const registerBody = z.object(profileFields);
export const preferencesBody = z
  .object(profileFields)
  .refine((body) => Object.values(body).some((value) => value !== undefined), 'Nothing to change.');
export const profileParams = z.object({ id: userId });

// ---------- voice ----------
// What is on the screen right now, so "the second one" or "yes" can be understood.
// Form values that are half-typed or wrong are treated as empty instead of failing the whole request.
const formField = (schema) => schema.nullable().optional().catch(null);
const screenSchema = z
  .object({
    name: z.enum(SCREENS).optional(),
    step: z.enum(BOOKING_STEPS).optional(),
    hospitalId: objectId.optional(),
    specialty: specialty.optional(),
    resultIds: z.array(objectId).max(50).optional(),
    options: z.array(z.string().regex(/^[\w:-]{1,40}$/)).max(30).optional(),
    awaiting: z.enum(['confirm', 'location']).optional(),
    form: z
      .object({
        specialty: formField(specialty),
        date: formField(dateString),
        time: formField(timeString),
        name: formField(z.string().trim().min(1).max(80)),
        age: formField(z.preprocess(toNumber, z.number().int().min(1).max(120))),
        phone: formField(z.preprocess(cleanPhone, z.string().regex(/^[6-9]\d{9}$/))),
      })
      .optional(),
  })
  .default({});

const voiceEvent = z.discriminatedUnion('type', [
  z.object({ type: z.literal('LOCATION'), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  z.object({ type: z.literal('LOCATION_DENIED') }),
  z.object({ type: z.literal('BOOKED'), appointmentId: objectId }),
]);

export const commandBody = z
  .object({
    sessionId: z.uuid().nullish(),
    userId: userId.nullish(),
    text: shortText(500).optional(),
    event: voiceEvent.optional(),
    language: lang,
    // The language the person spoke this in, when the server heard it (see /voice/transcribe).
    // The reply uses it, even when the screen is in another language.
    spokenLanguage: maybeLang,
    screen: screenSchema,
  })
  .refine((body) => Boolean(body.text) !== Boolean(body.event), {
    message: 'Send either text or an event.',
    path: ['text'],
  });

export const understandBody = z.object({ text: shortText(500), language: lang, screen: screenSchema });

export const respondBody = z.object({
  text: shortText(1000),
  language: lang,
  // Translate the text (written in English) into `language` first.
  translate: z.boolean().default(false),
  // Also make audio, when the server has a voice for it.
  speak: z.boolean().default(true),
});

export const transcribeBody = z.object({
  // A base64 WAV recording. 6 MB is about 30 seconds of 48 kHz stereo, or 2 minutes of 16 kHz mono.
  audio: z.string().min(100).max(6_000_000).regex(/^[A-Za-z0-9+/=\s]+$/, 'Audio must be base64.'),
  // The language the person has been speaking, if known. Only a hint: the server listens for the language.
  language: maybeLang,
  audioFormat: z.literal('wav').default('wav'),
});

// ---------- guidance ----------
export const guidanceQuery = z.object({ specialty: specialty.optional(), lang });
