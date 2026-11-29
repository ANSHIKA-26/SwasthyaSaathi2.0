import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { createDoctorVisitService, visitOwnerHash } from '../services/doctorVisitService.js';
import { HttpError } from '../utils/errors.js';
import { objectId } from './schemas.js';
import { LANGUAGES } from '../data/languages.js';
import { WHISPER_LANGUAGES } from '../services/voice/speechToTextService.js';
import { BULBUL_LANGUAGES } from '../services/voice/sarvamService.js';

const params = z.object({ id: objectId });
const inputLanguage = z.enum(WHISPER_LANGUAGES).default('en');
const outputLanguage = z.enum(Object.keys(BULBUL_LANGUAGES)).default('en');
const createBody = z.object({
  doctorName: z.string().trim().min(1).max(100),
  audio: z.string().min(100).max(8_000_000).regex(/^[A-Za-z0-9+/=\s]+$/),
  language: inputLanguage,
  interrupted: z.boolean().default(false),
  demoOnly: z.literal(true),
});
const reviewBody = z.object({
  medications: z.array(z.object({
    name: z.string().trim().min(1).max(100),
    instructions: z.string().trim().min(1).max(800),
    source: z.enum(['doctor', 'prescription']),
  })).max(10),
  confirmed: z.literal(true),
});
const questionBody = z.object({ question: z.string().trim().min(1).max(500), language: outputLanguage });

export function createDoctorVisitRouter(service = createDoctorVisitService()) {
  const router = Router();
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const token = /^Bearer ([a-f\d]{64})$/i.exec(req.get('Authorization') ?? '')?.[1];
    if (!token) return next(new HttpError(401, 'The private key for this device is required.', { code: 'VISIT_AUTH_REQUIRED' }));
    req.visitOwner = visitOwnerHash(token);
    next();
  });
  router.use(rateLimit({
    windowMs: 15 * 60 * 1000, limit: 100,
    standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many doctor visit requests. Please wait and try again.', code: 'RATE_LIMITED' },
  }));
  router.get('/', async (req, res) => res.json(await service.list(req.visitOwner)));
  router.get('/languages', (_req, res) => res.json({
    input: LANGUAGES.filter((language) => WHISPER_LANGUAGES.includes(language.code)),
    output: LANGUAGES.filter((language) => Object.hasOwn(BULBUL_LANGUAGES, language.code)),
  }));
  router.post('/', validate({ body: createBody }), async (req, res) => {
    res.status(201).json(await service.create(req.visitOwner, req.valid.body));
  });
  router.get('/:id', validate({ params }), async (req, res) => res.json(await service.get(req.visitOwner, req.valid.params.id)));
  router.get('/:id/audio', validate({ params }), async (req, res) => {
    res.type('audio/wav').send(await service.audio(req.visitOwner, req.valid.params.id));
  });
  router.post('/:id/transcribe', validate({ params }), async (req, res) => {
    res.json(await service.transcribe(req.visitOwner, req.valid.params.id));
  });
  router.patch('/:id/review', validate({ params, body: reviewBody }), async (req, res) => {
    res.json(await service.review(req.visitOwner, req.valid.params.id, req.valid.body));
  });
  router.post('/:id/questions', validate({ params, body: questionBody }), async (req, res) => {
    res.json(await service.ask(req.visitOwner, req.valid.params.id, req.valid.body));
  });
  router.delete('/:id', validate({ params }), async (req, res) => {
    res.json(await service.remove(req.visitOwner, req.valid.params.id));
  });
  return router;
}
