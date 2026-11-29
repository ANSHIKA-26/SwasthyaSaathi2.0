import { Router } from 'express';
import { health } from '../controllers/metaController.js';
import { requireDb } from '../middleware/requireDb.js';
import appointmentRoutes from './appointmentRoutes.js';
import hospitalRoutes from './hospitalRoutes.js';
import metaRoutes, { guidanceRouter } from './metaRoutes.js';
import userRoutes from './userRoutes.js';
import voiceRoutes from './voiceRoutes.js';
import { createDoctorVisitRouter } from './doctorVisitRoutes.js';

export default function createApi({ doctorVisitService } = {}) {
  const api = Router();

  api.get('/health', health);
  api.use('/meta', metaRoutes);
  api.use('/guidance', guidanceRouter);
  api.use('/voice', voiceRoutes);
  api.use('/hospitals', requireDb, hospitalRoutes);
  api.use('/appointments', requireDb, appointmentRoutes);
  api.use('/users', requireDb, userRoutes);
  api.use('/doctor-visits', requireDb, createDoctorVisitRouter(doctorVisitService));

  api.use((_req, res) => {
    res.status(404).json({ error: 'This API address does not exist.', code: 'NOT_FOUND' });
  });

  return api;
}
