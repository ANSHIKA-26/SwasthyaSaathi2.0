import { Router } from 'express';
import * as voice from '../controllers/voiceController.js';
import { requireDb } from '../middleware/requireDb.js';
import { validate } from '../middleware/validate.js';
import { commandBody, respondBody, transcribeBody, understandBody } from './schemas.js';

const router = Router();

router.get('/status', voice.status);
router.post('/understand', validate({ body: understandBody }), voice.understandText);
router.post('/command', requireDb, validate({ body: commandBody }), voice.command);
router.post('/respond', validate({ body: respondBody }), voice.respond);
router.post('/transcribe', validate({ body: transcribeBody }), voice.transcribeAudio);

export default router;
