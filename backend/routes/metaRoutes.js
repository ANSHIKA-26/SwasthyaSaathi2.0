import { Router } from 'express';
import * as meta from '../controllers/metaController.js';
import { validate } from '../middleware/validate.js';
import { guidanceQuery, langQuery } from './schemas.js';

const router = Router();

router.get('/languages', meta.languages);
router.get('/departments', validate({ query: langQuery }), meta.departments);
router.get('/cities', validate({ query: langQuery }), meta.cities);
router.get('/categories', validate({ query: langQuery }), meta.categories);
router.get('/sources', meta.sources);

export const guidanceRouter = Router();
guidanceRouter.get('/', validate({ query: guidanceQuery }), meta.guidance);

export default router;
