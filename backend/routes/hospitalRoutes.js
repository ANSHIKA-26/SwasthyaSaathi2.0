import { Router } from 'express';
import * as hospitals from '../controllers/hospitalController.js';
import { validate } from '../middleware/validate.js';
import { hospitalParams, langQuery, listQuery, opdQuery, searchQuery } from './schemas.js';

const router = Router();

router.get('/', validate({ query: listQuery }), hospitals.list);
router.get('/search', validate({ query: searchQuery }), hospitals.search);
router.get('/:id', validate({ params: hospitalParams, query: langQuery }), hospitals.details);
router.get('/:id/departments', validate({ params: hospitalParams, query: langQuery }), hospitals.departments);
router.get('/:id/opd', validate({ params: hospitalParams, query: opdQuery }), hospitals.opd);

export default router;
