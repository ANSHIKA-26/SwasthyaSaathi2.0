import { Router } from 'express';
import * as users from '../controllers/userController.js';
import { validate } from '../middleware/validate.js';
import { preferencesBody, profileParams, registerBody } from './schemas.js';

const router = Router();

router.post('/register', validate({ body: registerBody }), users.register);
router.get('/:id', validate({ params: profileParams }), users.profile);
router.patch('/:id/preferences', validate({ params: profileParams, body: preferencesBody }), users.preferences);

export default router;
