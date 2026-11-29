import { Router } from 'express';
import * as appointments from '../controllers/appointmentController.js';
import { validate } from '../middleware/validate.js';
import {
  appointmentParams,
  createAppointmentBody,
  optionalLangQuery,
  ownerQuery,
  slotsQuery,
  userParams,
} from './schemas.js';

const router = Router();

router.get('/slots', validate({ query: slotsQuery }), appointments.slots);
router.post('/', validate({ body: createAppointmentBody }), appointments.create);
router.get('/user/:userId', validate({ params: userParams, query: optionalLangQuery }), appointments.forUser);
// The owner's userId is needed, so nobody can look at or cancel someone else's booking.
router.get('/:id', validate({ params: appointmentParams, query: ownerQuery }), appointments.details);
router.delete('/:id', validate({ params: appointmentParams, query: ownerQuery }), appointments.cancel);

export default router;
